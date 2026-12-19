import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Office, newOffice } from './office.js';
import { setImmediate as settle } from 'node:timers/promises';

function fixture(t, mode = 'edit') {
  const path = mkdtempSync(join(tmpdir(), 'deskfolk git '));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-C',
        path,
        '-c',
        'user.name=Deskfolk',
        '-c',
        'user.email=test@localhost',
        '-c',
        'commit.gpgSign=false',
        ...args,
      ],
      { encoding: 'utf8', windowsHide: true },
    ).trim();
  git('init', '-b', 'main');
  writeFileSync(join(path, 'sum.cjs'), 'module.exports = (a,b)=>a-b;\n');
  writeFileSync(join(path, '.env'), 'PRIVATE_TOKEN=test-only');
  git('add', '-f', 'sum.cjs', '.env');
  git('commit', '-m', 'Sample');
  const state = newOffice();
  const [vp, dev] = state.people;
  const calls = [],
    replies = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, format) => {
      calls.push({ prompt, format });
      if (!replies.length) throw Error('Unexpected model call');
      return replies.shift();
    },
  );
  const id = office.projects.configure({ path, grants: { [dev.id]: mode } });
  const start = (options = {}) =>
    office.start(dev.id, 'task', 'Fix sum', null, 'You', null, { projectId: id, ...options });
  return { office, id, start, vp, dev, git, path, replies, calls, state };
}
const read = { read: [{ path: 'sum.cjs', line: 1 }] };
const result = { answer: 'Fixed', report: 'Added the values', next: 'Review the change.' };
const change = { title: 'Fix addition in the calculator', why: 'The total now includes both numbers.' };
const edit = {
  edits: [
    { path: 'sum.cjs', find: 'a-b', replace: 'a+b' },
    { path: 'info.json', find: '', replace: '{"ready":true}' },
  ],
  result,
};

test('a batch starts two independent Git assignments with separate project memory', async (t) => {
  const { office, id, dev, vp, calls, replies, git } = fixture(t, 'read');
  const other = fixture(t, 'read');
  other.git('commit', '--allow-empty', '-m', 'Second project');
  const second = office.projects.configure({ path: other.path, grants: { [vp.id]: 'read' } });
  office.projects.saveNotes(id, 'Alpha notes');
  office.projects.saveNotes(second, 'Beta notes');
  replies.push({ result }, { result });
  const jobs = office
    .assignProjects([
      { projectId: id, agent: dev.id, brief: 'Inspect Alpha' },
      { projectId: second, agent: vp.id, brief: 'Inspect Beta' },
    ])
    .map((key) => office.board.task(key));
  assert.ok(jobs.every((j) => j.status === 'working'));
  assert.deepEqual(
    calls.map((c) => c.format),
    ['project', 'project'],
  );
  assert.match(calls[0].prompt, /Alpha notes/);
  assert.doesNotMatch(calls[0].prompt, /Beta notes|Inspect Beta/);
  assert.match(calls[1].prompt, /Beta notes/);
  assert.doesNotMatch(calls[1].prompt, /Alpha notes|Inspect Alpha/);
  await settle();
  assert.deepEqual(
    jobs.map((j) => j.status),
    ['delivered', 'delivered'],
  );
  assert.deepEqual(
    jobs.map((j) => j.git.base),
    [git('rev-parse', 'HEAD'), other.git('rev-parse', 'HEAD')],
  );
});

test('a named repository in owner chat gives the entire VP plan automatic project access', async (t) => {
  const { office, id, vp, dev, state, replies, calls, git } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.get(id).name = 'Sample-App';
  replies.push(
    {
      answer: 'Delegating',
      plan: [{ id: dev.id, brief: 'Fix sum', permission: 'edit', after: [] }],
    },
    read,
    edit,
  );
  const plan = office.start(vp.id, 'chat', 'Please finish the sample app.');
  await settle();
  assert.equal(plan.projectId, id);
  const j = state.jobs[0];
  assert.equal(j.permission, 'edit');
  assert.equal(j.projectId, id);
  assert.equal(j.status, 'delivered', j.error);
  assert.equal(git('show', j.git.commit + ':sum.cjs'), 'module.exports = (a,b)=>a+b;');
  assert.match(calls[1].prompt, /EDIT access is active/);
  assert.equal(office.projects.get(id).grants[dev.id], 'auto');
  assert.equal(git('branch', '--show-current'), 'main');
});

test('switching explicit grants back to automatic restores existing work, including after restart', async (t) => {
  const { office, id, vp, dev, state, replies, start } = fixture(t, 'read');
  const fix = start({ defer: true }),
    review = office.start(dev.id, 'task', 'Review sum', null, 'You', null, {
      projectId: id,
      defer: true,
    });
  assert.equal(fix.permission, 'read');
  office.projects.configure({ id, automatic: true });
  assert.equal(fix.permission, 'edit');
  assert.equal(review.permission, 'read');
  assert.equal(office.projects.allowed(id, dev.id), true);
  assert.equal(office.projects.allowed(id, vp.id), false);
  const copy = structuredClone(state);
  copy.projects[0].grants = {};
  replies.push(read, edit, { result });
  new Office(copy, () => {}, office.ask);
  await settle();
  assert.equal(copy.projects[0].grants[dev.id], 'auto');
  assert.ok(copy.jobs[1].git.commit);
  assert.equal(copy.jobs[0].permission, 'read');
  assert.equal(copy.jobs[0].status, 'delivered');
});

test('an exception save during a Git turn keeps automatic contributors active', async (t) => {
  const { office, id, dev, replies, start } = fixture(t);
  replies.push(read, edit);
  const job = start();
  office.projects.configure({ id, automatic: true });
  await settle();
  assert.equal(job.status, 'delivered', job.error);
  assert.equal(office.projects.get(id).grants[dev.id], 'auto');
  assert.ok(job.git.commit);
});

