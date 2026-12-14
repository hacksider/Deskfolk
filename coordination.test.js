import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

test('owner decisions clear holds individually and never bypass prerequisites', async () => {
  const { office, bsa, assign, calls } = team();
  const input = assign(bsa, 'Prerequisite');
  await settle();
  const job = assign(bsa, 'Finish', { depends: [input.id] });
  office.board.flag(job, bsa.id, 'Budget', true);
  office.board.flag(job, bsa.id, 'Location', true, 'safety');
  job.reviewError = 'Interrupted';
  office.board.resolve(job.id, 0, 'Budget supplied');
  assert.equal(job.status, 'blocked');
  assert.equal(job.reviewError, undefined);
  office.board.resolve(job.id, 1, 'Location verified');
  assert.equal(job.status, 'waiting');
  job.status = 'blocked'; // Stale saved status after the final decision.
  office.schedule();
  assert.equal(job.status, 'waiting');
  office.decide(input.id, true);
  await settle();
  assert.equal(job.status, 'delivered');
  assert.equal(calls.length, 2);
  assert.match(calls[1].prompt, /Location verified/);
});

test('accepted long matrices retain their final scenarios within the shared input budget', async () => {
  const { bsa, assign, office } = team();
  const input = assign(bsa, 'Write a matrix');
  await settle();
  input.result = 'x'.repeat(19000) + 'Final scenario';
  office.decide(input.id, true);
  const job = assign(bsa, 'Reconcile', { depends: [input.id] });
  assert.match(office.board.context(job).join(' '), /Final scenario","truncated":false/);
  input.result = 'x'.repeat(25000) + 'Outside the limit';
  const capped = office.board.context(job).join(' ');
  assert.doesNotMatch(capped, /Outside the limit/);
  assert.match(capped, /"truncated":true/);
});

test('an employee can ask the owner on solo work and resume after restart', async () => {
  const { bsa, assign, state, calls } = team(() => ({
    answer: 'Waiting',
    ownerQuestion: 'Which currency?',
  }));
  const job = assign(bsa, 'Calculate costs', { solo: true });
  await settle();
  assert.equal(job.status, 'blocked');
  assert.equal(calls.length, 1);
  assert.equal(bsa.messages.at(-1).question, 0);
  const restored = new Office(
    structuredClone(state),
    () => {},
    async (prompt) => ({ answer: prompt.includes('EUR') ? 'Converted' : 'Wrong' }),
  );
  restored.board.resolve(job.id, 0, 'Use EUR');
  await settle();
  assert.equal(restored.board.task(job.id).result, 'Converted');
  assert.throws(() => restored.board.resolve(job.id, 0, 'Duplicate'));
});
test('the VP can ask for a decision while consulting and relay it to the requester', async () => {
  const { vp, bsa, assign, office, state, calls } = team(
    (_, n) =>
      [
        { answer: 'Advice', consult: { id: vp.id, question: 'When is launch?' } },
        { answer: 'Waiting', ownerQuestion: 'Can we ship Friday?' },
        { answer: 'Friday confirmed.' },
        { answer: 'Scheduled.' },
      ][n - 1],
  );
  const job = assign(bsa, 'Plan release');
  await settle();
  assert.equal(calls.length, 2);
  assert.equal(job.consult.agent, vp.id);
  assert.equal(interactions(state, vp.id)[0].lines.at(-1).to, null);
  office.board.resolve(job.id, 0, 'Yes, Friday.');
  await settle();
  assert.match(calls[2].prompt, /Yes, Friday/);
  assert.match(calls[2].prompt, /Decisive strategist/);
  assert.match(calls[3].prompt, /Friday confirmed/);
  assert.equal(job.thread[1].to, vp.id);
  assert.equal(job.result, 'Scheduled.');
});

function team(respond) {
  const state = newOffice(),
    calls = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      calls.push({ prompt, mode });
      return (
        respond?.(prompt, calls.length, mode) ?? {
          answer: 'Sample ' + calls.length,
          report: 'Update ' + calls.length,
          next: 'Next ' + calls.length,
        }
      );
    },
  );
  const [vp, bsa] = state.people;
  const assign = (p, brief, options) =>
    office.start(p.id, 'task', brief, null, 'You', null, options);
  return { office, state, vp, bsa, calls, assign };
}

