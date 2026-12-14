import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { rooms } from './public/floors.js';

const coordinator = {
  name: 'Jo',
  role: 'Office Coordinator',
  trait: 'Practical',
  method: 'Keep teams together.',
  reason: 'Organize floors.',
};

test('existing offices migrate by role, group teammates and add overflow rooms', () => {
  const state = newOffice();
  state.people.forEach((p) => delete p.team);
  const office = new Office(state, () => {}, null);
  for (let i = 1; i <= 5; i++)
    office.hire({ ...coordinator, role: 'Software Engineer', name: 'Dev ' + i });
  assert.deepEqual(
    rooms(state.people).map((r) => [r.floor, r.title, r.people.length]),
    [
      [1, 'Leadership', 1],
      [2, 'Product', 1],
      [3, 'Engineering · Room 1', 4],
      [3, 'Engineering · Room 2', 1],
    ],
  );
  office.fire(state.people[3].id);
  assert.equal(rooms(state.people)[2].title, 'Engineering');
  assert.deepEqual(rooms([]), []);
});
test('VP assigns existing and newly hired staff together, without changing Git access', async () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  state.projects = [{ id: 'folder', grants: { [analyst.id]: 'read' } }];
  const office = new Office(
    state,
    () => {},
    async () => ({
      answer: 'Together.',
      hires: [coordinator],
      placements: [
        { id: analyst.id, team: 'Client Services' },
        { id: 'new:1', team: 'client   services' },
      ],
    }),
  );
  office.start(vp.id, 'chat', 'Hire a coordinator for client services.');
  await settle();
  const saved = JSON.parse(JSON.stringify(state));
  new Office(saved, () => {}, null);
  assert.equal(rooms(saved.people)[1].people.length, 2);
  assert.equal(saved.people[2].team, 'Client Services');
  assert.equal(saved.people[2].placedBy, vp.name);
  assert.deepEqual(saved.projects[0].grants, { [analyst.id]: 'read' });
});
test('invalid placements cannot partially move people or hire', async () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const office = new Office(
    state,
    () => {},
    async () => ({
      answer: 'Ready',
      hires: [coordinator],
      placements: [
        { id: analyst.id, team: 'Support' },
        { id: 'missing', team: 'Unknown' },
      ],
    }),
  );
  office.start(vp.id, 'chat', 'Arrange seating');
  await settle();
  assert.equal(analyst.team, 'Product');
  assert.equal(state.people.length, 2);
  assert.match(vp.messages.at(-1).text, /couldn’t dispatch/);
});
test('a new coordinator completes a real seating assignment using only the roster', async () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  vp.messages.push({ text: 'sensitive owner note' });
  let instructions;
  const office = new Office(
    state,
    () => {},
    async (prompt, mode) => {
      if (mode === 'seating') {
        instructions = prompt;
        return {
          answer: 'Analyst belongs with delivery.',
          placements: [{ id: analyst.id, team: 'Delivery' }],
          hires: [coordinator],
        };
      }
      return {
        answer: 'Handed off.',
        hires: [coordinator],
        organizer: { id: 'new:1', brief: 'Place our analyst with Delivery.' },
      };
    },
  );
  office.start(vp.id, 'chat', 'Hire a coordinator to organize the office');
  await settle();
  const task = state.jobs[0];
  assert.equal(task.status, 'delivered');
  assert.equal(task.manager, vp.id);
  assert.equal(task.agent, state.people[2].id);
  assert.equal(analyst.team, 'Delivery');
  assert.equal(analyst.placedBy, 'Jo');
  assert.match(vp.messages.at(-1).text, /reported back.*Delivery/);
  assert.doesNotMatch(instructions, /sensitive owner note/);
  assert.equal(state.people.length, 3);
});
test('a stale delegated move never overwrites a newer arrangement', async () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  let finish;
  const office = new Office(
    state,
    () => {},
    async (_, mode) =>
      mode === 'seating'
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : { answer: 'Handed off', organizer: { id: analyst.id, brief: 'Group work by team.' } },
  );
  office.start(vp.id, 'chat', 'Organize the office');
  await settle();
  office.hire(coordinator);
  finish({ answer: 'Ready', placements: [{ id: analyst.id, team: 'Stale' }] });
  await settle();
  assert.equal(state.jobs[0].status, 'failed');
  assert.equal(analyst.team, 'Product');
});
