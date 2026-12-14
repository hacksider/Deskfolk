import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

function managed(review) {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const calls = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      calls.push({ prompt, mode });
      if (mode === 'decision') return review(prompt);
      return { answer: 'Analysis delivered', lesson: 'Check the inputs.' };
    },
    { managed: true },
  );
  return { state, office, vp, analyst, calls };
}

test('a manager revises, approves and releases a dependent assignment automatically', async () => {
  let reviews = 0;
  const { state, office, analyst, calls } = managed(() => ({
    answer: 'Specify the units.',
    accept: ++reviews > 1,
    shareLessons: true,
  }));
  const lead = office.hire({
    name: 'Tess',
    role: 'Product Manager',
    method: 'Verify units.',
    trait: 'Careful',
  });
  const job = office.start(analyst.id, 'task', 'Estimate');
  const next = office.start(analyst.id, 'task', 'Summarize', null, 'You', null, {
    depends: [job.id],
  });
  await settle();
  assert.equal(job.status, 'revision');
  assert.equal(job.decisionBy, lead.id);
  const replacement = office.board.task(next.depends[0]);
  assert.equal(replacement.previous, job.id);
  assert.equal(replacement.learn, true);
  assert.equal(next.status, 'accepted');
  assert.equal(reviews, 3);
  assert.match(
    calls.find((c) => c.mode === 'task' && c.prompt.includes('Revise your work')).prompt,
    /Specify the units/,
  );
  assert.ok(interactions(state, lead.id).some((g) => g.lines.some((l) => l.kind === 'Approval')));
});
test('VP review resumes after a break and keeps private tips off', async () => {
  const { office, vp, analyst } = managed(() => ({
    answer: 'Ready',
    accept: true,
    shareLessons: false,
  }));
  vp.breakUntil = Date.now() + 10000;
  const job = office.start(analyst.id, 'task', 'Prepare');
  await settle();
  assert.equal(job.status, 'delivered');
  delete vp.breakUntil;
  office.schedule();
  office.schedule();
  await settle();
  assert.equal(job.status, 'accepted');
  assert.equal(job.learn, false);
  assert.equal(job.decisionBy, vp.id);
});
test('failed decisions never approve a delivery and can be retried without redoing work', async () => {
  const { office, analyst, calls } = managed(() => ({ answer: 'Incomplete' }));
  const job = office.start(analyst.id, 'task', 'Prepare');
  await settle();
  assert.match(job.reviewError, /Incomplete/);
  office.ask = async () => ({ answer: 'Looks good', accept: true });
  delete job.reviewError;
  office.schedule();
  await settle();
  assert.equal(job.status, 'accepted');
  assert.equal(calls.filter((c) => c.mode === 'task').length, 1);
});
test('quality failures stop after two reworks without releasing rejected output', async () => {
  const { office, analyst, state } = managed(() => ({ answer: 'Missing evidence', accept: false }));
  office.hire({ name: 'Lee', role: 'Product Lead', method: 'Verify facts.', trait: 'Careful' });
  office.start(analyst.id, 'task', 'Prepare');
  await settle();
  const work = state.jobs.filter((j) => j.type === 'task');
  assert.equal(work.length, 3);
  assert.equal(work[0].status, 'cancelled');
  assert.ok(work.every((j) => j.status !== 'accepted'));
});
