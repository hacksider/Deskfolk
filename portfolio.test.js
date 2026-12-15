import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';

function setup(ask) {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const calls = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      calls.push({ prompt, mode });
      return ask ? ask(prompt, mode, calls.length) : { answer: 'Completed' };
    },
  );
  return { office, state, vp, analyst, calls };
}
const entry = (name, p, plan = false) => ({ name, agent: p.id, plan, brief: 'Plan ' + name });
const task = (projectId, agent) => ({
  projectId,
  agent: agent.id,
  type: 'task',
  brief: 'Continue',
  depends: [],
  thread: [],
  issues: [],
});

test('different employees run in parallel, repeated assignees queue in order and each job uses one project', async () => {
  const releases = [];
  const { office, state, vp, analyst, calls } = setup(
    () => new Promise((resolve) => releases.push(resolve)),
  );
  const ids = office.assignProjects([
    entry('Saffron', analyst),
    entry('Aster', vp),
    entry('Copper', analyst),
  ]);
  const jobs = ids.map((id) => office.board.task(id));
  assert.deepEqual(
    jobs.map((j) => j.status),
    ['working', 'working', 'queued'],
  );
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[0].prompt, /Aster|Copper/);
  assert.doesNotMatch(calls[1].prompt, /Saffron|Copper/);
  assert.ok(calls.every((c) => c.mode === 'task'));
  releases[0]({ answer: 'First complete' });
  await settle();
  assert.equal(jobs[2].status, 'working');
  assert.equal(calls.length, 3);
  assert.doesNotMatch(calls[2].prompt, /Aster|Saffron|First complete/);
  releases.slice(1).forEach((resolve) => resolve({ answer: 'Finished' }));
  await settle();
  assert.ok(jobs.every((j) => j.status === 'delivered'));
  assert.equal(state.projects.length, 3);
});

test('multiple VP plans are queued, scoped and delegated into the right projects', async () => {
  const { office, state, vp, analyst, calls } = setup((prompt, mode) =>
    mode === true
      ? {
          answer: 'Assigned',
          plan: [{ id: analyst.id, brief: 'Analyze requirements', after: [], permission: 'read' }],
        }
      : { answer: 'Analyzed' },
  );
  office.assignProjects([entry('Platinum', vp, true), entry('Emerald', vp, true)]);
  assert.equal(calls.length, 1);
  assert.equal(state.jobs[0].status, 'queued');
  await settle();
  const plans = calls.filter((c) => c.mode === true);
  assert.equal(plans.length, 2);
  assert.doesNotMatch(plans[1].prompt, /Platinum/);
  for (const p of state.projects) {
    const work = state.jobs.filter((j) => j.projectId === p.id);
    assert.equal(work.length, 3);
    assert.equal(work[0].agent, analyst.id);
    assert.equal(work[0].status, 'waiting');
    assert.equal(work[0].goalReview, true);
    assert.deepEqual(work[0].depends, [work[1].id]);
    assert.equal(work[1].status, 'delivered');
    assert.equal(work[2].status, 'done');
  }
});

test('an invalid batch starts no work, posts no messages and grants no access', () => {
  const { office, state, vp, analyst, calls } = setup();
  const project = office.projects.createOfficeProject('Existing');
  project.blocked = [analyst.id];
  const saved = structuredClone(state);
  for (const bad of [
    { projectId: project.id, agent: analyst.id, brief: 'Blocked' },
    { projectId: 'unknown', agent: vp.id, brief: 'Lost' },
    entry('New', analyst),
    entry('Bad plan', analyst, true),
    { ...entry('Missing', vp), brief: '   ' },
    { ...entry('No git', vp), brief: '/push test' },
  ]) {
    assert.throws(() =>
      office.assignProjects([
        { projectId: project.id, agent: vp.id, brief: 'Valid' },
        entry('New', analyst),
        bad,
      ]),
    );
    assert.deepEqual(state, saved);
    assert.equal(calls.length, 0);
  }
});
test('project notes and accepted reports survive restart, respect grants and solo work, and stay out of other assignments', async () => {
  const { office, state, vp, analyst, calls } = setup(() => ({
    answer: 'Checked',
    report: 'Use blue ink',
    next: 'Order samples',
  }));
  const [id] = office.assignProjects([entry('Print', analyst)]);
  await settle();
  const job = office.board.task(id);
  const other = office.projects.createOfficeProject('Other');
  office.projects.activate(other.id, analyst.id);
  office.projects.activate(job.projectId, vp.id);
  office.projects.saveNotes(job.projectId, 'Print on recycled stock');
  job.thread.push({ kind: 'Decision', message: 'Use A4 paper' });
  assert.doesNotMatch(office.prompt(task(job.projectId, analyst), analyst), /Use blue ink/);
  office.decide(id, true);
  const copy = JSON.parse(JSON.stringify(state));
  const restored = new Office(copy, () => {}, null);
  const own = restored.prompt(task(job.projectId, analyst), analyst);
  for (const phrase of [
    'Use blue ink',
    'Order samples',
    'Use A4 paper',
    'Plan Print',
    'Print on recycled stock',
  ])
    assert.ok(own.includes(phrase));
  assert.doesNotMatch(
    restored.prompt(task(other.id, analyst), analyst),
    /Use blue ink|Order samples|recycled stock|Use A4 paper/,
  );
  const query = task(job.projectId, vp);
  assert.match(restored.prompt(query, vp), /Use blue ink/);
  restored.board.task(id).solo = true;
  assert.doesNotMatch(restored.prompt(query, vp), /Use blue ink/);
  restored.setMemory(id, false);
  assert.doesNotMatch(restored.prompt(task(job.projectId, analyst), analyst), /Use blue ink/);
  restored.projects.saveNotes(job.projectId, '');
  assert.doesNotMatch(restored.prompt(query, vp), /recycled stock/);
  delete restored.projects.get(job.projectId).grants[vp.id];
  assert.throws(() => restored.prompt(query, vp), /access/);
  assert.equal(calls.length, 1);
});
test('queued plans survive restart and a revoked project does not stop the next plan', async () => {
  const { office, state, vp } = setup(() => new Promise(() => {}));
  office.assignProjects([
    entry('First', vp, true),
    entry('Second', vp, true),
    entry('Third', vp, true),
  ]);
  const copy = structuredClone(state);
  delete copy.projects[1].grants[vp.id];
  const calls = [];
  new Office(
    copy,
    () => {},
    async (prompt) => {
      calls.push(prompt);
      return { answer: 'No workable plan', plan: [] };
    },
  );
  await settle();
  assert.deepEqual(
    copy.jobs.map((j) => j.status),
    ['failed', 'failed', 'failed'],
  );
  assert.equal(calls.length, 1);
  assert.match(calls[0], /Third/);
});
