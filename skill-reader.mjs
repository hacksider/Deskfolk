// Narrow, read-only stdio tool for the skill paths advertised by Codex.
// See https://modelcontextprotocol.io/specification/2025-11-25/server/tools
import { readFileSync, realpathSync, statSync, existsSync } from 'node:fs';
import { join, isAbsolute, relative, sep, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const home = process.env.CODEX_HOME || join(homedir(), '.codex');
const roots = [
  join(home, 'skills'),
  join(homedir(), '.agents', 'skills'),
  join(home, 'plugins', 'cache'),
];
function within(dir, file) {
  const name = relative(dir, file);
  return name && !isAbsolute(name) && name !== '..' && !name.startsWith('..' + sep);
}

export function skillDocument(path, basedirs = roots) {
  if (typeof path !== 'string' || !isAbsolute(path) || /^[\\/]{2}|[\0\r\n]|:.*:/.test(path))
    throw Error('Invalid skill path');
  const file = realpathSync.native(path);
  const base = basedirs
    .filter(existsSync)
    .map((root) => realpathSync.native(root))
    .find((root) => within(root, file));
  if (!base) throw Error('Outside installed skill roots');
  // Walk from the requested doc to its own guide, never beyond that skill root.
  let folder = dirname(file);
  while (within(base, folder) && !existsSync(join(folder, 'SKILL.md'))) folder = dirname(folder);
  if (!within(base, folder) || !folder.split(sep).includes('skills'))
    throw Error('Missing skill guide');
  const name = relative(folder, file).split(sep).join('/');
  if (name !== 'SKILL.md' && !/^references\/[\w./ -]+\.(md|txt)$/i.test(name))
    throw Error('Not a skill document');
  const info = statSync(file);
  if (!info.isFile() || info.size > 256 * 1024) throw Error('Unsupported skill document');
  return readFileSync(file, 'utf8');
}

const tool = {
  name: 'read_skill',
  description:
    'Read the absolute SKILL.md path from your enabled Codex skill list, or a Markdown or text document in its references directory. Resolve skill root aliases before calling.',
  inputSchema: {
    type: 'object',
    properties: { path: { type: 'string' } },
    required: ['path'],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    openWorldHint: false,
    idempotentHint: true,
  },
};

export function reply({ id, method, params = {} }) {
  if (id === undefined) return;
  const envelope = { jsonrpc: '2.0', id };
  let result;
  if (method === 'initialize') {
    const supported = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
    result = {
      protocolVersion: supported.includes(params.protocolVersion)
        ? params.protocolVersion
        : supported[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'deskfolk-skills', version: '1.0.0' },
    };
  } else if (method === 'ping') result = {};
  else if (method === 'tools/list') result = { tools: [tool] };
  else if (method === 'tools/call' && params.name === tool.name) {
    try {
      result = { content: [{ type: 'text', text: skillDocument(params.arguments.path) }] };
    } catch {
      result = {
        isError: true,
        content: [
          {
            type: 'text',
            text: 'Only installed SKILL.md guides and their local reference documents are available. Use an absolute path.',
          },
        ],
      };
    }
  } else return { ...envelope, error: { code: -32601, message: 'Unknown method' } };
  return { ...envelope, result };
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    try {
      const response = reply(JSON.parse(line));
      if (response) process.stdout.write(JSON.stringify(response) + '\n');
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Invalid JSON' },
        }) + '\n',
      );
    }
  }
}