test('name matching fails closed for ambiguous names and honors opt-outs, exclusions and review limits', async (t) => {
  const { office, id, dev, replies } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.get(id).name = 'Sample-App';
  office.projects.createOfficeProject('Other Studio');
  assert.throws(
    () => office.start(dev.id, 'task', 'Fix Sample App and Other Studio'),
    /Several projects/,
  );
  assert.equal(office.projects.match('Review Sample Appendix'), undefined);
  replies.push({ answer: 'General task' });
  const general = office.start(dev.id, 'task', 'Explain Sample App', null, 'You', null, {
    noProject: true,
  });
  await settle();
  assert.equal(general.projectId, undefined);
  replies.push({ result });
  const review = office.start(dev.id, 'task', 'Review sample_app');
  await settle();
  assert.equal(review.permission, 'read');
  office.projects.configure({ id, automatic: true, blocked: [dev.id] });
  assert.throws(() => office.start(dev.id, 'task', 'Fix Sample App'), /blocked/);
  assert.equal(office.projects.allowed(id, dev.id), false);
});

test('the active VP project survives restart and scopes short status messages and recovery work', async (t) => {
  const { office, state, id, vp, dev, git, path } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.setActive(id);
  writeFileSync(join(path, 'private-draft.txt'), 'never share');
  const prompts = [];
  const responses = [
    { answer: 'Pending.' },
    { answer: 'Checking', plan: [
      { id: dev.id, brief: 'Recover the checkpoint and inspect blockers', after: [], permission: 'read' },
    ] },
    { result: { answer: 'Missing', ownerQuestion: 'Which project connection or GitHub checkout?' } },
    { result: { answer: 'Recovered' } },
  ];
  const restored = new Office(structuredClone(state), () => {}, async (prompt) => {
    prompts.push(prompt);
    return responses.shift();
  });
  const status = restored.start(vp.id, 'chat', 'is everything I asked before done?');
  await settle();
  assert.equal(status.projectId, id);
  assert.ok(prompts[0].includes(git('rev-parse', 'HEAD')));
  assert.match(prompts[0], /"untrackedEntries":1/);
  assert.doesNotMatch(prompts[0], /private-draft|never share/);
  status.time -= 60 * 60000;
  const plan = restored.start(vp.id, 'chat', 'Please fix all the blockers');
  await settle();
  const job = restored.state.jobs.find((j) => j.planId === plan.id);
  assert.equal(job.projectId, id);
  assert.equal(job.status, 'delivered', job.error);
  assert.equal(job.permission, 'read');
  assert.ok(prompts[2].includes(job.id));
  assert.match(prompts[3], /already opened the local checkout/);
  assert.equal(restored.projects.match('is there stil pending? I want to move forward to this project', vp.id), id);
  assert.equal(restored.prepareJob(vp.id, 'chat', 'Status', null, 'You', null, { noProject: true }).projectId, undefined);
  assert.equal(restored.state.activeProjectId, id);
  restored.projects.disconnect(id);
  assert.equal(restored.state.activeProjectId, undefined);
});

test('project pinning respects access exceptions and explicit choices without crossing repositories', (t) => {
  const { office, state, id, vp } = fixture(t);
  const other = fixture(t);
  const second = office.projects.configure({ path: other.path });
  office.projects.get(second).name = 'Another Store';
  assert.throws(() => office.projects.setActive(id), /automatic Git project/);
  office.projects.configure({ id, automatic: true });
  office.projects.setActive(id);
  assert.equal(office.projects.match('Check Another Store', vp.id), second);
  assert.equal(office.projects.match('Check a different repo', vp.id), undefined);
  office.projects.setActive(null);
  assert.equal(office.projects.match('What is pending?', vp.id), undefined);
  office.projects.setActive(id);
  office.projects.configure({ id, automatic: true, blocked: [vp.id] });
  assert.equal(state.activeProjectId, undefined);
  assert.throws(() => office.projects.setActive(id), /automatic Git project/);
});

test('a unique project acronym and recent VP follow-up keep delegated code in the Git workspace', async (t) => {
  const { office, id, dev, vp, replies, state, calls } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.get(id).name = 'Example-ERP';
  assert.equal(office.projects.match('What does ERP mean?'), undefined);
  replies.push({ answer: 'Ready' });
  const first = office.start(vp.id, 'chat', 'Please commit changes on the Git repo for the erp');
  await settle();
  assert.equal(first.projectId, id);
  replies.push({ answer: 'Delegating', plan: [
    { id: dev.id, brief: 'Implement a launcher', after: [], permission: 'edit' },
  ] }, { result });
  const next = office.start(vp.id, 'chat', 'I also want a single batch file to run it without pushing');
  await settle();
  const task = state.jobs.find((j) => j.planId === next.id);
  assert.equal(task.projectId, id);
  assert.equal(task.permission, 'edit');
  assert.equal(task.localOnly, true);
  assert.ok(task.git.base);
  assert.match(calls.at(-1).prompt, /"branch":"main"/);
  assert.match(calls.at(-1).prompt, /"staged":0,"unstaged":0,"untrackedEntries":0/);
  assert.equal(office.projects.match('Build it in another project', vp.id), undefined);
  next.time -= 31 * 60000;
  assert.equal(office.projects.match('Please continue it', vp.id), undefined);
  office.projects.createOfficeProject('Other-ERP');
  assert.throws(() => office.projects.match('commit the ERP project'), /Several projects/);
  assert.equal(office.projects.match('commit Example ERP'), id);
});

test('a direct implementation command in chat uses Git while personal opinions and opt-outs stay in chat', async (t) => {
  const { office, id, dev, replies } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.get(id).name = 'Sample-App';
  replies.push(read, edit, { answer: 'My take' }, { answer: 'Just discussing' });
  const fix = office.start(dev.id, 'chat', 'Please fix Sample App addition');
  await settle();
  assert.equal(fix.type, 'task');
  assert.equal(fix.permission, 'edit');
  assert.ok(fix.git.commit);
  const opinion = office.start(dev.id, 'chat', 'What do you think about Sample App?');
  await settle();
  assert.equal(opinion.type, 'chat');
  assert.equal(opinion.projectId, undefined);
  const skip = office.start(dev.id, 'chat', 'Review Sample App', null, 'You', null, {
    noProject: true,
  });
  await settle();
  assert.equal(skip.type, 'chat');
  assert.equal(skip.projectId, undefined);
});

