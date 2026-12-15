import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { productivity, projectCommits, projectProgress, scopedTasks, briefing, workload, tickets } from './public/productivity.js';
import { newOffice, Office } from './office.js';

const at = (date) => new Date(2026, 11, date, 12).getTime();
const people = [
  { id: 'a', name: 'Ana' },
  { id: 'b', name: 'Bo', fired: at(13) },
];
const task = (status, day = 14, extra = {}) => ({
  type: 'task',
  agent: 'a',
  status,
  time: at(day),
  ...extra,
});

test('commit history distinguishes local main, drafts and published work and omits read snapshots', () => {
  const rows = projectCommits([
    task('revision', 11, { git: { commit: 'draft' } }),
    task('accepted', 12, { git: { base: 'draft' } }),
    task('accepted', 13, { git: { commit: 'published', synced: 1 } }),
    task('accepted', 14, { git: { commit: 'local', localSynced: 1 }, localOnly: true }),
  ]);
  assert.deepEqual(rows.map(({ commit, state }) => [commit, state]), [
    ['local', 'On local main'], ['published', 'Main synced'], ['draft', 'Local branch'],
  ]);
  assert.equal(rows[2].reason, 'Revision requested');
});

test('project progress distinguishes a hold, active work, final review and publishing', () => {
  const goal = { type: 'chat', projectGoal: true, status: 'done' };
  const old = task('revision');
  const blocked = task('blocked');
  const working = task('working');
  const reviewing = task('delivered', 14, { goalReview: true });
  const git = task('accepted', 14, { git: { commit: 'abc', pushError: 'Origin unavailable' } });
  const progress = projectProgress([goal, old, working, blocked, reviewing, git]);
  assert.equal(progress.status, 'Needs attention');
  assert.equal(progress.focus, blocked);
  assert.deepEqual(progress.working, [working]);
  assert.deepEqual(progress.reviewing, [reviewing]);
  assert.equal(progress.latestCommit, git);
  assert.deepEqual(progress.accepted, [git]);
  assert.equal(projectProgress([goal, reviewing, git]).status, 'In review');
  assert.equal(projectProgress([goal, git]).status, 'Publishing needs attention');
  assert.equal(projectProgress([]).status, 'Ready');
});

test('an answered VP chat and reviewed steps cannot hide a stopped owner request', () => {
  const plan = { id: 'p', type: 'chat', status: 'done', time: at(12), brief: 'Build it' };
  const first = task('accepted', 12, { id: 'a', planId: 'p' });
  const draft = task('revision', 12, { id: 'b', planId: 'p', git: { commit: 'draft' } });
  const hold = task('blocked', 13, { id: 'c', previous: 'b', planId: 'p' });
  const child = task('accepted', 12, { id: 'd', requestFor: 'a' });
  const queue = task('waiting', 13, { id: 'e', planId: 'p', depends: ['c'] });
  const jobs = [queue, child, hold, draft, first, plan];
  const stopped = projectProgress(jobs);
  assert.equal(stopped.status, 'Work stopped');
  assert.equal(stopped.latestCommit, undefined);
  assert.deepEqual(stopped.history, [draft]);
  assert.equal(stopped.requests.length, 1);
  assert.equal(stopped.requests[0].request, plan);
  assert.equal(stopped.requests[0].accepted, 1);
  assert.equal(stopped.requests[0].steps.length, 3);
  assert.equal(stopped.requests[0].done, false);
  hold.status = 'accepted';
  queue.status = 'delivered';
  assert.equal(projectProgress(jobs).requests[0].status, 'In review');
  queue.status = 'accepted';
  queue.completion = {};
  const done = projectProgress(jobs);
  assert.equal(done.requests[0].report, queue);
  assert.equal(done.requests[0].done, true);
  assert.equal(done.status, 'All work accepted');
});

