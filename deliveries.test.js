import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

test('management resolves a blocker then evaluates reported risks without an owner decision', async () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  let turns = 0;
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      if (mode === 'decision') return { accept: true, answer: 'Use the isolated test fixture.' };
      if (++turns === 1)
        return { answer: 'Waiting', issue: { blocking: true, message: 'Which dataset?' } };
      assert.match(prompt, /isolated test fixture/);
      return { answer: 'Tested', issue: { blocking: false, message: 'Small sample.' } };
    },
    { managed: true },
  );
  const job = office.start(analyst.id, 'task', 'Validate report');
  await settle();
  assert.equal(job.status, 'accepted');
  assert.equal(job.issues.length, 2);
  assert.ok(job.issues.every((i) => i.resolvedBy === vp.id && i.resolved));
  assert.equal(job.thread[0].from, vp.id);
});
test('unsafe work stays on hold and an owner question is never answered by management', async () => {
  const state = newOffice(),
    [, a] = state.people;
  let reviews = 0;
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      if (mode === 'decision') {
        reviews++;
        return { accept: false, answer: 'No safe path.' };
      }
      if (prompt.includes('Need size')) return { answer: 'Waiting', ownerQuestion: 'Which size?' };
      return { answer: 'Blocked', issue: { blocking: true, message: 'No safe environment' } };
    },
    { managed: true },
  );
  const hold = office.start(a.id, 'task', 'Build');
  await settle();
  const question = office.start(a.id, 'task', 'Need size');
  await settle();
  assert.equal(reviews, 1);
  assert.equal(hold.issues[0].kind, 'safety');
  assert.equal(question.issues[0].kind, 'question');
  assert.equal(question.status, 'blocked');
});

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
test('a review starts during idle banter and keeps private tips off', async () => {
  const { office, vp, analyst } = managed(() => ({
    answer: 'Ready',
    accept: true,
    shareLessons: false,
  }));
  assert.ok(office.lounge.automatic());
  const job = office.start(analyst.id, 'task', 'Prepare');
  await settle();
  assert.equal(job.status, 'accepted');
  assert.equal(job.learn, false);
  assert.equal(job.decisionBy, vp.id);
});
test('manager review drains more than three deliveries without pausing or double booking', async () => {
  const pending = [];
  const { office, vp, analyst } = managed(() => new Promise((resolve) => pending.push(resolve)));
  const jobs = Array.from({ length: 5 }, (_, i) => office.start(analyst.id, 'task', 'Item ' + i));
  await settle();
  for (const job of jobs) {
    assert.equal(job.reviewing, vp.id);
    assert.equal(pending.length, 1);
    assert.ok(!office.lounge.idle().includes(vp));
    pending.shift()({ accept: true, answer: 'Verified' });
    await settle();
    assert.equal(job.status, 'accepted');
  }
  assert.ok(office.lounge.idle().includes(vp));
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