test('a project manager can transfer within the team without increasing project rights', async (t) => {
  const { office, id, replies, git } = fixture(t);
  const manager = office.hire({
    name: 'Sam',
    role: 'Engineering Manager',
    trait: 'Clear',
    method: 'Verify',
  });
  const dev = office.hire({
    name: 'Kai',
    role: 'Software Engineer',
    trait: 'Precise',
    method: 'Test',
  });
  office.projects.configure({ id, automatic: true, grants: { [manager.id]: 'read' } });
  replies.push({ result: { answer: 'Kai can inspect', delegate: dev.id } }, edit);
  const job = office.start(manager.id, 'task', 'Check sum', null, 'You', null, { projectId: id });
  await settle();
  assert.equal(job.agent, dev.id);
  assert.equal(job.permission, 'read');
  assert.match(job.error, /Read-only/);
  assert.equal(git('branch'), '* main');
});
test('an approved implementation becomes the requester’s working snapshot without touching main', async (t) => {
  const { office, id, replies, start, git, calls } = fixture(t);
  const engineer = office.hire({
    name: 'Kim',
    role: 'API Engineer',
    trait: 'Precise',
    method: 'Verify additions',
  });
  office.projects.configure({ id, automatic: true });
  const request = {
    team: 'Engineering',
    expertise: 'API',
    brief: 'Fix the addition function',
    permission: 'edit',
    id: null,
  };
  replies.push(
    { result: { answer: 'Request implementation', requests: [request] } },
    read,
    edit,
    read,
    { result: { answer: 'Verified' } },
  );
  const parent = start();
  await settle();
  assert.equal(parent.status, 'waiting', parent.error);
  const contribution = office.board.task(parent.depends[0]);
  assert.equal(contribution.agent, engineer.id);
  assert.ok(contribution.git.commit, contribution.error);
  office.decide(contribution.id, true);
  await settle();
  assert.equal(parent.status, 'delivered', parent.error);
  assert.equal(parent.git.base, contribution.git.commit);
  assert.match(calls.at(-1).prompt, /a\+b/);
  assert.equal(git('show', 'main:sum.cjs'), 'module.exports = (a,b)=>a-b;');
});

test('project routing respects read-only work, exclusions and the one-writer limit before activation', async (t) => {
  const { office, id, dev, git, replies, start } = fixture(t);
  const engineer = office.hire({
    name: 'Kim',
    role: 'API Engineer',
    trait: 'Precise',
    method: 'Verify additions',
  });
  const second = office.hire({
    name: 'Kay',
    role: 'UI Engineer',
    trait: 'Careful',
    method: 'Design',
  });
  const request = {
    team: engineer.team,
    expertise: 'API',
    brief: 'Fix sum',
    permission: 'edit',
    id: engineer.id,
  };
  for (const [grants, blocked, requests] of [
    [{ [dev.id]: 'read' }, [], [request]],
    [{}, [engineer.id], [request]],
    [{ [engineer.id]: 'read' }, [], [request]],
    [{}, [], [request, { ...request, id: second.id }]],
  ]) {
    office.projects.configure({ id, automatic: true, grants, blocked });
    replies.push({ result: { answer: 'Request', requests } });
    const parent = start();
    await settle();
    assert.equal(parent.status, 'failed');
    assert.deepEqual(parent.depends, []);
    assert.equal(office.projects.allowed(id, second.id), false);
  }
  assert.equal(git('branch'), '* main');
});

function parallelPlan(t, second) {
  const ctx = fixture(t);
  const { office, id, dev, vp, replies, state } = ctx;
  const peer = office.hire({ name: 'Kim', role: 'Developer', trait: 'Kind', method: 'Check tests' });
  office.projects.configure({ id, automatic: true });
  replies.push(read, second, edit);
  office.dispatchPlan(vp, { id: 'plan', projectId: id, projectGoal: true, localOnly: true }, {
    plan: [
      { id: dev.id, brief: 'Fix sum', permission: 'edit', after: [] },
      { id: peer.id, brief: 'Add docs', permission: 'edit', after: [] },
    ],
  });
  const [final, docs, sum] = state.jobs;
  assert.deepEqual([sum.status, docs.status, final.status], ['working', 'working', 'waiting']);
  return { ...ctx, final, docs, sum };
}

test('parallel editors join reviewed changes in order without another model call or a checkout write', async (t) => {
  const { office, git, calls, replies, docs, sum, final } = parallelPlan(t, {
    result, edits: [{ path: 'usage.md', find: '', replace: 'Use sum' }],
  });
  await settle();
  assert.equal(docs.status, 'waiting');
  assert.equal(docs.awaitingIntegration, true);
  assert.equal(docs.git.commit, undefined);
  assert.equal(office.busy(office.person(docs.agent)), false);
  assert.equal(sum.status, 'delivered', sum.error);
  office.decide(sum.id, true);
  await settle();
  assert.equal(docs.status, 'delivered', docs.error);
  assert.equal(calls.length, 3);
  assert.equal(docs.git.base, sum.git.commit);
  assert.equal(git('show', docs.git.commit + ':usage.md'), 'Use sum');
  assert.match(git('show', docs.git.commit + ':sum.cjs'), /a\+b/);
  assert.equal(final.status, 'waiting');
  replies.push({ result });
  office.decide(docs.id, true);
  await settle();
  assert.equal(final.git.base, docs.git.commit);
  assert.equal(final.status, 'delivered', final.error);
  assert.equal(git('status', '--porcelain'), '');
  assert.match(git('show', 'main:sum.cjs'), /a-b/);
});

