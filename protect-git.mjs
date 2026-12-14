// Local to this clone. Install a fixed copy so switching branches cannot change hook code.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { privatePath, privateRecord } from './privacy.mjs';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });

function install() {
  const config = spawnSync('git', ['config', '--get', 'core.hooksPath'], { windowsHide: true });
  if (config.status !== 1) throw Error('Check the existing hooks configuration before installing.');
  const dir = git('rev-parse', '--git-path', 'hooks').trim();
  const hooks = ['pre-commit', 'pre-push'];
  const scripts = ['protect-git.mjs', 'privacy.mjs'];
  for (const name of [...hooks, ...scripts]) {
    if (existsSync(join(dir, name))) throw Error('Existing hook file left untouched: ' + name);
  }
  mkdirSync(dir, { recursive: true });
  for (const name of scripts)
    writeFileSync(join(dir, name), readFileSync(new URL(name, import.meta.url)), { flag: 'wx' });
  for (const name of hooks)
    writeFileSync(
      join(dir, name),
      '#!/bin/sh\nexec node "$(dirname "$0")/protect-git.mjs" ' + name + '\n',
      { flag: 'wx', mode: 0o755 },
    );
}

function scan(revisions) {
  const blobs = new Set();
  for (const ref of revisions) {
    const index = ref === 'index';
    const entries = index ? git('ls-files', '--stage', '-z') : git('ls-tree', '-r', '-z', ref);
    for (const line of entries.split('\0')) {
      if (!line) continue;
      const tab = line.indexOf('\t');
      const [mode, second, third] = line.slice(0, tab).split(' ');
      if (privatePath(line.slice(tab + 1))) throw Error('Private file path detected.');
      if (mode !== '160000') blobs.add(index ? second : third);
    }
  }
  if (!blobs.size) return;
  const contents = execFileSync('git', ['cat-file', '--batch'], {
    input: [...blobs].join('\n') + '\n',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  let offset = 0;
  for (const oid of blobs) {
    const end = contents.indexOf(10, offset);
    const [id, type, size] = contents.toString('ascii', offset, end).split(' ');
    if (id !== oid || type !== 'blob' || !Number.isSafeInteger(Number(size)))
      throw Error('Could not check file.');
    offset = end + 1;
    if (privateRecord(contents.toString('utf8', offset, offset + Number(size))))
      throw Error('Office data or report detected.');
    offset += Number(size) + 1;
  }
}

function outgoing() {
  const commits = new Set();
  for (const line of readFileSync(0, 'utf8').trim().split('\n')) {
    if (!line) continue;
    const [, local, , remote] = line.trim().split(' ');
    if (/^0+$/.test(local)) continue;
    const range = /^0+$/.test(remote) ? local : remote + '..' + local;
    for (const id of git('rev-list', range).trim().split('\n')) if (id) commits.add(id);
  }
  return commits;
}

try {
  switch (process.argv[2]) {
    case 'install':
      install();
      break;
    case 'pre-commit':
      scan(['index']);
      break;
    case 'pre-push':
      scan(outgoing());
      break;
    case 'audit':
      scan(git('rev-list', '--all').trim().split('\n').filter(Boolean));
      break;
    default:
      throw Error('Specify install, pre-commit, pre-push or audit.');
  }
} catch (e) {
  console.error('Deskfolk privacy check stopped. ' + (e.code || e.message));
  process.exitCode = 1;
}