test('live reviews, consultations, queued planning and interrupted reviews are distinct', () => {
  const review = task('blocked', 12, { id: 'x', reviewing: 'vp', reviewStarted: at(14) });
  const consultation = task('working', 12, { id: 'y', consult: { agent: 'c' } });
  const planning = { type: 'chat', projectGoal: true, id: 'plan', status: 'queued' };
  const progress = projectProgress([review, consultation, planning]);
  assert.equal(progress.stopped, false);
  assert.deepEqual(progress.running, [review, consultation]);
  assert.equal(progress.lastActivity, at(14));
  assert.deepEqual(progress.waiting, [planning]);
  assert.equal(projectProgress([task('delivered', 12, { reviewError: 'Interrupted' })]).stopped, true);
  assert.equal(projectProgress([task('cancelled')]).blocked.length, 0);
});

test('only accepted commits and their decision times count as recent deliveries', () => {
  const original = task('revision', 6, { id: 'original', brief: 'Original' });
  const approved = task('accepted', 7, { id: 'new', previous: original.id, decided: at(13), git: { commit: 'approved' } });
  const later = task('accepted', 9, { id: 'later', decided: at(12), git: { commit: 'reverted', reversal: {} } });
  const report = projectProgress([later, approved, original]);
  assert.equal(report.latestCommit, approved);
  assert.equal(report.accepted[0], approved);
  assert.equal(report.requests[1].request, original);
});

test('tickets have one lane and follow the next assignee through an owner clarification', () => {
  const question = { kind: 'question', message: 'Which country?', blocking: true };
  const worker = task('blocked', 14, { id: 'w', issues: [question], consult: { agent: 'peer' } });
  const jobs = [worker, task('accepted', 14, {id:'a'}), task('delivered',14,{id:'b',reviewing:'lead'}),
    task('waiting',14,{id:'c',depends:['a','w']}), task('revision'), task('cancelled')];
  const cards = tickets(jobs);
  assert.equal(cards.length,4);
  assert.equal(cards[0].assignee,'owner');
  assert.equal(cards[0].stage,'help');
  assert.deepEqual(cards.find((c) => c.stage==='todo').dependencies,['w']);
  assert.equal(cards.find((c) => c.stage==='review').assignee,'lead');
  question.resolved = Date.now();
  worker.status = 'working';
  assert.equal(tickets(jobs).find((c) => c.stage==='active').assignee,'peer');
  assert.equal(worker.agent,'a');
});

test('delivery and decision dates are independent and each version counts once', () => {
  const jobs = [
    task('accepted', 1, { completed: at(2), decided: at(14) }),
    task('revision', 8, { completed: at(8), decided: at(9), agent: 'b' }),
    task('delivered', 12, { completed: at(14) }),
    task('cancelled'),
    task('working'),
    task('blocked'),
    task('waiting'),
    task('failed'),
    task('queued'),
    { type: 'chat', status: 'done' },
    { type: 'review', status: 'done' },
  ];
  const tasks = scopedTasks({ jobs });
  assert.equal(tasks.length, 9);
  const week = productivity(people, tasks, 'week', at(14));
  assert.equal(week.bins.length, 7);
  assert.equal(week.delivered, 2);
  assert.equal(week.accepted, 1);
  assert.equal(week.revisions, 1);
  assert.equal(week.rate, 50);
  assert.equal(week.awaiting, 1);
  assert.equal(week.blocked, 2);
  assert.equal(week.inProgress, 3);
  assert.equal(week.team[1].former, true);
  assert.equal(week.team[1].delivered, 1);
  assert.equal(week.bins[0].delivered, 1);
  assert.equal(week.bins.at(-1).accepted, 1);
  assert.equal(productivity(people, tasks, 'today', at(14)).rate, 100);
  for (const period of ['month', 'all']) {
    const report = productivity(people, tasks, period, at(14));
    assert.equal(report.delivered, 3);
    assert.equal(
      report.bins.reduce((n, b) => n + b.delivered, 0),
      3,
    );
  }
});

