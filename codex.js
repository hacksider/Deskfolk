import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { temporaryConnection } from './recovery.js';

export const model = 'gpt-6.3-astra';
const schema = fileURLToPath(new URL('./vp.schema.json', import.meta.url));
const seatingSchema = fileURLToPath(new URL('./seating.schema.json', import.meta.url));
const taskSchema = fileURLToPath(new URL('./task.schema.json', import.meta.url));
const projectSchema = fileURLToPath(new URL('./project.schema.json', import.meta.url));
const decisionSchema = fileURLToPath(new URL('./decision.schema.json', import.meta.url));
const reader = fileURLToPath(new URL('./skill-reader.mjs', import.meta.url));

// The desktop app adds Codex to its own PATH, but Explorer may not inherit it.
export function findCodex() {
  if (process.platform === 'win32') {
    try {
      const root = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '(Get-AppxPackage -Name OpenAI.Codex).InstallLocation',
        ],
        {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 10000,
          stdio: ['ignore', 'pipe', 'ignore'],
        },
      ).trim();
      const binary = join(root, 'app', 'resources', 'codex.exe');
      if (root && existsSync(binary)) return binary;
    } catch {
      /* Standalone CLI installs can use the normal PATH. */
    }
  }
  return 'codex';
}
const binary = findCodex();

function run(args, input = '', timeout = 180000, cwd = tmpdir()) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    for (const key of ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL', 'CODEX_THREAD_ID'])
      delete env[key];
    const child = spawn(binary, args, { env, cwd, windowsHide: true, timeout });
    let out = '',
      err = '';
    const toolsUsed = new Set();
    let toolStarted = false;
    if (args.includes('--json')) {
      createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
        // Do not retain raw tool arguments, results or intermediate messages.
        try {
          const { type, item } = JSON.parse(line);
          if (item?.type === 'mcp_tool_call') toolStarted = true;
          if (type !== 'item.completed') return;
          if (item.type === 'agent_message') out = item.text;
          if (
            item.type === 'mcp_tool_call' &&
            item.status === 'completed' &&
            !item.result?.isError &&
            typeof item.tool === 'string'
          )
            toolsUsed.add(item.tool.slice(0, 100));
        } catch {
          /* Skip non-event output from the CLI. */
        }
      });
    } else child.stdout.setEncoding('utf8').on('data', (s) => (out += s));
    child.stderr.setEncoding('utf8').on('data', (s) => (err = (err + s).slice(-4000)));
    child.on('error', () =>
      reject(Error('Cannot start Codex. Install the Codex CLI and add it to PATH.')),
    );
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    child.on('close', (code, signal) => {
      if (code === 0) return resolve({ out: out.trim(), err, toolsUsed: [...toolsUsed], toolStarted });
      const fail = (message) => reject(Object.assign(Error(message), { toolStarted }));
      if (signal) return fail('Timed out. Please try a smaller request.');
      if (temporaryConnection(err)) return fail('Codex connection reset or temporarily unavailable.');
      const detail = err
        .split('\n')
        .filter((s) => /error|limit|unsupported|not available|sign in/i.test(s))
        .at(-1);
      fail(detail?.slice(0, 320) || 'Codex could not respond. Check your connection and ChatGPT sign-in.');
    });
  });
}

export async function connected() {
  try {
    const { out, err } = await run(['login', 'status'], '', 12000);
    return /logged in using chatgpt/i.test(out + err);
  } catch {
    return false;
  }
}

export function employeeArgs(structured) {
  const args = [
    'exec',
    '--json',
    '--ephemeral',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--model',
    model,
    '--color',
    'never',
    '--enable',
    'apps',
    '--enable',
    'plugins',
    '--disable',
    'shell_tool',
    '--disable',
    'multi_agent',
    '-c',
    'apps._default.default_tools_approval_mode="writes"',
    '-c',
    'apps._default.destructive_enabled=false',
    '-c',
    'mcp_servers.node_repl.enabled=false',
    '-c',
    'mcp_servers.deskfolk_skills.command=' + JSON.stringify(process.execPath),
    '-c',
    'mcp_servers.deskfolk_skills.args=' + JSON.stringify([reader]),
    '-c',
    'web_search="disabled"',
    '-c',
    'forced_login_method="chatgpt"',
    '-c',
    'model_reasoning_effort="high"',
  ];
  if (structured)
    args.push(
      '--output-schema',
      structured === 'decision'
        ? decisionSchema
        : structured === 'project'
          ? projectSchema
          : structured === 'task'
            ? taskSchema
            : structured === 'seating'
              ? seatingSchema
              : schema,
    );
  return [...args, '-'];
}

export async function ask(prompt, structured = false) {
  if (!(await connected())) throw Error('Open Codex and sign in with ChatGPT, then retry.');
  const dir = mkdtempSync(join(tmpdir(), 'deskfolk-run-'));
  let result;
  try {
    // Repository turns can include an entire multi-file patch in the structured reply.
    result = await run(employeeArgs(structured), prompt, structured === 'project' ? 900000 : 180000, dir);
  } finally {
    try {
      rmdirSync(dir);
    } catch {
      /* Leave any unexpected files intact. */
    }
  }
  const { out, toolsUsed, toolStarted } = result;
  if (!out) throw Object.assign(Error('Codex returned no result. Retry the request.'), { toolStarted });
  if (!structured) return { answer: out, toolsUsed };
  try {
    const result = JSON.parse(out);
    if (structured === 'project' || result.answer?.trim()) return { ...result, toolsUsed };
  } catch {}
  throw Object.assign(Error('The employee returned an incomplete response. Please retry.'), { toolStarted });
}
