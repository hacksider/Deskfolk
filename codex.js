import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const model = 'gpt-6.3-astra';
const schema = fileURLToPath(new URL('./vp.schema.json', import.meta.url));
const seatingSchema = fileURLToPath(new URL('./seating.schema.json', import.meta.url));
const taskSchema = fileURLToPath(new URL('./task.schema.json', import.meta.url));
const projectSchema = fileURLToPath(new URL('./project.schema.json', import.meta.url));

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

function run(args, input = '', timeout = 180000) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    for (const key of ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL', 'CODEX_THREAD_ID'])
      delete env[key];
    const child = spawn(binary, args, { env, windowsHide: true, timeout });
    let out = '',
      err = '';
    child.stdout.setEncoding('utf8').on('data', (s) => (out += s));
    child.stderr.setEncoding('utf8').on('data', (s) => (err = (err + s).slice(-4000)));
    child.on('error', () =>
      reject(Error('Cannot start Codex. Install the Codex CLI and add it to PATH.')),
    );
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    child.on('close', (code, signal) => {
      if (code === 0) return resolve({ out: out.trim(), err });
      if (signal) return reject(Error('Timed out. Please try a smaller request.'));
      const detail = err
        .split('\n')
        .filter((s) => /error|limit|unsupported|not available|sign in/i.test(s))
        .at(-1);
      reject(
        Error(
          detail?.slice(0, 320) ||
            'Codex could not respond. Check your connection and ChatGPT sign-in.',
        ),
      );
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

export async function ask(prompt, structured = false) {
  if (!(await connected())) throw Error('Open Codex and sign in with ChatGPT, then retry.');
  const args = [
    'exec',
    '--ignore-user-config',
    '--ignore-rules',
    '--ephemeral',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--model',
    model,
    '--color',
    'never',
    '--disable',
    'apps',
    '--disable',
    'shell_tool',
    '--disable',
    'multi_agent',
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
      structured === 'project'
        ? projectSchema
        : structured === 'task'
          ? taskSchema
          : structured === 'seating'
            ? seatingSchema
            : schema,
    );
  const { out } = await run([...args, '-'], prompt);
  if (!out) throw Error('Codex returned no result. Retry the request.');
  if (!structured) return { answer: out };
  try {
    const result = JSON.parse(out);
    if (structured === 'project' || result.answer?.trim()) return result;
  } catch {}
  throw Error('The employee returned an incomplete response. Please retry.');
}