test('no decisions have no approval rate, even with outstanding older work', () => {
  const today = productivity(people, [task('delivered', 1)], 'today', at(14));
  assert.equal(today.rate, null);
  assert.equal(today.delivered, 0);
  assert.equal(today.awaiting, 1);
  assert.equal(today.team.length, 1);
  assert.equal(productivity([], [], 'all', at(14)).bins.length, 1);
});

test('open work follows the current worker, consultant or reviewer, without double counting', () => {
  const jobs = [
    task('working'),
    task('queued'),
    task('blocked'),
    task('waiting'),
    task('failed'),
    task('working', 14, { consult: { agent: 'b' } }),
    task('delivered', 14, { reviewing: 'c', accountable: 'b' }),
    task('delivered', 14, { reviewLead: 'c' }),
    task('delivered', 14, { accountable: 'b' }),
    task('blocked', 14, { reviewing: 'c' }),
    task('delivered', 14, { reviewHelp: { to: 'b' }, reviewLead: 'c' }),
    task('accepted'),
    task('revision'),
    task('cancelled', 14, { reviewHelp: { to: 'b' } }),
    { type: 'chat', agent: 'a', status: 'working' },
  ];
  assert.deepEqual(Object.fromEntries(workload(jobs)), { a: 5, b: 3, c: 3 });
});

test('productivity shows job titles and current open work scoped by project regardless of period', () => {
  const staff = [
    { id: 'a', name: 'Ana', role: 'Product Designer' },
    { id: 'b', name: 'Bo', role: 'Lead' },
  ];
  const jobs = [
    task('waiting', 1, { projectId: 'site' }),
    task('delivered', 1, { projectId: 'site', reviewing: 'b' }),
    task('working', 14, { projectId: 'other' }),
  ];
  const tasks = scopedTasks({ jobs }, 'site');
  for (const period of ['today', 'all']) {
    const { team } = productivity(staff, tasks, period, at(14));
    assert.deepEqual(
      team.map((r) => [r.role, r.open]),
      [
        ['Product Designer', 1],
        ['Lead', 1],
      ],
    );
    assert.equal(team[0].delivered, period === 'today' ? 0 : 1);
  }
  assert.equal(workload(jobs).get('a'), 2);
});

test('VP receives only numeric summaries of authorized work and respects selected project', () => {
  const state = {
    people,
    projects: [
      { id: 'ok', grants: { a: 'read' } },
      { id: 'restricted', grants: {} },
    ],
    jobs: [
      task('accepted', 14, { time: 1 }),
      task('accepted', 14, { time: 1, projectId: 'ok', brief: 'source text' }),
      task('revision', 14, { time: 1, projectId: 'restricted' }),
    ],
  };
  assert.equal(scopedTasks(state).length, 3);
  assert.equal(briefing(state, {}, 'a').all.delivered, 2);
  assert.equal(briefing(state, { projectId: 'ok' }, 'a').all.delivered, 1);
  assert.doesNotMatch(JSON.stringify(briefing(state, {}, 'a')), /source text/);
  delete state.projects[0].grants.a;
  assert.equal(briefing(state, {}, 'a').all.delivered, 1);
});

test('repeated VP requests produce individual chart links and an offline fallback', async () => {
  const state = newOffice();
  const [vp, bsa] = state.people;
  let online = true;
  const office = new Office(
    state,
    () => {},
    async (prompt) => {
      if (!online) throw Error('offline');
      return { answer: 'Summary', productivity: 'month' };
    },
  );
  for (let i = 0; i < 2; i++) {
    const job = office.start(vp.id, 'chat', 'How much did we deliver?');
    await setImmediate();
    assert.equal(job.productivity, 'month');
    assert.equal(vp.messages.at(-1).result, job.id);
  }
  const other = office.start(bsa.id, 'chat', 'Team stats');
  await setImmediate();
  assert.equal(other.productivity, undefined);
  online = false;
  const offline = office.start(vp.id, 'chat', 'Mara, show me our productivity chart today');
  await setImmediate();
  assert.equal(offline.productivity, 'today');
  assert.equal(offline.status, 'failed');
  assert.equal(state.jobs.length, 4);
});