test('VP schedules parallel tasks, queues busy staff and releases a join only on both approvals', async () => {
  const { office, vp, bsa, state, calls, assign } = team();
  office.board.delegate(vp, [
    { id: bsa.id, brief: 'One', after: [] },
    { id: vp.id, brief: 'Two', after: [] },
    { id: bsa.id, brief: 'Join', after: [1, 2] },
  ]);
  const [join, two, one] = state.jobs;
  assert.equal(calls.length, 2);
  const extra = assign(bsa, 'Independent', { solo: true });
  assert.equal(extra.status, 'queued');
  await settle();
  assert.equal(extra.status, 'delivered');
  office.decide(one.id, true);
  assert.equal(join.status, 'waiting');
  office.decide(two.id, true);
  await settle();
  assert.equal(join.status, 'delivered');
  assert.match(calls[3].prompt, /Sample 1/);
  assert.match(calls[3].prompt, /Next 2/);
  assert.doesNotMatch(calls[3].prompt, /Sample 3/);
  assert.throws(
    () => office.board.delegate(vp, [{ id: bsa.id, brief: 'Cycle', after: [1] }]),
    /earlier/,
  );
  assert.throws(() => assign(bsa, 'Invalid', { depends: [crypto.randomUUID()] }), /existing/);
});
test('two real roles exchange an answer without sharing private histories', async () => {
  const { vp, bsa, assign, calls } = team(
    (_, n) =>
      [
        { answer: 'Need a decision', consult: { id: vp.id, question: 'Mara, what time?' } },
        { answer: 'Theo, use 11 AM.' },
        { answer: '11 AM', report: 'Agreed with Mara.', next: 'Test the workflow.' },
      ][n - 1],
  );
  vp.messages.push({ text: 'Private VP', sender: 'You' });
  bsa.messages.push({ text: 'Private BSA', sender: 'You' });
  const task = assign(bsa, 'Set time');
  await settle();
  assert.equal(task.result, '11 AM');
  assert.equal(calls.length, 3);
  assert.match(calls[1].prompt, /Decisive strategist/);
  assert.match(calls[1].prompt, /Mara, what time/);
  assert.match(calls[2].prompt, /Theo, use 11 AM/);
  assert.doesNotMatch(calls.map((c) => c.prompt).join(''), /Private VP|Private BSA/);
  assert.deepEqual(
    task.thread.map((x) => x.from),
    [bsa.id, vp.id],
  );
  assert.match(vp.messages.at(-1).text, /Agreed with Mara/);
});
test('solo mode and repeated questions cannot spawn endless consultations', async () => {
  const { vp, bsa, assign, calls } = team((_, n) => ({
    answer: 'Question',
    consult: { id: vp.id, question: 'Help ' + n },
  }));
  const first = assign(bsa, 'Alone', { solo: true });
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(first.status, 'blocked');
  const second = assign(bsa, 'Together');
  await settle();
  assert.equal(calls.length, 6);
  assert.equal(second.status, 'blocked');
  assert.equal(second.thread.length, 4);
});
test('a blocker pauses one assignment and the owner decision resumes it', async () => {
  const { vp, bsa, assign, office, calls } = team((_, n) =>
    n === 1 ? { answer: 'Not ready', issue: { blocking: true, message: 'Need city' } } : undefined,
  );
  const task = assign(bsa, 'Pick a city');
  const follow = assign(vp, 'Write itinerary', { depends: [task.id] });
  await settle();
  assert.equal(task.status, 'blocked');
  assert.ok(!task.result);
  assert.match(vp.messages.at(-1).text, /Need city/);
  assert.equal(assign(bsa, 'Other task').status, 'working');
  office.board.resolve(task.id, 0, 'Manila');
  await settle();
  assert.equal(task.status, 'delivered');
  assert.match(calls.at(-1).prompt, /Manila/);
  assert.equal(follow.status, 'waiting');
  assert.throws(() => office.board.resolve(task.id, 0, 'Duplicate'));
});
test('repeat risks share a topic, retain supporting input and can be resolved', async () => {
  const { vp, bsa, assign, office } = team((_, n) => ({
    answer: 'Ready',
    issue: { blocking: false, message: 'No data ' + n, topic: 'missing-data' },
    consult: n === 1 ? { id: vp.id, question: 'Check the sample' } : null,
  }));
  const job = assign(bsa, 'Risk');
  await settle();
  assert.equal(job.issues.length, 1);
  assert.equal(job.status, 'delivered');
  assert.ok(job.thread.some((m) => m.message === 'No data 2'));
  office.board.resolve(job.id, 0, 'Collect 20 samples');
  assert.equal(office.board.overview()[0].issues.length, 0);
});
test('dependencies follow revisions and failed retries without losing links', async () => {
  const { vp, bsa, assign, office, state } = team((_, n) => {
    if (n === 1) throw Error('offline');
  });
  const first = assign(bsa, 'Original');
  const dependent = assign(vp, 'Next', { depends: [first.id] });
  await settle();
  assert.equal(first.status, 'failed');
  assert.equal(office.board.retry(first), first.id);
  await settle();
  office.decide(first.id, false, 'Add details');
  await settle();
  const replacement = state.jobs.find(
    (j) => j.type === 'task' && j.agent === bsa.id && j !== first,
  );
  assert.deepEqual(dependent.depends, [replacement.id]);
  office.decide(replacement.id, true);
  await settle();
  assert.equal(dependent.status, 'delivered');
});
test('cancelled inputs alert the owner, and releases require a decision', async () => {
  const { vp, bsa, assign, office } = team(() => {
    throw Error('offline');
  });
  const job = assign(bsa, 'Failed');
  const next = assign(vp, 'Wait', { depends: [job.id] });
  await settle();
  assert.throws(() => office.fire(bsa.id), /pending/);
  office.board.cancel(job.id);
  assert.equal(next.status, 'blocked');
  assert.match(next.issues[0].message, /cancelled/);
  office.fire(bsa.id);
});
test('older records open safely and retain prior deliveries', async () => {
  const { bsa, assign, office, state } = team();
  const job = assign(bsa, 'Legacy');
  await settle();
  delete job.thread;
  delete job.depends;
  delete job.issues;
  delete job.report;
  const restored = new Office(structuredClone(state), () => {}, office.ask);
  assert.equal(restored.board.task(job.id).report, job.result);
  assert.deepEqual(restored.board.task(job.id).thread, []);
});
test('paused work survives restart and accepts a decision without duplicate calls', async () => {
  const { bsa, assign, state } = team(() => ({
    answer: 'Blocked',
    issue: { message: 'Which city?', blocking: true },
  }));
  const task = assign(bsa, 'Pick a city');
  await settle();
  const calls = [];
  const restored = new Office(
    structuredClone(state),
    () => {},
    async (prompt) => {
      calls.push(prompt);
      return { answer: 'Manila' };
    },
  );
  assert.equal(calls.length, 0);
  restored.board.resolve(task.id, 0, 'Manila');
  await settle();
  assert.equal(calls.length, 1);
  assert.match(calls[0], /Manila/);
  assert.equal(restored.board.task(task.id).status, 'delivered');
});