test('a conflicting parallel edit is regenerated against the accepted revision', async (t) => {
  const { office, git, replies, docs, sum, state, calls } = parallelPlan(t, {
    result, edits: [{ path: 'info.json', find: '', replace: '{"stale":true}' }],
  });
  await settle();
  replies.push({ result });
  office.decide(sum.id, false, 'Recheck');
  await settle();
  const revision = state.jobs[0];
  assert.deepEqual(docs.depends, [revision.id]);
  replies.push({ result, edits: [{ path: 'usage.md', find: '', replace: 'updated' }] });
  office.decide(revision.id, true);
  await settle();
  assert.match(calls.filter((c) => c.format === 'project').at(-1).prompt, /Recheck the new snapshot/);
  assert.equal(docs.status, 'delivered', docs.error);
  assert.equal(git('show', docs.git.commit + ':info.json'), '{"ready":true}');
  assert.equal(git('show', docs.git.commit + ':usage.md'), 'updated');
});

function origin(t, git) {
  const remote = mkdtempSync(join(tmpdir(), 'deskfolk-remote-'));
  t.after(() => rmSync(remote, { recursive: true, force: true }));
  git('init', '--bare', remote);
  git('remote', 'add', 'origin', remote);
  git('push', 'origin', 'main');
  return remote;
}
test('a reviewed push creates only the task branch and leaves main and working files intact', async (t) => {
  const { office, id, dev, git, replies } = fixture(t);
  origin(t, git);
  const main = git('rev-parse', 'HEAD');
  replies.push(read, edit);
  const job = office.start(dev.id, 'task', '/push Fix addition', null, 'You', null, {
    projectId: id,
  });
  await settle();
  assert.throws(() => office.projects.push(job.id), /accepted/);
  office.decide(job.id, true);
  assert.ok(job.git.pushed, job.git.pushError);
  assert.equal(
    git('ls-remote', '--heads', 'origin', job.git.branch).split('\t')[0],
    job.git.commit,
  );
  assert.equal(git('ls-remote', '--heads', 'origin', 'main').split('\t')[0], main);
  assert.equal(git('status', '--porcelain'), '');
});
test('project auto-push never publishes unrelated local commits', async (t) => {
  const { office, id, git, replies, start } = fixture(t);
  origin(t, git);
  git('commit', '--allow-empty', '-m', 'Unrelated local work');
  office.projects.configure({ id, automatic: true, autoPush: true });
  replies.push(read, edit);
  const job = start();
  await settle();
  office.decide(job.id, true);
  assert.match(job.git.pushError, /Unpublished history/);
  assert.equal(git('ls-remote', '--heads', 'origin', job.git.branch), '');
});

function publishing(t) {
  const f = fixture(t);
  origin(t, f.git);
  f.office.projects.configure({ id: f.id, automatic: true, autoPush: true, syncMain: true });
  f.remote = (branch = 'main') => f.git('ls-remote', '--heads', 'origin', branch).split('\t')[0];
  return f;
}

test('managers see the full regression patch and matching project notes on local review', async (t) => {
  const { office, id, start, replies, calls } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.projects.saveNotes(id, 'Runner evidence for the test snapshot');
  const body = 'sample\n'.repeat(4500) + 'final assertion\n';
  replies.push({ result, edits: [{ path: 'test.txt', find: '', replace: body }] },
    { answer: 'Reviewed.', accept: true });
  office.managed = true;
  const job = start({ localOnly: true });
  await settle();
  assert.equal(job.status, 'accepted', job.reviewError);
  const prompt = calls.find((c) => c.format === 'decision').prompt;
  assert.match(prompt, /Runner evidence for the test snapshot/);
  assert.match(prompt, /final assertion/);
  assert.match(prompt, /"patchTruncated":false/);
  assert.ok(prompt.includes(job.git.commit));
});

test('a new patch or matching evidence can reopen a quality review without retrying stale work', async (t) => {
  const { office, id, start, replies, calls, state, vp } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.autoReview = () => {};
  replies.push(read, edit);
  const first = start();
  await settle();
  const reject = (job) => {
    office.decide(job.id, false, 'Verify this revision', false,
      { hold: 'Still needs testing', reviewer: vp.id });
    return state.jobs.find((j) => j.previous === job.id);
  };
  const correction = reject(first);
  // An existing office recorded the first recovery without an input fingerprint.
  replies.push({ result, edits: [{ path: 'regression.txt', find: '', replace: 'assert addition' }] });
  office.board.resolve(correction.id, 0, 'Add the regression case.', vp.id);
  correction.recovery = { finished: Date.now() };
  correction.recoveryUsed = true;
  await settle();
  assert.equal(correction.status, 'delivered', correction.error);
  correction.rework = 3;
  const verify = reject(correction);
  replies.push({ accept: true, answer: 'Check this locally.' }, { result },
    { accept: false, answer: 'Need runtime evidence.' });
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(verify.status, 'revision', verify.reviewError);
  assert.equal(verify.localOnly, true);
  assert.equal(verify.git.commit, correction.git.commit);
  const prompt = calls.find((c) => c.format === 'decision').prompt;
  assert.match(prompt, /assert addition/);
  assert.ok(prompt.includes(correction.git.commit));
  const waiting = state.jobs.find((j) => j.previous === verify.id);
  office.projects.saveNotes(id, first.git.commit + ' unrelated evidence');
  await settle();
  assert.equal(waiting.status, 'blocked');
  assert.equal(waiting.recovery, undefined);
  replies.push({ accept: true, answer: 'Verify the runner report.' }, { result },
    { accept: true, answer: 'Regression verified.' });
  office.projects.saveNotes(id, verify.git.commit + ' runner passed');
  await settle();
  assert.equal(waiting.status, 'accepted', waiting.reviewError);
  assert.equal(waiting.git.commit, verify.git.commit);
  assert.equal(calls.filter((c) => c.format === 'decision').length, 4);
});

