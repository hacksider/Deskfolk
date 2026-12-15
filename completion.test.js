import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';

function fixture() {
  const state = newOffice();
  const [vp, worker] = state.people;
  const answers = [];
  const office = new Office(
    state,
    () => {},
    async () => answers.shift(),
  );
  const hire = () =>
    office.hire({
      name: 'Ari',
      role: 'Assistant Vice President',
      method: 'Keep reports brief.',
      trait: 'Direct',
    });
  return { office, state, vp, worker, answers, hire };
}

test('an AVP announces accepted work once and the report stays read across restarts', async () => {
  const { office, worker, hire, state, answers } = fixture();
  const avp = hire();
  const captures = [];
  office.onCompletion = (job) => captures.push(job.id);
  answers.push({ answer: 'Long details', report: 'Validated the totals.', next: 'Monitor usage.' });
  const job = office.start(worker.id, 'task', 'Check totals');
  await settle();
  assert.equal(job.completion, undefined);
  assert.throws(() => office.board.readCompletion(job.id));
  office.decide(job.id, true);
  assert.equal(job.completion.from, avp.id);
  assert.match(job.completion.text, /Validated the totals/);
  assert.match(job.completion.text, /Monitor usage/);
  assert.doesNotMatch(job.completion.text, /Long details/);
  assert.equal(job.completion.read, undefined);
  office.board.announce(job);
  assert.deepEqual(captures, [job.id]);
  office.board.readCompletion(job.id);
  const saved = structuredClone(state);
  const resumed = new Office(
    saved,
    () => {},
    async () => assert.fail('unexpected model request'),
  );
  assert.ok(resumed.board.task(job.id).completion.read);
  assert.equal(resumed.person(avp.id).messages.filter((m) => m.completion).length, 1);
});

test('one VP plan produces one summary after its final revised delivery passes', async () => {
  const { office, vp, worker, state, answers } = fixture();
  answers.push(
    {
      answer: 'Planning',
      plan: [
        { id: worker.id, brief: 'Analyze', after: [] },
        { id: worker.id, brief: 'Design', after: [1] },
      ],
    },
    { answer: 'Analysis ready' },
    { answer: 'Old design' },
    { answer: 'New design' },
  );
  const plan = office.start(vp.id, 'chat', 'Plan a launch');
  await settle();
  const [design, analysis] = state.jobs;
  assert.equal(analysis.planId, plan.id);
  office.decide(analysis.id, true);
  await settle();
  assert.equal(analysis.completion, undefined);
  office.decide(design.id, false, 'Revise');
  await settle();
  assert.ok(state.jobs.every((j) => !j.completion));
  const replacement = state.jobs.find((j) => j.previous === design.id);
  office.decide(replacement.id, true);
  assert.equal(replacement.completion.from, vp.id);
  assert.equal(replacement.completion.title, 'Plan a launch');
  assert.deepEqual(replacement.completion.tasks, [analysis.id, replacement.id]);
  assert.match(replacement.completion.text, /Analysis ready[\s\S]*New design/);
  assert.doesNotMatch(replacement.completion.text, /Old design/);
  assert.equal(vp.messages.filter((m) => m.completion).length, 1);
});

test('supporting tasks and blocked reporters get no completion messages', async () => {
  const { office, worker, vp, hire, answers } = fixture();
  const avp = hire();
  const project = office.projects.createOfficeProject('Scope');
  project.blocked.push(avp.id);
  office.projects.activate(project.id, vp.id);
  answers.push({ answer: 'Ready' });
  const job = office.start(worker.id, 'task', 'Report', null, 'You', null, {
    projectId: project.id,
  });
  await settle();
  office.decide(job.id, true);
  assert.equal(job.completion.from, vp.id);
  assert.ok(!avp.messages.some((m) => m.completion));
  const subtask = { status: 'accepted', requestFor: job.id };
  office.board.announce(subtask);
  assert.equal(subtask.completion, undefined);
});

test('project work resumes after a transient failure and completes only after the original goal is checked', async () => {
  const { office, vp, worker, state, answers } = fixture();
  const project = office.projects.createOfficeProject('Invoices');
  const originalAsk = office.ask;
  const calls = [];
  office.ask = async (prompt, mode) => {
    calls.push(prompt);
    if (calls.length === 2) throw Error('Timed out. Please try a smaller request.');
    return originalAsk(prompt, mode);
  };
  answers.push(
    { answer: 'Assigned', plan: [{ id: worker.id, brief: 'Prepare the invoice', after: [], permission: 'read' }] },
    { answer: 'Subtotal and taxes checked' },
    { answer: 'Owner description checked, including the PDF requirement.' },
    { answer: 'Usable PDF delivered and checked.' },
  );
  const plan = office.start(vp.id, 'chat', 'Deliver a PDF invoice with the tax total', null, 'You', null, {
    projectId: project.id,
    projectGoal: true,
  });
  await settle();
  const work = state.jobs.find((job) => job.planId === plan.id && !job.goalReview);
  const final = state.jobs.find((job) => job.planId === plan.id && job.goalReview);
  assert.equal(work.transientRetries, 1);
  assert.equal(work.status, 'delivered');
  assert.equal(final.status, 'waiting');
  office.decide(work.id, true);
  await settle();
  assert.match(calls[3], /Original project description from the owner: Deliver a PDF invoice with the tax total/);
  assert.equal(work.completion, undefined);
  office.decide(final.id, false, 'Deliver the PDF, not only a report.');
  await settle();
  const revision = state.jobs.find((job) => job.previous === final.id);
  assert.equal(revision.goalReview, true);
  assert.equal(final.completion, undefined);
  office.decide(revision.id, true);
  assert.deepEqual(revision.completion.tasks, [work.id, revision.id]);
  assert.match(revision.completion.title, /Deliver a PDF invoice/);
});
