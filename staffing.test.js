import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newOffice, Office } from './office.js';
import { workload } from './public/productivity.js';

const pause = () => new Promise(() => {});
function setup() {
  const state = newOffice();
  const office = new Office(state, () => {}, pause);
  const [vp, employee] = state.people;
  const add = (count, options = {}, instance = office) => Array.from({ length: count }, () =>
    instance.start(employee.id, 'task', 'Check requirements', null, 'You', null, options));
  return { state, office, vp, employee, add };
}

test('21 tickets alert the VP and the next distinct overload hires once and shares the queue', () => {
  const { state, office, vp, employee, add } = setup();
  const active = add(20)[0];
  assert.equal(employee.capacity, undefined);
  add(1);
  assert.equal(employee.capacity.strikes, 1);
  assert.match(vp.messages.at(-1).text, /21 open tickets/);
  for (let i = 0; i < 8; i++) office.schedule();
  assert.equal(state.people.length, 2);
  add(1);
  const helper = state.people[2];
  assert.equal(helper.supportFor, employee.id);
  assert.equal(helper.team, employee.team);
  assert.equal(helper.kind, 'staff');
  assert.equal(active.agent, employee.id);
  assert.equal(active.status, 'working');
  assert.deepEqual(Object.fromEntries(workload(state.jobs)), { [employee.id]: 20, [helper.id]: 2 });
  const shared = state.jobs.filter((job) => job.agent === helper.id);
  assert.equal(shared.filter((job) => job.status === 'working').length, 1);
  assert.ok(shared.every((job) => job.accountable === employee.id && job.originalAgent === employee.id));
  add(3);
  assert.equal(state.people.length, 3);
  assert.equal(workload(state.jobs).get(helper.id), 5);
});

test('an available qualified peer takes work first and preserves dependencies and read restrictions', () => {
  const { state, office, employee, add } = setup();
  const peer = office.hire({ name: 'Alex', role: employee.role, trait: 'Quick', method: 'Check facts' });
  peer.team = employee.team;
  const { id } = office.projects.createOfficeProject('Client');
  const first = add(20, { solo: true })[0];
  const [job] = add(1, { projectId: id, depends: [first.id], localOnly: true });
  assert.equal(job.agent, peer.id);
  assert.equal(job.localOnly, true);
  assert.equal(job.permission, 'read');
  assert.deepEqual(job.depends, [first.id]);
  assert.equal(job.status, 'waiting');
  assert.equal(office.projects.allowed(id, peer.id), true);
  assert.equal(state.people.length, 3);
});

test('restarts, retries and owner questions do not count as repeated overloads', () => {
  const { state, employee, add } = setup();
  const [first] = add(21);
  const restored = new Office(state, () => {}, pause);
  restored.board.retry(first);
  add(1, { defer: true, solo: true }, restored)[0].issues.push({ kind: 'question', blocking: true });
  restored.schedule();
  assert.equal(employee.capacity.strikes, 1);
  assert.equal(state.people.length, 2);
  add(1, {}, restored);
  assert.equal(state.people.length, 3);
});

test('disabled hiring, solo work and restricted projects prevent automatic recruitment', () => {
  const { state, office, employee, add } = setup();
  state.requireApproval = true;
  add(22, { solo: true });
  const { id } = office.projects.createOfficeProject('Restricted');
  const project = office.projects.get(id);
  project.automatic = false;
  project.grants[employee.id] = 'read';
  const [restricted] = add(1, { projectId: id });
  assert.equal(state.people.length, 2);
  state.requireApproval = false;
  office.schedule();
  assert.equal(state.people.length, 2);
  state.requireApproval = true;
  add(1);
  assert.equal(state.people.length, 2);
  state.requireApproval = false;
  office.schedule();
  assert.equal(state.people.length, 3);
  assert.equal(restricted.agent, employee.id);
  assert.equal(office.projects.allowed(id, state.people[2].id), false);
  assert.ok(state.jobs.filter((job) => job.solo).every((job) => job.agent === employee.id));
});