test('a verified incremental comparison lets the VP reconsider a capped technical hold once', async (t) => {
  const { office, id, start, replies, calls, state, git, vp } = fixture(t);
  office.projects.configure({ id, automatic: true });
  office.autoReview = () => {};
  const head = git('rev-parse', 'HEAD');
  replies.push(read, edit);
  const original = start();
  await settle();
  replies.push({ result, edits: [{ path: 'check.txt', find: '', replace: 'targeted correction' }] });
  office.decide(original.id, false, 'Add a check');
  await settle();
  const changed = state.jobs[0];
  replies.push({ result });
  office.decide(changed.id, false, 'Recheck');
  await settle();
  const repeated = state.jobs[0];
  assert.equal(repeated.git.commit, changed.git.commit);
  office.decide(repeated.id, false, 'Check the actual correction', false,
    { hold: 'Need a direct comparison', reviewer: vp.id });
  const job = state.jobs[0];
  Object.assign(job, { riskAttempts: 2, recoveryUsed: true, evidenceReviewUsed: true,
    recovery: { finished: 1 }, git: { base: repeated.git.commit } });
  Object.assign(job.issues[0], { topic: 'technical-retry',
    signoff: { reason: 'Automatic retry limit reached. Resume locally.' } });
  const before = structuredClone(state);
  calls.length = 0;
  replies.push({ accept: true, answer: 'Inspect locally.' }, { result },
    { accept: true, answer: 'Corrected.' });
  office.managed = true;
  office.schedule();
  await settle();
  assert.equal(job.status, 'accepted', job.reviewError || job.error);
  assert.equal(job.localOnly, true);
  assert.equal(job.git.commit, changed.git.commit);
  assert.equal(job.recovery.comparedWith, original.git.commit);
  assert.deepEqual(calls.map((c) => c.format), ['decision', 'project', 'decision']);
  for (const { prompt } of calls) {
    assert.ok(prompt.includes('"comparedWith":"' + original.git.commit + '"'));
    assert.ok(prompt.includes('"tree":"' + changed.git.tree + '"'));
    assert.ok(prompt.includes('"files":["check.txt"]'));
    assert.doesNotMatch(prompt, /PRIVATE_TOKEN/);
  }
  assert.equal(git('rev-parse', 'HEAD'), head);
  let attempts = 0;
  const decline = async () => { attempts++; return { accept: false, answer: 'Need test results.' }; };
  const held = new Office(structuredClone(before), () => {}, decline, { managed: true });
  held.autoReview = () => {};
  await settle();
  const stopped = new Office(structuredClone(held.state), () => {}, decline, { managed: true });
  await settle();
  assert.equal(stopped.board.task(job.id).status, 'blocked');
  assert.equal(attempts, 1);
  stopped.autoReview = () => {};
  stopped.projects.saveNotes(id, original.git.commit + ' baseline passed');
  await settle();
  assert.equal(attempts, 1);
  stopped.projects.saveNotes(id, changed.git.commit + ' isolated check failed');
  await settle();
  assert.equal(stopped.board.task(job.id).status, 'blocked');
  assert.equal(attempts, 2);
  stopped.projects.saveNotes(id, changed.git.commit + ' isolated check failed');
  await settle();
  assert.equal(attempts, 2);
  git('update-ref', 'refs/heads/' + original.git.branch, head);
  const moved = new Office(before, () => {}, decline, { managed: true });
  moved.autoReview = () => {};
  await settle();
  assert.match(moved.board.task(job.id).reviewError, /branch changed/);
  assert.equal(attempts, 2);
});

test('opted-in local integration waits for acceptance and never touches the remote', async (t) => {
  const { office, git, start, replies, remote, id } = publishing(t);
  office.projects.configure({ id, automatic: true, autoPush: true, syncMain: true, syncLocal: true });
  const base = remote();
  replies.push(read, edit);
  const job = start({ localOnly: true });
  await settle();
  assert.equal(git('rev-parse', 'HEAD'), base);
  office.decide(job.id, true);
  assert.ok(job.git.localSynced, job.git.localError);
  assert.equal(git('rev-parse', 'HEAD'), job.git.commit);
  assert.equal(remote(), base);
  assert.equal(remote(job.git.branch), '');
  assert.equal(job.git.pushed, undefined);
  assert.equal(job.git.synced, undefined);
});

test('local integration leaves uncommitted work alone and preserves the proposed commit', async (t) => {
  const { office, git, start, replies, id, path } = fixture(t);
  office.projects.configure({ id, automatic: true, syncLocal: true });
  replies.push(read, edit);
  const job = start({ localOnly: true });
  await settle();
  writeFileSync(join(path, 'sum.cjs'), 'work in progress');
  office.decide(job.id, true);
  assert.match(job.git.localError, /Local work/);
  assert.equal(git('rev-parse', 'HEAD'), job.git.base);
  assert.equal(git('rev-parse', job.git.branch), job.git.commit);
  assert.equal(readFileSync(join(path, 'sum.cjs'), 'utf8'), 'work in progress');
});

test('management approval publishes and fast-forwards the clean checkout exactly once', async (t) => {
  const { office, git, start, replies, remote, path } = publishing(t);
  const base = git('rev-parse', 'HEAD');
  replies.push(read, edit, { answer: 'Reviewed.', accept: true });
  office.managed = true;
  const job = start();
  assert.equal(remote(), base);
  await settle();
  assert.equal(job.status, 'accepted', job.reviewError);
  assert.ok(job.git.synced, job.git.pushError);
  assert.equal(remote(job.git.branch), job.git.commit);
  assert.equal(remote(), job.git.commit);
  assert.equal(git('rev-parse', 'HEAD'), job.git.commit);
  assert.equal(git('rev-parse', 'origin/main'), job.git.commit);
  assert.match(readFileSync(join(path, 'sum.cjs'), 'utf8'), /a\+b/);
  assert.equal(git('status', '--porcelain'), '');
  office.projects.push(job.id);
  assert.equal(git('rev-list', '--count', 'main'), '2');
});

