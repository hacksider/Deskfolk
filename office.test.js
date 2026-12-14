import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Office, newOffice, active } from './office.js';
import { setImmediate } from 'node:timers/promises';

function setup(reply = async () => ({ answer: 'Delivered sample' })) {
  const state = newOffice(),
    prompts = [];
  const office = new Office(
    state,
    () => {},
    async (text, structured) => {
      prompts.push({ text, structured });
      return reply(text, structured);
    },
  );
  return { state, office, prompts, vp: state.people[0], bsa: state.people[1] };
}
const hire = {
  name: 'Eli',
  role: 'Editor',
  trait: 'Patient',
  method: 'Check every heading twice.',
};
const editor = { ...hire, reason: 'Polish the launch copy.' };
const author = { ...editor, name: 'Ana', role: 'Writer', reason: 'Write the draft.' };

test('VP hires specialists and sends a dependent assignment to their new desks', async () => {
  const { office, state, vp, prompts } = setup(async (_, mode) =>
    mode === true
      ? {
          answer: 'I need two specialists.',
          hires: [author, editor],
          plan: [
            { id: 'new:1', brief: 'Draft', after: [] },
            { id: 'new:2', brief: 'Proofread', after: [1] },
          ],
        }
      : { answer: 'Sample' },
  );
  office.start(vp.id, 'chat', 'Assemble a launch team and prepare the copy');
  await setImmediate();
  const [edit, draft] = state.jobs;
  assert.equal(draft.agent, state.people[2].id);
  assert.equal(edit.agent, state.people[3].id);
  assert.equal(state.people[3].reason, editor.reason);
  assert.equal(state.people[2].by, vp.name);
  assert.equal(edit.status, 'waiting');
  assert.equal(vp.messages.filter((m) => m.hire).length, 2);
  office.decide(draft.id, true);
  await setImmediate();
  assert.equal(edit.status, 'delivered');
  assert.match(prompts.at(-1).text, /Check every heading twice/);
});
test('bad staffing plans leave no partial hires or assignments', async () => {
  for (const reply of [
    { hires: [editor, editor] },
    { hires: [editor], plan: [{ id: 'new:1', brief: 'Draft', after: [1] }] },
    { hires: [editor], plan: [{ id: 'new:2', brief: 'Draft', after: [] }] },
    { hires: [editor, author, { ...editor, name: 'Ali' }, { ...editor, name: 'Al' }] },
  ]) {
    const { office, state, vp } = setup(async () => ({ answer: 'Ready', ...reply }));
    office.start(vp.id, 'chat', 'Hire and assign');
    await setImmediate();
    assert.equal(state.people.length, 2);
    assert.equal(state.nextLook, 2);
    assert.equal(state.jobs.length, 1);
    assert.match(vp.messages.at(-1).text, /couldn’t dispatch/);
  }
});
test('only VP chat with permission can hire, even if disabled mid-request', async () => {
  const { office, state, vp, bsa } = setup(async () => ({ answer: 'Ok', hires: [editor] }));
  office.start(vp.id, 'chat', 'Advice', null, 'You', null, { advice: true });
  office.start(bsa.id, 'chat', 'Hire');
  await setImmediate();
  office.start(vp.id, 'task', 'Hire');
  await setImmediate();
  office.start(vp.id, 'chat', 'Hire');
  state.requireApproval = true;
  await setImmediate();
  assert.equal(state.people.length, 2);
});
test('a project hire never inherits a Git grant', async () => {
  const { office, state, vp } = setup(async () => ({ answer: 'Ok', hires: [editor] }));
  state.projects.push({ id: 'repo', name: 'Sample', grants: { [vp.id]: 'edit' } });
  office.start(vp.id, 'chat', 'Hire an editor', null, 'You', null, { projectId: 'repo' });
  await setImmediate();
  assert.equal(state.people.length, 3);
  assert.equal(office.projects.allowed('repo', state.people[2].id), false);
  assert.match(vp.messages.at(-1).text, /Grant access/);
});

