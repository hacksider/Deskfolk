import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

test('VP transfers an assignment once, keeping its ID, inputs, history and approval gate', async () => {
  const state = newOffice(),
    [vp, bsa] = state.people;
  const prompts = [];
  const office = new Office(
    state,
    () => {},
    async (prompt) => {
      prompts.push(prompt);
      return prompts.length === 2
        ? { answer: 'Theo knows the workflow.', delegate: bsa.id }
        : { answer: 'Delivered ' + prompts.length };
    },
  );
  vp.messages.push({ text: 'private note' });
  const input = office.start(bsa.id, 'task', 'First');
  await settle();
  office.decide(input.id, true);
  const task = office.start(vp.id, 'task', 'Define scope', null, 'You', null, {
    depends: [input.id],
  });
  const next = office.start(bsa.id, 'task', 'Follow through', null, 'You', null, {
    depends: [task.id],
  });
  await settle();
  assert.equal(task.agent, bsa.id);
  assert.equal(task.manager, vp.id);
  assert.equal(task.status, 'delivered');
  assert.equal(next.status, 'waiting');
  assert.equal(task.reportTo, vp.id);
  assert.match(prompts[2], /Delivered 1/);
  assert.doesNotMatch(prompts[2], /private note/);
  for (const p of state.people)
    assert.ok(interactions(state, p.id).some((t) => t.lines.some((e) => e.kind === 'Delegation')));
  office.decide(task.id, true);
  await settle();
  assert.equal(next.status, 'delivered');
});

test('independent work, inaccessible projects, revisions and specialists cannot transfer ownership', async () => {
  const state = newOffice(),
    [vp, bsa] = state.people;
  const office = new Office(
    state,
    () => {},
    async () => ({ answer: 'Transfer', delegate: bsa.id }),
  );
  const job = office.start(vp.id, 'task', 'Personal', null, 'You', null, { solo: true });
  await settle();
  assert.equal(job.status, 'failed');
  assert.equal(job.agent, vp.id);
  assert.equal(state.jobs.length, 1);
  const base = { agent: vp.id, thread: [], issues: [] };
  for (const constraint of [
    { previous: 'v1' },
    { manager: vp.id },
    { projectId: 'test' },
    { consult: { agent: bsa.id } },
  ])
    assert.equal(office.board.canDelegate({ ...base, ...constraint }, vp), false);
  assert.equal(office.board.canDelegate({ ...base, agent: bsa.id }, bsa), false);
});

test('breaks keep chat and other workers available and resume queued work after restart', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const state = newOffice(),
    [vp, bsa] = state.people;
  const ask = async () => ({ answer: 'ok' });
  const office = new Office(state, () => {}, ask);
  for (let i = 0; i < 4; i++) office.start(vp.id, 'task', 'Task ' + i);
  await settle();
  assert.equal(vp.breakUntil, Date.now() + 300000);
  assert.equal(state.jobs[0].status, 'queued');
  clearTimeout(office.breakTimer);
  const copy = structuredClone(state);
  const resumed = new Office(copy, () => {}, ask);
  const queued = copy.jobs[0];
  const independent = resumed.start(bsa.id, 'task', 'Other work');
  const chat = resumed.start(vp.id, 'chat', 'Delegate this');
  await settle();
  assert.equal(chat.status, 'done');
  assert.equal(independent.status, 'delivered');
  t.mock.timers.tick(299999);
  assert.equal(queued.status, 'queued');
  t.mock.timers.tick(1);
  await settle();
  assert.equal(queued.status, 'delivered');
  assert.equal(resumed.chief().breakUntil, undefined);
});
test('automatic VP reviews wait until the break ends', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const state = newOffice(),
    [vp, bsa] = state.people;
  vp.breakUntil = Date.now() + 300000;
  const office = new Office(
    state,
    () => {},
    async () => ({ answer: 'ok' }),
  );
  for (let i = 0; i < 3; i++) {
    const task = office.start(bsa.id, 'task', 'Assignment ' + i);
    await settle();
    office.decide(task.id, true);
  }
  assert.equal(state.jobs.length, 3);
  t.mock.timers.tick(300000);
  await settle();
  assert.equal(state.jobs[0].type, 'review');
  assert.equal(state.jobs[0].status, 'done');
});