test('a verification-only revision publishes the approved tree without rejected history', async (t) => {
  const { office, git, start, replies, remote, state } = publishing(t);
  const base = remote();
  replies.push(read, { ...edit, result: { ...result, change } }, { result }, { answer: 'Review' });
  const first = start();
  await settle();
  office.decide(first.id, false, 'No push was performed. Check the evidence.');
  await settle();
  const final = state.jobs.find((j) => j.previous === first.id);
  assert.equal(final.localOnly, false);
  assert.equal(final.git.base, base);
  assert.match(office.projects.diff(final.id), /a\+b/);
  assert.equal(remote(first.git.branch), '');
  office.decide(final.id, true);
  assert.ok(final.git.synced, final.git.pushError);
  assert.equal(git('rev-parse', 'HEAD^{tree}'), git('rev-parse', first.git.commit + '^{tree}'));
  assert.equal(git('rev-parse', 'HEAD^'), base);
  assert.equal(remote(), final.git.commit);
  assert.equal(git('log', '-1', '--format=%s', final.git.commit), change.title);
  assert.equal(final.git.message.title, change.title);
});

test('another verification of a consolidated draft preserves its tested commit and tree', async (t) => {
  const { office, git, start, replies, state } = fixture(t);
  office.autoReview = () => {};
  replies.push(read, edit, { result }, { result });
  const initial = start({ localOnly: true });
  await settle();
  office.decide(initial.id, false, 'Verify');
  await settle();
  const reviewed = state.jobs.find((j) => j.previous === initial.id);
  // Force a different timestamp so an unnecessary commit cannot pass by coincidence.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  office.decide(reviewed.id, false, 'Check the test evidence');
  await settle();
  const latest = state.jobs.find((j) => j.previous === reviewed.id);
  assert.equal(latest.status, 'delivered', latest.error);
  assert.notEqual(latest.git.branch, reviewed.git.branch);
  assert.equal(latest.git.commit, reviewed.git.commit);
  assert.equal(latest.git.tree, git('rev-parse', reviewed.git.commit + '^{tree}'));
  assert.equal(latest.git.base, initial.git.base);
});

test('explicit local-only work stays private across review and edited revisions', async (t) => {
  const { office, dev, id, replies, remote, state } = publishing(t);
  replies.push(read, edit, { result, edits: [{ path: 'tests.txt', find: '', replace: 'ok' }] });
  const first = office.start(dev.id, 'task', 'Fix sum, local-only', null, 'You', null, { projectId: id });
  await settle();
  office.decide(first.id, false, 'Add a test');
  await settle();
  const final = state.jobs.find((j) => j.previous === first.id);
  assert.equal(final.localOnly, true);
  assert.ok(final.git.commit);
  assert.equal(final.git.base, first.git.base);
  office.decide(final.id, true);
  assert.equal(remote(final.git.branch), '');
  assert.equal(remote(), first.git.base);
});

test('an owner can resume a held edit without automatically publishing its commit', async (t) => {
  const { office, dev, id, replies, remote } = publishing(t);
  const base = remote();
  replies.push({ result: { answer: 'Need verification', ownerQuestion: 'Which test should I fix?' } });
  const job = office.start(dev.id, 'task', 'Fix sum', null, 'You', null, { projectId: id });
  await settle();
  assert.equal(job.status, 'blocked');
  assert.equal(job.localOnly, false);
  replies.push(read, edit);
  office.board.resolve(job.id, 0, 'Fix the addition regression.', null, { keepLocal: true });
  await settle();
  assert.equal(job.status, 'delivered');
  assert.ok(job.git.commit);
  assert.equal(job.localOnly, true);
  office.decide(job.id, true);
  assert.equal(remote(job.git.branch), '');
  assert.equal(remote(), base);
});

test('a dirty checkout keeps its edits, then a retry syncs the existing remote branch', async (t) => {
  const { office, git, start, replies, remote, path } = publishing(t);
  replies.push(read, edit);
  const job = start();
  await settle();
  const file = join(path, 'sum.cjs');
  const original = readFileSync(file);
  writeFileSync(file, 'unfinished');
  office.decide(job.id, true);
  assert.equal(remote(job.git.branch), job.git.commit);
  assert.equal(remote(), job.git.base);
  assert.equal(readFileSync(file, 'utf8'), 'unfinished');
  assert.match(job.git.pushError, /Local work/);
  assert.ok(job.git.retryAt);
  writeFileSync(file, original);
  job.git.retryAt = 1;
  office.projects.retryPublishing();
  assert.ok(job.git.synced, job.git.pushError);
  assert.equal(remote(), job.git.commit);
  assert.equal(git('rev-parse', 'HEAD'), job.git.commit);
  assert.equal(job.git.pushError, undefined);
  assert.ok(job.issues.find((i) => i.kind === 'push').resolved);
});

test('only the explicitly selected legacy approval can release a local-only revision chain', async (t) => {
  const { office, git, start, replies, remote, state } = publishing(t);
  replies.push(read, edit, { result }, { answer: 'Review' });
  const original = start({ localOnly: true });
  await settle();
  office.decide(original.id, false, 'Verify');
  await settle();
  const verified = state.jobs.find((j) => j.previous === original.id);
  office.decide(verified.id, true);
  verified.git = { base: original.git.commit, name: original.git.name };
  assert.equal(remote(), original.git.base);
  assert.throws(() => office.projects.publishApproved(original.id), /accepted/);
  office.projects.publishApproved(verified.id);
  assert.ok(verified.git.synced, verified.git.pushError);
  assert.equal(remote(), verified.git.commit);
  assert.equal(git('rev-parse', 'main^{tree}'), git('rev-parse', original.git.commit + '^{tree}'));
  assert.equal(original.localOnly, true);
});

test('a moved main cannot be overwritten when another task is approved', async (t) => {
  const { office, git, start, replies, remote } = publishing(t);
  replies.push(read, edit);
  const job = start();
  await settle();
  git('push', 'origin', 'HEAD:refs/heads/old-base');
  git('commit', '--allow-empty', '-m', 'Independent work');
  git('push', 'origin', 'main');
  const moved = remote();
  office.decide(job.id, true);
  assert.match(job.git.pushError, /moved/);
  assert.equal(remote(), moved);
  assert.equal(git('rev-parse', 'HEAD'), moved);
  assert.equal(remote(job.git.branch), job.git.commit);
});

