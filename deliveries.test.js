import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { interactions } from './public/interactions.js';

function heldAssignment(ask) {
  const state = newOffice();
  const [vp, author] = state.people;
  const office = new Office(state, () => {}, ask);
  office.autoReview = () => {}; // Ignore unrelated performance reviews of the seeded history.
  const peer = office.hire({ name: 'Rae', role: 'QA analyst', trait: 'Careful', method: 'Check records' });
  const project = office.projects.createOfficeProject('Workshop');
  const task = (person, brief) => office.start(person.id, 'task', brief, null, 'You', null,
    { projectId: project.id, defer: true });
  const job = task(author, 'Recover the accepted integration contract and acceptance matrix');
  office.board.flag(job, author.id, 'Missing contract sections', true, 'safety', 'technical-retry');
  job.recoveryUsed = true;
  job.recovery = { started: 1, finished: 2, pending: false, lead: vp.id };
  const record = (result, options = {}) => Object.assign(task(peer, 'Earlier record'), {
    status: 'accepted', report: 'Summary only', result, decided: 10, ...options,
  });
  return { state, office, vp, author, peer, project, job, record };
}

test('a finished hold gets a colleague check against older accepted work, then a VP decision and fresh delivery review', async () => {
  const calls = [];
  const { office, job, peer, record } = heldAssignment(async (prompt, mode) => {
    calls.push(mode);
    assert.match(prompt, /ARCHIVE-42/);
    assert.doesNotMatch(prompt, /DO-NOT-SHARE/);
    if (mode === false) return { answer: 'Row 42 identifies the rule.' };
    assert.match(prompt, /Row 42 identifies the rule/);
    if (mode === 'task') {
      assert.match(prompt, /Compare with the original/);
      return { answer: 'Recovered the exact rule from row 42.' };
    }
    if (job.status === 'blocked') return { accept: true, answer: 'Compare with the original.' };
    assert.equal(job.status, 'delivered');
    return { accept: true, answer: 'Confirmed against row 42.' };
  });
  const original = record('Accepted integration contract and matrix ARCHIVE-42');
  for (const options of [{ solo: true }, { memoryOff: true }, { status: 'cancelled' },
    { git: { reversal: {} } }, { projectId: 'unrelated' }, { type: 'chat' }])
    record('Contract and matrix DO-NOT-SHARE', options);
  for (let i = 0; i < 5; i++) record('Unrelated report', { decided: 20 + i });
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(job.status, 'accepted', job.reviewError || job.error);
  assert.deepEqual(calls, [false, 'decision', 'task', 'decision']);
  assert.deepEqual(job.recovery.records, [original.id]);
  assert.equal(job.previousRecovery.finished, 2);
  assert.equal(job.recovery.peerAsked, peer.id);
  assert.equal(job.thread.filter((e) => e.kind === 'Review reply').length, 1);
});

test('an old search that missed named documents recovers the full text for review and the waiting employee', async () => {
  const calls = [];
  const { office, job, record, author, project } = heldAssignment(async (prompt, mode) => {
    calls.push(mode);
    assert.match(prompt, /END OF CONTRACT/);
    assert.match(prompt, /FINAL CRITERION/);
    assert.doesNotMatch(prompt, /PRIVATE-MATRIX/);
    if (mode === false) return { answer: 'Both named documents are present.' };
    if (mode === 'decision') return { accept: true, answer: 'Check both documents.' };
    return { answer: 'Compared the original documents.' };
  });
  const contract = record('# Specification\n## Integration contract 1.0\n' + 'x'.repeat(28500) + 'END OF CONTRACT');
  const matrix = record('# Reconciliation\n## 3. Acceptance matrix\n' + 'y'.repeat(17000) + 'FINAL CRITERION');
  record('# Integration contract\nPRIVATE-MATRIX', { solo: true });
  job.evidenceReviewUsed = true;
  job.issues[0].signoff = { reason: 'Risk of unauthorized changes. Hold integration.' };
  job.recovery.records = Array.from({ length: 5 }, () =>
    record('# Supporting analysis\nIntegration contract and acceptance matrix ' + '|'.repeat(400), {
      decided: 20, agent: author.id,
    }).id);
  const next = office.start(author.id, 'task', 'Use the recovered documents. No push or deployment.', null, 'VP', null,
    { planId: 'plan', projectId: project.id, depends: [job.id], defer: true });
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(job.status, 'accepted', job.reviewError || job.error);
  assert.equal(next.status, 'accepted', next.reviewError || next.error);
  assert.deepEqual(new Set(job.recovery.records.slice(0, 2)), new Set([contract.id, matrix.id]));
  assert.equal(next.recordInput, job.id);
  assert.equal(next.localOnly, true);
  assert.deepEqual(calls, [false, 'decision', 'task', 'decision', 'task', 'decision']);
  office.setMemory(contract.id, false);
  assert.throws(() => office.prompt(next, author), /no longer available/);
});

test('a declined document review stays stopped across restart, and access denials stay closed', async () => {
  for (const denied of [false, true]) {
    let calls = 0;
    const ask = async () => { calls++; return { accept: false, answer: 'Still incomplete.' }; };
    const { state, office, job, record } = heldAssignment(ask);
    job.evidenceReviewUsed = true;
    job.recovery.records = [record('Older contract and matrix').id];
    job.issues[0].signoff = { reason: denied ? 'Unauthorized access. Permission denied.' : 'Missing the contract.' };
    record('# Integration contract');
    office.managed = true;
    office.schedule();
    await settle();
    new Office(structuredClone(state), () => {}, ask, { managed: true });
    await settle();
    assert.equal(job.status, 'blocked');
    assert.equal(calls, denied ? 0 : 2);
  }
});

