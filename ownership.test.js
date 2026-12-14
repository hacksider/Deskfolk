import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

function setup() {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const replies = [],
    calls = [];
  const ask = async (prompt, mode) => {
    calls.push({ prompt, mode });
    if (prompt.includes('Review only the work samples')) return { answer: 'Performance evaluated' };
    if (!replies.length) throw Error('Unexpected request');
    return replies.shift();
  };
  const office = new Office(state, () => {}, ask, { managed: true });
  const hire = (name, role) =>
    office.hire({ name, role, trait: 'Thoughtful', method: 'Check assumptions' });
  const manager = hire('Sam', 'Engineering Manager'),
    lead = hire('Jo', 'Engineering Lead'),
    dev = hire('Lu', 'Software Engineer');
  return { office, state, ask, manager, lead, dev, vp, analyst, calls, replies };
}
const accept = { answer: 'Evidence checked', accept: true };
const handoff = (p) => ({ answer: 'Please implement this', delegate: p.id });
const query = (id, question) => ({
  answer: 'Checking evidence',
  accept: false,
  clarification: { id, question },
});

test('a lead retains responsibility across delegation, review questions and revisions even with another manager available', async () => {
  const { office, state, lead, dev, calls, replies } = setup();
  replies.push(
    handoff(dev),
    { answer: 'Draft', report: 'Initial draft' },
    query(dev.id, 'What did you measure?'),
    { answer: 'Measured 42 items.' },
    { answer: 'Show the units.', accept: false },
    { answer: '42 items' },
    accept,
  );
  const task = office.start(lead.id, 'task', 'Analyze usage');
  await settle();
  assert.equal(task.accountable, lead.id);
  assert.equal(task.agent, dev.id);
  assert.equal(task.reportTo, lead.id);
  assert.equal(task.decisionBy, lead.id);
  assert.equal(task.status, 'revision');
  const revision = state.jobs.find((j) => j.previous === task.id);
  assert.equal(revision.status, 'accepted');
  assert.equal(revision.accountable, lead.id);
  assert.equal(revision.decisionBy, lead.id);
  assert.match(calls[0].prompt, /You own this outcome/);
  assert.match(calls[3].prompt, /What did you measure/);
  assert.match(calls[4].prompt, /Measured 42/);
  assert.ok(
    interactions(state, lead.id)
      .flatMap((g) => g.lines)
      .some((e) => e.kind === 'Review reply'),
  );
});

test('a reviewer can ask the owner for a fact across a restart without rerunning the worker or accepting early', async () => {
  const { office, state, ask, manager, dev, calls, replies } = setup();
  replies.push(
    handoff(dev),
    { answer: 'Actual work' },
    { ...query(null, 'Which fiscal year?'), accept: true },
  );
  const task = office.start(manager.id, 'task', 'Analyze figures');
  await settle();
  assert.equal(task.status, 'blocked');
  assert.equal(task.issues[0].from, manager.id);
  assert.equal(task.issues[0].kind, 'question');
  assert.equal(task.decisionBy, undefined);
  assert.equal(office.busy(manager), false);
  assert.throws(() => office.fire(manager.id), /pending/);
  const copy = structuredClone(state);
  const restored = new Office(copy, () => {}, ask, { managed: true });
  replies.push(accept);
  restored.board.resolve(task.id, 0, 'FY28');
  await settle();
  const done = restored.board.task(task.id);
  assert.equal(done.status, 'accepted');
  assert.equal(done.result, 'Actual work');
  assert.equal(done.decisionBy, manager.id);
  assert.match(calls.at(-1).prompt, /FY28/);
  assert.match(calls.at(-1).prompt, /Which fiscal year/);
  assert.deepEqual(
    calls.map((c) => c.mode),
    ['task', 'task', 'decision', 'decision'],
  );
});

test('the accountable manager handles a blocker after an owner reply before work resumes', async () => {
  const { office, manager, dev, replies, calls } = setup();
  replies.push(
    handoff(dev),
    { answer: 'Cannot verify', issue: { blocking: true, message: 'Missing scope' } },
    query(null, 'Which region?'),
    { accept: true, answer: 'Use the supplied region.' },
    { answer: 'Region checked' },
    accept,
  );
  const task = office.start(manager.id, 'task', 'Determine coverage');
  await settle();
  assert.equal(task.status, 'blocked');
  assert.equal(task.issues[0].to, manager.id);
  assert.equal(task.issues[1].reviewStatus, 'blocked');
  assert.throws(() => office.board.resolve(task.id, 0, 'Skip'), /pending review/);
  office.board.resolve(task.id, 1, 'North');
  await settle();
  assert.equal(task.status, 'accepted');
  assert.equal(task.issues[0].resolvedBy, manager.id);
  assert.match(calls[3].prompt, /North/);
  assert.match(calls[4].prompt, /Use the supplied region/);
});

test('delegated work waits for its lead and a busy specialist without double booking anyone', async () => {
  const { office, lead, dev, analyst, calls, replies } = setup();
  let finish;
  replies.push(
    handoff(dev),
    { answer: 'Draft' },
    query(analyst.id, 'Check units'),
    new Promise((resolve) => (finish = resolve)),
    accept,
  );
  const busy = office.busy.bind(office);
  const occupied = new Set([lead]);
  office.busy = (person) => occupied.has(person) || busy(person);
  const job = office.start(lead.id, 'task', 'Ship');
  assert.equal(job.status, 'queued');
  occupied.delete(lead);
  office.schedule();
  occupied.add(lead);
  await settle();
  assert.equal(job.status, 'delivered');
  assert.equal(calls.length, 2);
  occupied.add(analyst);
  occupied.delete(lead);
  office.schedule();
  await settle();
  assert.equal(job.reviewHelp.to, analyst.id);
  assert.equal(calls.length, 3);
  occupied.delete(analyst);
  office.schedule();
  office.schedule();
  await settle();
  assert.equal(office.busy(analyst), true);
  assert.equal(office.busy(lead), false);
  finish({ answer: 'Units are correct' });
  await settle();
  assert.equal(calls.length, 5);
  assert.equal(job.status, 'accepted');
  assert.equal(job.decisionBy, lead.id);
});

test('no clarification can grant blocked access or bypass independent work', async () => {
  for (const solo of [true, false]) {
    const { office, dev, analyst, replies, calls } = setup();
    const project = office.projects.createOfficeProject('Private');
    if (!solo) project.blocked.push(analyst.id);
    replies.push({ answer: 'Private report' }, query(analyst.id, 'Need evidence'));
    const job = office.start(dev.id, 'task', 'Check', null, 'You', null, {
      projectId: project.id,
      solo,
    });
    await settle();
    assert.match(job.reviewError, /eligible colleague/);
    assert.equal(job.status, 'delivered');
    assert.equal(project.grants[analyst.id], undefined);
    assert.equal(calls.length, 2);
  }
});

test('a repeated question stops safely without releasing a delivery', async () => {
  const { office, dev, replies, calls } = setup();
  const q = query(dev.id, 'How many?');
  replies.push({ answer: 'Draft' }, q, { answer: 'Two' }, q);
  const job = office.start(dev.id, 'task', 'Count');
  await settle();
  assert.match(job.reviewError, /new question/);
  assert.equal(job.status, 'delivered');
  assert.equal(calls.length, 4);
});