test('automatic access covers a new hire in the same VP plan and read-only consultation', async (t) => {
  const { office, state, id, vp, dev, replies, calls } = fixture(t);
  office.projects.configure({ id, automatic: true });
  assert.deepEqual(office.projects.get(id).grants, {});
  replies.push(
    {
      answer: 'Assigned',
      hires: [
        {
          name: 'Rose',
          role: 'Engineer',
          trait: 'Clear',
          method: 'Test first',
          reason: 'Implementation',
        },
      ],
      plan: [{ id: 'new:1', brief: 'Fix sum', permission: 'edit', after: [] }],
    },
    { result: { answer: 'Question', consult: { id: dev.id, question: 'What is expected?' } } },
    { result: { answer: 'Addition' } },
    read,
    edit,
  );
  office.start(vp.id, 'chat', 'Implement addition', null, 'You', null, { projectId: id });
  await settle();
  const job = state.jobs[0];
  assert.equal(job.agent, state.people[2].id);
  assert.equal(job.status, 'delivered', job.error);
  assert.ok(job.git.commit);
  assert.match(calls[2].prompt, /Read only/);
  assert.equal(office.projects.allowed(id, dev.id), true);
  office.projects.configure({ id, automatic: true, blocked: [dev.id] });
  assert.equal(office.projects.allowed(id, dev.id), false);
  assert.throws(
    () => office.start(dev.id, 'task', 'Read', null, 'You', null, { projectId: id }),
    /blocked/,
  );
});
test('automatic project assignment respects read limits and revocation before commit', async (t) => {
  const { office, id, dev, replies, start, git } = fixture(t);
  office.projects.configure({ id, automatic: true });
  replies.push(edit);
  const review = office.start(dev.id, 'task', 'Review sum', null, 'You', null, { projectId: id });
  await settle();
  assert.equal(review.permission, 'read');
  assert.match(review.error, /Read-only/);
  replies.push({ result, edits: [{ path: 'sample.txt', find: '', replace: 'example' }] });
  const job = start();
  office.projects.configure({ id, automatic: true, blocked: [dev.id] });
  await settle();
  assert.match(job.error, /revoked/);
  assert.equal(git('branch'), '* main');
});
test('a manager reverses an unsafe change on a separate branch and rework uses the original tree', async (t) => {
  const { office, id, git, replies, start, state, path } = fixture(t);
  office.managed = true;
  writeFileSync(join(path, 'sum.cjs'), 'My uncommitted work');
  const before = git('status', '--porcelain');
  replies.push(
    read,
    edit,
    { answer: 'Redo this safely', accept: false, reverse: true },
    { result: { answer: 'Left unchanged' } },
    { answer: 'Verified', accept: true },
  );
  const job = start();
  await settle();
  assert.equal(job.status, 'revision', job.reviewError);
  const { commit, branch } = job.git.reversal;
  assert.equal(git('rev-parse', branch), commit);
  assert.ok(git('log', '-1', '--format=%s', commit).startsWith('Undo ' + job.git.commit.slice(0, 10)));
  assert.doesNotMatch(git('log', '-1', '--format=%B', commit), /checked whitespace/);
  assert.equal(git('rev-parse', commit + '^'), job.git.commit);
  assert.equal(git('rev-parse', commit + '^{tree}'), git('rev-parse', 'HEAD^{tree}'));
  assert.equal(git('rev-parse', job.git.branch), job.git.commit);
  assert.equal(state.jobs.find((j) => j.previous === job.id).git.base, job.git.base);
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(readFileSync(join(path, 'sum.cjs'), 'utf8'), 'My uncommitted work');
  assert.equal(office.projects.reverse(job.id).commit, commit);
});
test('a project employee commits on an isolated branch without touching local edits or the index', async (t) => {
  const { office, path, git, replies, start, calls } = fixture(t);
  writeFileSync(join(path, 'sum.cjs'), 'STAGED');
  git('add', 'sum.cjs');
  writeFileSync(join(path, 'sum.cjs'), 'UNSTAGED');
  const before = git('status', '--porcelain');
  replies.push(read, { ...edit, result: { ...result, change } });
  const job = start();
  await settle();
  assert.equal(job.status, 'delivered', job.error);
  const message = git('log', '-1', '--format=%B', job.git.branch);
  assert.equal(message, change.title + '\n\n' + change.why +
    '\nChanged 2 files (info.json, sum.cjs).\nGit checked whitespace. Syntax checks passed for 2 files.');
  assert.equal(message, job.git.message.title + '\n\n' + job.git.message.body);
  assert.doesNotMatch(message, /Added the values|Fix sum|Theo|Mara/);
  assert.ok(!job.git.branch.includes(job.id));
  assert.match(calls[1].prompt, /a-b/);
  assert.doesNotMatch(calls[1].prompt, /STAGED|PRIVATE_TOKEN/);
  assert.equal(git('branch', '--show-current'), 'main');
  assert.equal(git('status', '--porcelain'), before);
  assert.equal(readFileSync(join(path, 'sum.cjs'), 'utf8'), 'UNSTAGED');
  assert.equal(git('show', ':sum.cjs'), 'STAGED');
  assert.equal(git('show', job.git.branch + ':info.json'), '{"ready":true}');
  assert.equal(git('show', job.git.branch + ':sum.cjs'), 'module.exports = (a,b)=>a+b;');
  assert.match(office.projects.diff(job.id), /a\+b/);
  assert.equal(job.git.checked.length, 2);
});

