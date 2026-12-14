import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { employeeArgs } from './codex.js';
import { skillDocument, reply } from './skill-reader.mjs';

test('every office mode uses the installed configuration, apps, plugins and skill reader', () => {
  for (const mode of [false, true, 'task', 'project', 'seating']) {
    const args = employeeArgs(mode);
    assert.ok(!args.includes('--ignore-user-config'));
    assert.ok(!args.includes('--ignore-rules'));
    for (const name of ['apps', 'plugins']) assert.equal(args[args.indexOf(name) - 1], '--enable');
    assert.ok(args.some((arg) => arg.includes('skill-reader.mjs')));
    assert.ok(args.includes('apps._default.destructive_enabled=false'));
    assert.ok(args.includes('read-only'));
    assert.equal(args[args.indexOf('shell_tool') - 1], '--disable');
    assert.equal(args.includes('--output-schema'), !!mode);
  }
});
test('the skill reader exposes only guides and references under installed skill roots', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'deskfolk-tools-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'skills'),
    skill = join(root, 'guide');
  mkdirSync(join(skill, 'references'), { recursive: true });
  for (const file of [
    'SKILL.md',
    'references/example.md',
    'secrets.txt',
    'references/code.js',
    '../scratch.md',
    '../../SKILL.md',
  ])
    writeFileSync(join(skill, file), 'sample');
  for (const file of ['SKILL.md', 'references/example.md'])
    assert.equal(skillDocument(join(skill, file), [root]), 'sample');
  for (const file of ['secrets.txt', 'references/code.js', '../scratch.md', '../../SKILL.md'])
    assert.throws(() => skillDocument(join(skill, file), [root]));
  assert.throws(() => skillDocument('SKILL.md', [root]));
  const blocked = reply({
    id: 9,
    method: 'tools/call',
    params: { name: 'read_skill', arguments: { path: join(dir, 'SKILL.md') } },
  });
  assert.equal(blocked.result.isError, true);
  assert.doesNotMatch(JSON.stringify(blocked), /sample/);
});
test('stdio lifecycle exposes one read-only skill tool', () => {
  const input =
    ['initialize', 'notifications/initialized', 'tools/list']
      .map((method, i) =>
        JSON.stringify({
          jsonrpc: '2.0',
          method,
          id: i === 1 ? undefined : i,
          params: { protocolVersion: '2025-11-25' },
        }),
      )
      .join('\n') + '\n';
  const output = spawnSync(process.execPath, [resolve('skill-reader.mjs')], {
    input,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(output.status, 0, output.stderr);
  const [init, list] = output.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(init.result.protocolVersion, '2025-11-25');
  assert.equal(list.result.tools.length, 1);
  assert.equal(list.result.tools[0].annotations.readOnlyHint, true);
});
test('staff, VP, reviews, consultations and seating use work-only guidance and record tool names', async () => {
  const state = newOffice(),
    [vp, staff] = state.people;
  const office = new Office(
    state,
    () => {},
    async () => ({ answer: 'Ready', toolsUsed: ['read_skill', 'read_skill', 'github.get_repo'] }),
  );
  for (const p of [vp, staff]) {
    const j = office.start(p.id, 'chat', 'Team update');
    await settle();
    assert.match(office.prompt(j, p), /connected ChatGPT apps/);
    assert.deepEqual(j.toolsUsed, ['read_skill', 'github.get_repo']);
  }
  const task = office.start(staff.id, 'task', 'Draft');
  await settle();
  assert.match(
    office.prompt({ ...task, consult: { agent: vp.id, question: 'Which day?' } }, vp),
    /deskfolk_skills/,
  );
  assert.match(office.prompt({ seating: true, brief: 'Arrange' }, staff), /deskfolk_skills/);
  assert.match(
    office.prompt({ type: 'review', subject: staff.id, brief: 'Review' }, vp),
    /deskfolk_skills/,
  );
});
