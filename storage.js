import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

function outsideGit(dir, root) {
  for (let here = dir; ; here = dirname(here)) {
    if (
      here === root ||
      existsSync(join(here, '.git')) ||
      (existsSync(join(here, 'HEAD')) &&
        existsSync(join(here, 'objects')) &&
        existsSync(join(here, 'refs')))
    )
      throw Error('Store Deskfolk data outside all Git repositories. Check DESKFOLK_DATA.');
    if (here === dirname(here)) break;
  }
}

function regularFile(path) {
  if (existsSync(path) && !lstatSync(path).isFile())
    throw Error('Expected a regular local office file.');
}

export function officeFile(root = process.cwd(), env = process.env) {
  root = realpathSync.native(root);
  const identity = process.platform === 'win32' ? root.toLowerCase() : root;
  const key = createHash('sha256').update(identity).digest('hex').slice(0, 16);
  const base = env.LOCALAPPDATA || env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
  const dir = resolve(env.DESKFOLK_DATA || join(base, 'Deskfolk', 'Offices', key));
  outsideGit(dir, root);
  let parent = dir;
  while (!existsSync(parent)) {
    if (parent === dirname(parent)) throw Error('Cannot access the office data location.');
    parent = dirname(parent);
  }
  outsideGit(realpathSync.native(parent), root);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  outsideGit(realpathSync.native(dir), root);
  const file = join(dir, 'office.json');
  regularFile(file);
  regularFile(file + '.tmp');
  // Only the default office imports legacy state. An explicit location is independent.
  const oldDir = join(root, '.deskfolk');
  const old = join(oldDir, 'office.json');
  if (!env.DESKFOLK_DATA && !existsSync(file) && existsSync(old)) {
    if (!lstatSync(oldDir).isDirectory()) throw Error('Invalid legacy office directory.');
    regularFile(old);
    const data = readFileSync(old);
    const state = JSON.parse(data.toString('utf8'));
    if (!Array.isArray(state.people) || !Array.isArray(state.jobs))
      throw Error('Invalid legacy office.');
    writeFileSync(file, data, { mode: 0o600, flag: 'wx', flush: true });
  }
  return file;
}
