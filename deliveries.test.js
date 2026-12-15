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
  assert.deepEqual(
    job.issues.map((i) => i.signoff.outcome),
    ['Proceed with safeguards', 'Risk accepted'],
  );
  assert.ok(job.issues.every((i) => i.signoff.by === vp.id && i.signoff.time && i.signoff.reason));
  assert.match(job.completion.text, /Risk decisions.*Mara/);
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
  assert.equal(hold.issues[0].signoff.outcome, 'Safety hold');
  assert.equal(hold.issues[0].resolved, undefined);
  assert.equal(question.issues[0].signoff, undefined);
  assert.equal(question.issues[0].kind, 'question');
  assert.equal(question.status, 'blocked');
});

test('VP recovery can recruit a missing specialist, preserve the ticket and review the resumed work', async () => {
  const state = newOffice();
  const [,staff] = state.people;
  let workers = 0, reviews = 0;
  const office = new Office(state, () => {}, async (prompt,mode) => {
    if (mode === 'decision') {
      reviews++;
      if (reviews === 1) return {accept:false,answer:'Unclear fixture.'};
      if (reviews === 2) return {clarification:{id:'new',question:'Identify a safe fixture.',
        hire:{name:'Jules',role:'Fixture specialist',trait:'Careful',method:'Use fake fixtures only.'}}};
      return {accept:true,answer:'Use sample 22 and check totals.'};
    }
    if (mode === false) return {answer:'Sample 22 is isolated.'};
    if (mode === 'task' && ++workers===1) return {answer:'Unclear',issue:{blocking:true,message:'No fixture'}};
    return {answer:'Finished'};
  },{managed:true});
  const project=office.projects.createOfficeProject('Fixture study');
  const job=office.start(staff.id,'task','Compare',null,'You',null,{projectId:project.id});
  await settle();
  assert.equal(job.status,'accepted',job.reviewError);
  assert.equal(job.agent,staff.id);
  assert.equal(job.recovery.hire,state.people.find((p)=>p.name==='Jules').id);
  assert.ok(job.thread.some((e)=>e.kind==='Review reply' && e.message.includes('Sample 22')));
  assert.equal(workers,2);
  assert.equal(reviews,4);
});

test('a disconnected project cannot trigger VP recovery or break the scheduler', async () => {
  const state = newOffice();
  const [, staff] = state.people;
  const office = new Office(state, () => {}, async () => assert.fail('No review expected'));
  const project = office.projects.createOfficeProject('Archived');
  const job = office.start(staff.id, 'task', 'Example', null, 'You', null,
    { projectId: project.id, defer: true });
  office.board.flag(job, staff.id, 'Environment missing', true, 'safety');
  office.projects.disconnect(project.id);
  office.managed = true;
  office.schedule();
  assert.equal(job.status, 'blocked');
  assert.equal(job.recovery, undefined);
});

test('a team manager records a signed risk disposition before releasing dependent work', async () => {
  const state = newOffice();
  const [, analyst] = state.people;
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      if (mode === 'decision')
        return { accept: true, answer: 'Pilot only. Use synthetic records.' };
      return { answer: 'Ready', issue: { message: 'Pilot data only', blocking: false } };
    },
    { managed: true },
  );
  const lead = office.hire({
    name: 'Ali',
    role: 'Product Manager',
    method: 'Check scope',
    trait: 'Practical',
  });
  lead.team = analyst.team;
  const job = office.start(analyst.id, 'task', 'Review pilot');
  await settle();
  const signed = job.issues[0].signoff;
  assert.equal(signed.name, lead.name);
  assert.equal(signed.role, lead.role);
  assert.equal(signed.by, lead.id);
  assert.equal(signed.outcome, 'Risk accepted');
  assert.equal(job.status, 'accepted');
  office.rename(lead.id, 'Ari');
  assert.equal(signed.name, 'Ali');
});

test('outstanding risks on older deliveries receive one separate decision without repeating work', async () => {
  for (const accept of [true, false]) {
    const state = newOffice();
    const [vp, analyst] = state.people;
    const original = new Office(
      state,
      () => {},
      async () => ({
        answer: 'Scope checked',
        issue: { blocking: false, message: 'Sandbox only' },
      }),
    );
    const task = original.start(analyst.id, 'task', 'Check the scope');
    await settle();
    original.decide(task.id, true);
    const decided = task.decided;
    let calls = 0;
    const check = async (prompt, mode) => {
      calls++;
      assert.equal(mode, 'decision');
      assert.match(prompt, /Sandbox only/);
      return { accept, answer: 'Limit the pilot to test accounts.' };
    };
    new Office(state, () => {}, check, { managed: true });
    await settle();
    new Office(structuredClone(state), () => {}, check, { managed: true });
    await settle();
    assert.equal(calls, 1);
    assert.equal(task.status, 'accepted');
    assert.equal(task.decided, decided);
    assert.equal(task.issues[0].signoff.by, vp.id);
    assert.equal(task.issues[0].signoff.outcome, accept ? 'Risk accepted' : 'Risk declined');
    assert.equal(!!task.issues[0].resolved, accept);
  }
});

test('a specialist cannot sign off their own risk when there is no independent manager', async () => {
  const state = newOffice();
  const [vp, analyst] = state.people;
  vp.fired = Date.now();
  const office = new Office(
    state,
    () => {},
    async () => ({
      answer: 'Ready',
      issue: { message: 'Unverified limit', blocking: false },
    }),
    { managed: true },
  );
  const job = office.start(analyst.id, 'task', 'Check');
  await settle();
  assert.match(job.reviewError, /separate manager/);
  assert.equal(job.status, 'delivered');
  assert.equal(job.issues[0].signoff, undefined);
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

test('repeated review failures on a project leave its next correction ready to resume', async () => {
  const state = newOffice();
  const [vp, analyst] = state.people;
  let approve = false;
  const office = new Office(state, () => {}, async (prompt, mode) => {
    if (mode === true)
      return { answer: 'Assigned', plan: [{ id: analyst.id, brief: 'Prepare a quote', permission: 'read', after: [] }] };
    if (mode === 'decision') return { accept: approve, answer: approve ? 'Verified' : 'Missing the final amount' };
    return { answer: 'Quote' };
  }, { managed: true });
  const project = office.projects.createOfficeProject('Quoting');
  const goal = office.start(vp.id, 'chat', 'Deliver the quote with a final amount', null, 'You', null, {
    projectId: project.id,
    projectGoal: true,
  });
  await settle();
  const held = state.jobs.find((job) => job.planId === goal.id && job.status === 'blocked');
  const final = state.jobs.find((job) => job.planId === goal.id && job.goalReview);
  assert.equal(held.issues[0].kind, 'safety');
  assert.deepEqual(final.depends, [held.id]);
  assert.equal(final.status, 'waiting');
  assert.equal(final.completion, undefined);
  approve = true;
  office.board.resolve(held.id, 0, 'Use the confirmed amount and verify it.');
  await settle();
  assert.equal(held.status, 'accepted');
  assert.equal(final.status, 'accepted');
  assert.ok(final.completion);
});
