import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { canAssign } from './public/positions.js';
import { routeRequests } from './routing.js';
import { interactions } from './public/interactions.js';

test('a general request leaves a uniquely qualified colleague available for a second request', () => {
  const { office, analyst, dev, lead } = team();
  const task = { type: 'task', agent: analyst.id, depends: [] };
  const routed = routeRequests(office, task, analyst, [
    { ...estimate, expertise: 'Software Engineer' },
    { ...estimate, expertise: 'Backend API', id: dev.id },
  ]);
  assert.deepEqual(routed.map((r) => r.person.id), [lead.id, dev.id]);
});

const design = {
  team: 'Design',
  expertise: 'UX Designer',
  brief: 'Sketch checkout',
  id: null,
  permission: 'read',
};
const estimate = {
  team: 'Engineering',
  expertise: 'Backend API',
  brief: 'Estimate checkout API',
  id: null,
  permission: 'read',
};

test('cancelling the assignment stops pending contributions but preserves unrelated work', async () => {
  const { office, analyst, designer, answers } = team();
  answers.push(new Promise(() => {}));
  office.start(designer.id, 'chat', 'Discuss the current design');
  answers.push({ answer: 'Request design', requests: [design] });
  const job = office.start(analyst.id, 'task', 'Checkout');
  await settle();
  const unrelated = office.start(designer.id, 'task', 'Unrelated');
  office.board.cancel(job.id);
  assert.equal(office.board.task(job.depends[0]).status, 'cancelled');
  assert.equal(unrelated.status, 'queued');
});
function team(managed = false) {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const calls = [],
    answers = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      calls.push({ prompt, mode });
      if (mode === 'decision')
        return { answer: 'Checked against the brief', accept: true, shareLessons: false };
      return answers.shift() || { answer: 'Complete' };
    },
    { managed },
  );
  const hire = (name, role, method = 'Be precise') =>
    office.hire({ name, role, method, trait: 'Thoughtful' });
  const manager = hire('Sam', 'Engineering Manager'),
    lead = hire('Jo', 'Lead Engineer'),
    designer = hire('Ash', 'UX Designer');
  const dev = hire('Lu', 'Software Engineer', 'Backend API design');
  return { state, office, calls, answers, vp, analyst, manager, lead, designer, dev };
}

test('VP, managers, leads and specialists have different assignment authority', async () => {
  const { office, vp, analyst, manager, lead, designer, dev, answers, calls } = team();
  assert.ok(canAssign(vp, manager));
  assert.ok(canAssign(manager, lead));
  assert.ok(canAssign(lead, dev));
  assert.ok(!canAssign(lead, manager));
  assert.ok(!canAssign(manager, designer));
  assert.ok(!canAssign(analyst, dev));
  answers.push({ answer: 'Implementation belongs to Lu', delegate: dev.id });
  office.board.delegate(vp, [{ id: manager.id, brief: 'Build checkout', after: [] }]);
  await settle();
  const job = office.state.jobs[0];
  assert.equal(job.agent, dev.id);
  assert.equal(job.manager, manager.id);
  assert.equal(job.assignedBy, vp.id);
  assert.equal(job.status, 'delivered');
  assert.match(calls[0].prompt, /Eligible IDs/);
  assert.match(calls[1].prompt, /Do not transfer/);
  assert.ok(interactions(office.state, vp.id, 'work')[0].lines.some((l) => l.to === manager.id));
  answers.push({ answer: 'Cross-team takeover', delegate: designer.id });
  const bad = office.start(manager.id, 'task', 'No reassignment outside team');
  await settle();
  assert.equal(bad.agent, manager.id);
  assert.match(bad.error, /outside/);
});

test('parallel specialist assignments join after manager review without exposing private context', async () => {
  const { office, state, calls, answers, analyst, designer, dev } = team(true);
  analyst.messages.push({ sender: 'You', text: 'Private medical note' });
  answers.push(
    { answer: 'Getting estimates', requests: [design, estimate] },
    { answer: 'Wireframe A' },
    { answer: 'Two days' },
    { answer: 'Combined plan' },
  );
  const job = office.start(analyst.id, 'task', 'Combine checkout scope');
  await settle();
  assert.equal(job.status, 'accepted', job.error);
  assert.equal(job.agent, analyst.id);
  assert.equal(job.result, 'Combined plan');
  const children = job.depends.map((id) => office.board.task(id));
  assert.deepEqual(
    children.map((j) => j.agent),
    [designer.id, dev.id],
  );
  assert.ok(children.every((j) => j.requestFor === job.id && j.status === 'accepted'));
  const work = calls.filter((c) => c.mode === 'task');
  assert.equal(work.length, 4);
  assert.match(work[3].prompt, /Wireframe A/);
  assert.match(work[3].prompt, /Two days/);
  assert.doesNotMatch(work[1].prompt, /Private medical note|Combine checkout scope/);
  assert.equal(job.thread.filter((l) => l.kind === 'Team delivery').length, 2);
  assert.ok(interactions(state, designer.id, 'work').some((g) => g.id === job.id));
});

test('a contribution revision remains linked after restart and never releases the rejected result', async () => {
  const { office, state, answers, analyst } = team();
  answers.push(
    { answer: 'Planning', requests: [design] },
    { answer: 'Draft one' },
    { answer: 'Draft two' },
  );
  const job = office.start(analyst.id, 'task', 'Plan');
  await settle();
  const first = office.board.task(job.depends[0]);
  office.decide(first.id, false, 'Clarify the error state');
  await settle();
  assert.equal(job.status, 'waiting');
  const replacement = office.board.task(job.depends[0]);
  assert.equal(replacement.requestFor, job.id);
  const calls = [];
  const next = new Office(
    structuredClone(state),
    () => {},
    async (prompt) => {
      calls.push(prompt);
      return { answer: 'Final' };
    },
  );
  next.decide(replacement.id, true);
  await settle();
  assert.equal(next.board.task(job.id).status, 'delivered');
  assert.match(calls[0], /Draft two/);
  assert.doesNotMatch(calls[0], /Draft one|Clarify the error state/);
});

test('request batches validate atomically, exclude the VP and cannot recurse or bypass independent work', async () => {
  for (const requests of [
    [design, { ...estimate, team: 'Missing' }],
    [design, design],
    [{ ...design, team: 'Leadership' }],
    [design, estimate, design, estimate],
  ]) {
    const { office, state, answers, analyst } = team();
    answers.push({ answer: 'Help', requests });
    const job = office.start(analyst.id, 'task', 'Brief');
    await settle();
    assert.equal(state.jobs.length, 1);
    assert.equal(job.status, 'failed');
  }
  const { office, analyst, answers, state } = team();
  answers.push({ answer: 'Help', requests: [design] }, { answer: 'More', requests: [estimate] });
  const job = office.start(analyst.id, 'task', 'One batch');
  await settle();
  assert.equal(state.jobs.length, 2);
  assert.equal(office.board.task(job.depends[0]).status, 'failed');
  answers.push({ answer: 'Help', requests: [design] });
  const solo = office.start(analyst.id, 'task', 'Solo', null, 'You', null, { solo: true });
  await settle();
  assert.equal(solo.status, 'failed');
  assert.equal(state.jobs.length, 3);
});
