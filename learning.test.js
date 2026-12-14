import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { experience } from './learning.js';
import { topics } from './lounge.js';

const tip = 'For checkout forms, test keyboard navigation before launch.';
const task = { type: 'task', brief: 'Test checkout errors', depends: [], issues: [], thread: [] };
function setup() {
  const state = newOffice(),
    [vp, author] = state.people,
    calls = [];
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      calls.push({ prompt, mode });
      return { answer: 'Delivered.', report: 'Checked the form.', lesson: tip };
    },
  );
  const peer = office.hire({
    name: 'Sam',
    role: 'Designer',
    trait: 'Curious',
    method: 'Prototype first.',
  });
  return { state, office, vp, author, peer, calls };
}

test('work lessons are opt-in, relevant, persistent and use no separate model call', async () => {
  const { state, office, vp, author, peer, calls } = setup();
  const job = office.start(author.id, 'task', 'Design checkout');
  await settle();
  assert.equal(job.lesson, tip);
  assert.throws(() => office.setLearning(job.id, true), /accepted/);
  assert.ok(!office.prompt(task, peer).includes(tip));
  office.decide(job.id, true, undefined, true);
  assert.equal(calls.length, 1);
  const saved = structuredClone(state);
  const restored = new Office(saved, () => {}, null);
  assert.ok(restored.prompt(task, peer).includes(tip));
  assert.ok(!restored.prompt({ ...task, brief: 'Plan holiday staffing' }, peer).includes(tip));
  assert.match(restored.prompt({ ...task, type: 'chat' }, vp), /"relatedAcceptances":1/);
  assert.ok(!restored.prompt({ ...task, solo: true }, peer).includes(tip));
  restored.setLearning(job.id, false);
  assert.ok(!restored.prompt(task, peer).includes(tip));
  office.lounge.start(author.id, peer.id, topics[0]);
  assert.equal(calls.length, 1);
  assert.equal(state.jobs.length, 1);
});

test('accept only, requested revisions, private feedback and independent work respect boundaries', async () => {
  const { office, author, peer } = setup();
  const job = office.start(author.id, 'task', 'Design checkout');
  await settle();
  office.decide(job.id, true);
  assert.ok(!office.prompt(task, author).includes(tip));
  office.setLearning(job.id, true);
  job.solo = true;
  assert.ok(office.prompt(task, author).includes(tip));
  assert.ok(!office.prompt(task, peer).includes(tip));
  const other = office.start(author.id, 'task', 'Review shipping process');
  await settle();
  office.decide(other.id, false, 'Include weekend estimates.');
  await settle();
  const request = { ...task, brief: 'More shipping options' };
  assert.match(office.prompt(request, author), /Include weekend estimates/);
  assert.doesNotMatch(office.prompt(request, peer), /Include weekend estimates/);
  assert.throws(() => office.setLearning(other.id, true), /accepted/);
  assert.ok(!office.prompt(request, peer).includes(tip));
});

test('project lessons cannot cross grants or move to office chat, and related matches are bounded', () => {
  const { state, office, author, peer, vp } = setup();
  const grants = { [author.id]: 'read', [peer.id]: 'read', [vp.id]: 'read' };
  state.projects.push({ id: 'one', name: 'One', grants }, { id: 'two', name: 'Two', grants });
  for (let i = 0; i < 6; i++)
    state.jobs.push({
      ...task,
      agent: author.id,
      status: 'accepted',
      projectId: 'one',
      id: 'task' + i,
      lesson: 'Check checkout case ' + i,
      learn: true,
      decided: i,
    });
  const scoped = { ...task, projectId: 'one' };
  assert.deepEqual(experience(state, scoped, peer).lessons, [
    'Check checkout case 5',
    'Check checkout case 4',
    'Check checkout case 3',
  ]);
  assert.match(office.prompt(scoped, peer), /Check checkout case 5/);
  assert.doesNotMatch(office.prompt({ ...task, projectId: 'two' }, peer), /Check checkout case/);
  assert.doesNotMatch(office.prompt({ ...task, type: 'chat' }, vp), /Check checkout case/);
  delete grants[peer.id];
  assert.throws(() => office.prompt(scoped, peer), /access/);
});
test('consultants and partial deliveries cannot publish a lesson', async () => {
  const { state, office, author, peer } = setup();
  const replies = [
    { answer: 'Question', lesson: 'Premature', consult: { id: peer.id, question: 'Thoughts?' } },
    { answer: 'Yes', lesson: 'An aside' },
    { answer: 'Final', lesson: tip },
  ];
  office.ask = async () => replies.shift();
  const job = office.start(author.id, 'task', task.brief);
  await settle();
  assert.equal(job.lesson, tip);
  assert.equal(state.jobs.length, 1);
  assert.equal(job.status, 'delivered');
});