test('VP hires and delegates to a distinct analyst with a private context', async () => {
  const { state, office, prompts, vp, bsa } = setup(async (_, structured) =>
    structured === true
      ? { answer: 'Handing off', plan: [{ id: bsa.id, brief: 'Write requirements', after: [] }] }
      : { answer: 'Scope' },
  );
  assert.equal(bsa.by, vp.name);
  office.start(vp.id, 'chat', 'private business idea');
  await setImmediate();
  assert.equal(state.jobs[0].result, 'Scope');
  assert.equal(state.jobs[0].agent, bsa.id);
  assert.equal(state.jobs[0].source, vp.name);
  assert.equal(prompts[0].structured, true);
  assert.equal(prompts[1].structured, 'task');
  assert.match(prompts[1].text, /acceptance criteria/);
  assert.doesNotMatch(prompts[1].text, /private business idea/);
  assert.equal(vp.messages.at(-1).link, state.jobs[0].id);
  assert.match(office.prompt({ type: 'chat', brief: 'Status?' }, vp), /Handing off/);
  vp.messages.push({ text: 'Status?', sender: 'You' });
  assert.match(office.prompt({ type: 'chat', brief: 'Status?' }, vp), /Scope/);
});
test('recommendations require approval, and profiles change actual instructions', async () => {
  const { state, office, prompts, vp } = setup(async () => ({
    answer: 'Consider Eli',
    recommendation: hire,
  }));
  office.start(vp.id, 'chat', 'Suggest a hire');
  await setImmediate();
  assert.equal(state.people.length, 2);
  const p = office.hire({ ...vp.messages.at(-1).recommendation, byVP: true });
  assert.equal(p.by, vp.name);
  assert.throws(() => office.hire(hire), /taken/);
  office.start(p.id, 'task', 'Proofread this');
  assert.match(prompts.at(-1).text, /Check every heading twice/);
  assert.throws(() => office.fire(p.id), /Wait/);
  await setImmediate();
  office.fire(p.id);
  assert.equal(active(state).length, 2);
  assert.throws(() => office.start(p.id, 'chat', 'hello'), /no longer/);
  assert.ok(office.hire(hire).look !== p.look);
});
test('revision starts a second delivery and an evidence-based VP review', async () => {
  const { state, office, prompts, bsa, vp } = setup();
  const task = office.start(bsa.id, 'task', 'Prepare a plan');
  assert.throws(() => office.start(bsa.id, 'chat', 'Another'), /already/);
  assert.throws(() => office.start(vp.id, 'review', '', bsa.id), /evidence/);
  await setImmediate();
  office.decide(task.id, false, 'Missing milestones');
  await setImmediate();
  assert.equal(task.status, 'revision');
  assert.equal(state.jobs[0].subject, bsa.id);
  assert.equal(state.jobs[0].source, vp.name);
  assert.equal(state.jobs[1].status, 'delivered');
  assert.match(prompts.at(-1).text, /Missing milestones/);
  assert.match(prompts.at(-1).text, /Delivered sample/);
  assert.throws(() => office.decide(task.id, true));
});
test('three accepted tasks trigger exactly one VP check-in', async () => {
  const { state, office, bsa } = setup();
  for (let i = 0; i < 4; i++) {
    const task = office.start(bsa.id, 'task', 'Plan ' + i);
    await setImmediate();
    office.decide(task.id, true);
    await setImmediate();
  }
  assert.equal(state.jobs.filter((j) => j.type === 'review').length, 1);
});
test('failures and restarts preserve work and never fabricate results', async () => {
  const { state, office, bsa } = setup(async () => {
    throw Error('offline');
  });
  const job = office.start(bsa.id, 'task', 'First');
  await setImmediate();
  assert.equal(job.status, 'failed');
  assert.equal(job.result, undefined);
  job.status = 'working';
  new Office(state, () => {}, null);
  assert.match(job.error, /restarted/);
});
test('all agents including the VP can be fired and replaced', () => {
  const { state, office, bsa, vp } = setup();
  office.fire(vp.id);
  office.fire(bsa.id);
  assert.equal(active(state).length, 0);
  const boss = office.hire({ kind: 'vp', name: 'Ari' });
  assert.equal(office.chief(), boss);
  assert.throws(() => office.hire({ kind: 'vp', name: 'Other' }), /already/);
  assert.equal(office.hire({ kind: 'bsa', name: 'Jo', byVP: true }).by, 'Ari');
});
