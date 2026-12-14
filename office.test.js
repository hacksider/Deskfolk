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
const hire = { name: 'Eli', role: 'Editor', trait: 'Patient', method: 'Check every heading twice.' };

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
