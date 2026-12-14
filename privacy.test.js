import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { officeFile } from './storage.js';
import { privatePath, privateRecord } from './privacy.mjs';

const data = JSON.stringify({
  people: [{ messages: [{ text: 'sample' }] }],
  jobs: [],
  nextLook: 1,
});
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deskfolk privacy '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'source');
  mkdirSync(repo);
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@localhost',
        '-c',
        'commit.gpgSign=false',
        ...args,
      ],
      { cwd: repo, encoding: 'utf8', windowsHide: true },
    ).trim();
  git('init', '-b', 'main');
  return { dir, repo, git };
}

test('state moves outside Git, imports exactly once and keeps installations separate', (t) => {
  const { dir, repo } = setup(t);
  const env = { LOCALAPPDATA: join(dir, 'local') };
  mkdirSync(join(repo, '.deskfolk'));
  const legacy = join(repo, '.deskfolk', 'office.json');
  writeFileSync(legacy, data);
  const file = officeFile(repo, env);
  assert.ok(file.startsWith(env.LOCALAPPDATA));
  assert.equal(readFileSync(file, 'utf8'), data);
  writeFileSync(legacy, 'invalid');
  assert.equal(readFileSync(officeFile(repo, env), 'utf8'), data);
  const other = join(dir, 'another');
  mkdirSync(other);
  assert.notEqual(officeFile(other, env), file);
  assert.throws(
    () => officeFile(repo, { DESKFOLK_DATA: join(repo, 'other', 'private') }),
    /outside/,
  );
  assert.throws(() => officeFile(other, { DESKFOLK_DATA: join(repo, 'private') }), /outside/);
  const explicit = officeFile(repo, { DESKFOLK_DATA: join(dir, 'isolated') });
  assert.ok(!existsSync(explicit));
});

test('recognizes private filenames and renamed office records and Markdown reports', () => {
  for (const file of [
    '.deskfolk/office.json',
    'backup/office.json.tmp',
    '.env.local',
    'Downloads/Deskfolk-12345678.md',
    'Deskfolk-team-report.md',
    'credentials.json',
  ])
    assert.ok(privatePath(file), file);
  for (const file of ['office.js', 'public/app.js', 'README.md']) assert.ok(!privatePath(file));
  for (const body of [
    data,
    '\uFEFF# Deskfolk team report\n',
    '<!-- Deskfolk private export -->\nhello',
  ])
    assert.ok(privateRecord(body));
  assert.ok(!privateRecord('{"jobs":[],"people":[]}'));
});

test('installed hooks stop forced adds, renamed copies and private files deleted in later commits', (t) => {
  const { repo, git } = setup(t);
  const script = resolve('protect-git.mjs');
  execFileSync(process.execPath, [script, 'install'], { cwd: repo });
  writeFileSync(join(repo, 'README.md'), 'sample');
  git('add', 'README.md');
  git('commit', '-m', 'Public sample');
  const initial = git('rev-parse', 'HEAD');
  const pushCheck = () =>
    spawnSync(process.execPath, [join(repo, '.git', 'hooks', 'protect-git.mjs'), 'pre-push'], {
      cwd: repo,
      encoding: 'utf8',
      input:
        'refs/heads/main ' +
        git('rev-parse', 'HEAD') +
        ' refs/heads/main ' +
        '0'.repeat(initial.length) +
        '\n',
    });
  assert.equal(pushCheck().status, 0);
  for (const [name, text] of [
    ['office.json.tmp', 'sample'],
    ['other.txt', data],
  ]) {
    writeFileSync(join(repo, name), text);
    git('add', '-f', name);
    assert.throws(() => git('commit', '-m', 'Must stop'), /Deskfolk privacy check stopped/);
    assert.equal(git('rev-parse', 'HEAD'), initial);
    git('restore', '--staged', name);
  }
  // Simulate a commit from a different client without our hooks, in the disposable fixture.
  git('add', 'other.txt');
  git('commit', '--no-verify', '-m', 'Synthetic fixture');
  git('rm', '--cached', 'other.txt');
  git('commit', '-m', 'Removed fixture');
  const blocked = pushCheck();
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /Office data/);
});