test('an exhausted quality hold checks a newer full-hash report once and keeps missing verification blocked', async () => {
  const calls = [];
  const commit = 'a'.repeat(40);
  const { state, office, job, record, author, peer } = heldAssignment(async (prompt, mode) => {
    calls.push(mode);
    assert.match(prompt, /Execution record unavailable/);
    if (mode === false) return { answer: 'No tests ran.' };
    assert.match(prompt, /No tests ran/);
    return { accept: false, answer: 'Require matching execution evidence.' };
  });
  const prior = record('Retained patch', { status: 'revision', agent: author.id, permission: 'edit',
    git: { commit }, recovery: { input: { commit }, finished: 1 } });
  delete job.recovery;
  Object.assign(job, { previous: prior.id, permission: 'edit', rework: 6 });
  Object.assign(job.issues[0], { topic: 'quality', message: 'Verify revision', time: 30 });
  office.projects.diff = () => 'retained patch';
  record('Stale ' + commit, { decided: 29 });
  record('Partial ' + commit.slice(0, 8), { decided: 31 });
  record('Other ' + 'b'.repeat(40), { decided: 32 });
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(job.recovery, undefined);
  record('Execution record unavailable for ' + commit, { decided: 33 });
  office.schedule();
  await settle();
  assert.equal(job.reviewError, undefined);
  assert.equal(job.status, 'blocked');
  assert.equal(job.recovery.peerAsked, peer.id);
  assert.equal(job.issues[0].signoff.reason, 'Require matching execution evidence.');
  assert.ok(!job.issues[0].resolved && !job.result && !job.completion);
  assert.equal(prior.git.commit, commit);
  office.schedule();
  new Office(structuredClone(state), () => {}, async () => { calls.push('replayed'); }, { managed: true });
  await settle();
  assert.deepEqual(calls, [false, 'decision']);
});

test('a full project notebook can supply the first test result after the correction budget is spent', async () => {
  const calls = [];
  const { office, job, project, record, author } = heldAssignment(async (prompt, mode) => {
    calls.push(mode);
    return { accept: false, answer: 'Additional verification is necessary.' };
  });
  const commit = 'a'.repeat(40);
  let previous;
  for (const hash of ['1', '2', '3', '4']) {
    previous = record('Earlier correction', { status: 'revision', agent: author.id, permission: 'edit',
      previous: previous?.id, git: { commit }, recovery: { input: { commit: hash.repeat(40) }, finished: 1 } });
  }
  delete job.recovery;
  Object.assign(job, { previous: previous.id, permission: 'edit', evidenceReviewUsed: true });
  Object.assign(job.issues[0], { topic: 'quality', message: 'Await the test report.' });
  office.projects.diff = () => 'retained patch';
  office.managed = true;
  const history = 'x'.repeat(1999) + '\n';
  for (const line of [commit + ' inventory', commit + 'b passed', 'b'.repeat(40) + ' passed']) {
    office.projects.saveNotes(project.id, history + line);
    await settle();
  }
  assert.deepEqual(calls, []);
  const notes = history + commit + ' 44 passed, 0 skipped';
  office.projects.saveNotes(project.id, notes);
  await settle();
  assert.equal(project.notes, notes);
  assert.equal(job.status, 'blocked');
  assert.equal(job.recovery.input.hasResult, true);
  office.projects.saveNotes(project.id, notes);
  await settle();
  assert.deepEqual(calls, ['decision']);
  assert.throws(() => office.projects.saveNotes(project.id, 'x'.repeat(8001)), /8,000/);
  assert.equal(project.notes, notes);
});

test('archive matches never reopen owner, permission, solo or exhausted risk decisions', async () => {
  for (const change of [
    ({ job }) => { job.issues.push({ kind: 'question', blocking: true }); },
    ({ job }) => { job.issues[0].message = 'Owner approval required'; },
    ({ job }) => { job.solo = true; },
    ({ job }) => { job.riskAttempts = 2; },
    ({ project, peer }) => { project.blocked.push(peer.id); },
  ]) {
    let calls = 0;
    const fixture = heldAssignment(async () => { calls++; return { accept: true, answer: 'Unexpected' }; });
    fixture.record('Integration contract and acceptance matrix');
    change(fixture);
    fixture.office.managed = true;
    fixture.office.schedule();
    await settle();
    assert.equal(calls, 0);
    assert.equal(fixture.job.status, 'blocked');
  }
});

test('pausing recall during a second opinion prevents use of the withdrawn record', async () => {
  let calls = 0;
  const { office, job, record } = heldAssignment(async () => {
    calls++;
    office.setMemory(source.id, false);
    return { answer: 'Do not use this draft reply.' };
  });
  const source = record('Integration contract and acceptance matrix');
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(calls, 1);
  assert.equal(job.status, 'blocked');
  assert.match(job.reviewError, /record is no longer available/);
  assert.ok(!job.thread.some((e) => e.kind === 'Review reply'));
});

test('an unresolved technical obstacle gets an actual specialist opinion even without archived reports', async () => {
  const calls = [];
  const { office, job, peer } = heldAssignment(async (prompt, mode) => {
    calls.push(mode);
    if (mode === false) return { answer: 'The QA fixture is missing.' };
    assert.match(prompt, /The QA fixture is missing/);
    return { accept: false, answer: 'Hold until the fixture is available.' };
  });
  delete job.recovery;
  delete job.recoveryUsed;
  job.brief = 'Check the QA fixture';
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(job.status, 'blocked');
  assert.equal(job.recovery.peerAsked, peer.id);
  assert.deepEqual(calls, [false, 'decision']);
  assert.equal(job.issues[0].signoff.reason, 'Hold until the fixture is available.');
});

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