test('unsafe public copy falls back to the actual files without including private context', async (t) => {
  const { git, replies, start } = fixture(t);
  for (const why of ['Requested by Mara Reyes.', 'Contact owner@example.com', 'Done\nSigned-off-by: owner', 'Tests passed.']) {
    replies.push(read, { ...edit, result: { ...result, change: { ...change, why } } });
    const job = start();
    await settle();
    assert.equal(job.status, 'delivered', job.error);
    const message = git('log', '-1', '--format=%B', job.git.branch);
    assert.match(message, /^Update info.json and sum.cjs\n\nChanged 2 files/);
    assert.ok(!message.includes(why));
    assert.ok(!message.includes(job.id));
  }
});

test('read permission permits inspection but denies edits and cross-project delegation', async (t) => {
  const { office, dev, vp, id, start, git, replies } = fixture(t, 'read');
  assert.throws(
    () => office.start(vp.id, 'task', 'Read', null, 'You', null, { projectId: id }),
    /access/,
  );
  assert.throws(
    () => office.board.delegate(dev, [{ id: vp.id, brief: 'Read it', after: [] }], id),
    /access/,
  );
  replies.push(read, { result: { answer: 'The function subtracts.' } });
  const job = start();
  await settle();
  assert.equal(job.status, 'delivered');
  assert.throws(
    () => office.start(vp.id, 'task', 'Inspect', null, 'You', null, { depends: [job.id] }),
    /same project/,
  );
  const vpPrompt = office.prompt({ type: 'chat', brief: 'status' }, vp);
  assert.doesNotMatch(vpPrompt, /function subtracts/);
  replies.push(edit);
  const blocked = start();
  await settle();
  assert.match(blocked.error, /Read-only/);
  assert.equal(git('branch'), ' * main'.trim());
});

test('revoking access during a model request prevents its commit', async (t) => {
  const { office, id, dev, start, replies, git } = fixture(t);
  replies.push({ result, edits: [{ path: 'new.txt', find: '', replace: 'unexpected' }] });
  const job = start();
  office.projects.configure({ id, grants: {} });
  await settle();
  assert.match(job.error, /revoked/);
  assert.equal(git('branch'), '* main');
  assert.throws(() => start(), /access/);
  office.projects.disconnect(id);
  assert.throws(() => office.projects.get(id), /Unknown/);
});
test('a downstream task reads approved Git content and a revision starts on the prior commit', async (t) => {
  const { office, start, replies, calls } = fixture(t);
  replies.push(read, edit);
  const job = start();
  await settle();
  assert.equal(job.status, 'delivered', job.error);
  replies.push(read, { result });
  office.decide(job.id, true);
  const dependent = start({ depends: [job.id] });
  await settle();
  assert.equal(dependent.git.base, job.git.commit);
  assert.match(calls.at(-1).prompt, /a\+b/);
  replies.push({ result }, { answer: 'Review' });
  office.decide(dependent.id, false, 'Clarify');
  await settle();
  assert.equal(office.state.jobs.find((j) => j.previous === dependent.id).git.base, job.git.commit);
});

test('Windows edit paths and launcher line endings survive a late submission', async (t) => {
  const { start, replies, git } = fixture(t);
  const launch = '@echo off\r\nnode Launch.js\r\n';
  replies.push(...Array(7).fill(read), { result, edits: [
    { path: '.\\Run App.bat', find: '', replace: launch },
    { path: 'web\\.gitignore', find: '', replace: '/dist/\r\n' },
    { path: './sum.cjs', find: 'a-b;\r\n', replace: 'a+b;\r\n' },
  ] });
  const job = start();
  await settle();
  assert.equal(job.status, 'delivered', job.error);
  assert.equal(git('show', job.git.commit + ':Run App.bat'), '@echo off\nnode Launch.js');
  assert.equal(git('show', job.git.commit + ':web/.gitignore'), '/dist/');
  assert.equal(git('diff', '--check', job.git.base, job.git.commit), '');
});

test('invalid last-round edits get specific feedback and bounded correction turns', async (t) => {
  const { start, replies, calls, git } = fixture(t);
  const bad = (path, replace) => ({ result, edits: [...edit.edits, { path, find: '', replace }] });
  replies.push(...Array(7).fill(read), bad('..\\outside', 'x'), bad('file.txt','a\0b'), edit);
  const job = start();
  await settle();
  assert.equal(job.status, 'delivered', job.error);
  assert.match(calls[8].prompt, /Edit 3 rejected \(parent directory\)/);
  assert.match(calls[9].prompt, /Edit 3 in file.txt contains a NUL/);
  assert.equal(git('branch', '--list', 'deskfolk/*').split('\n').length, 1);
  replies.push(...Array(7).fill(read), ...Array(3).fill(bad('foo\\.git\\config','x')));
  const failure = start();
  await settle();
  assert.equal(failure.status, 'failed');
  assert.match(failure.error, /protected Git path/);
  assert.equal(calls.length, 20);
  assert.equal(git('branch', '--list', 'deskfolk/*').split('\n').length, 1);
});

test('file restrictions and validation keep rejected changes off branches', async (t) => {
  const { start, replies, calls, git } = fixture(t);
  for (const path of [
    '.env',
    '../outside',
    'C:/system',
    'nested/.git/config',
    '.github/workflows/private.yml',
    '.gitignore/config',
    '\\\\server\\share',
    'web\\.env',
    'oops.json',
    'office.json.tmp',
    'Deskfolk-team-report.md',
  ]) {
    replies.push({ read: [{ path: '.env', line: 1 }] });
    replies.push(...Array(3).fill({ result, edits: [{ path, find: '', replace: 'invalid' }] }));
    const job = start();
    await settle();
    assert.equal(job.status, 'failed');
    assert.doesNotMatch(calls.at(-1).prompt, /PRIVATE_TOKEN/);
  }
  assert.equal(git('branch'), '* main');
});
test('renamed copies of office state cannot be written to project branches', async (t) => {
  const { start, replies, git } = fixture(t);
  const replace = JSON.stringify(newOffice());
  replies.push(...Array(4).fill({ result, edits: [{ path: 'backup.txt', find: '', replace }] }));
  const job = start();
  await settle();
  assert.equal(job.status, 'failed');
  assert.match(job.error, /private office/);
  assert.equal(git('branch'), '* main');
});
