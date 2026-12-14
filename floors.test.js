import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { rooms, planFor, plans, lookFor, gallery, walkers } from './public/floors.js';

test('idle employees meet across floors, step aside for work, and share only approved lessons', () => {
  const s = newOffice(),
    [a, b] = s.people;
  const office = new Office(
    s,
    () => {},
    () => {
      throw Error('no model on breaks');
    },
  );
  const task = {
    type: 'task',
    id: 'example',
    agent: a.id,
    learn: true,
    status: 'accepted',
    lesson: 'Test edge cases first.',
  };
  s.jobs.push(task);
  const room = rooms(s.people)[0],
    desks = plans[0].desks;
  const visit = office.lounge.stroll(room.name, 1);
  assert.deepEqual(visit.tip, { from: a.id, to: b.id, job: task.id });
  assert.equal(office.lounge.stroll(room.name, 1), undefined);
  const meet = walkers(room, desks, [a, b], visit, visit.time + 8000);
  assert.equal(meet.length, 2);
  assert.equal(meet.filter((w) => w.talking).length, 1);
  assert.equal(meet.filter((w) => w.guest).length, 1);
  assert.deepEqual(walkers(room, desks, [b], visit, visit.time + 8000), []);
  assert.ok(walkers(room, desks, [a, b], visit, visit.time + 2000).every((w) => w.walking));
  assert.equal(office.busy(a), false);
  visit.time -= 181000;
  s.quiet = true;
  assert.equal(office.lounge.stroll(room.name, 1), undefined);
});

test('floor looks are distinct, survive reload and shuffle without moving anybody', () => {
  const state = newOffice();
  const office = new Office(state, () => {}, null);
  for (const role of ['Software Engineer', 'Designer'])
    office.hire({ name: role, role, trait: 'Warm', method: 'Careful' });
  const floors = rooms(state.people);
  const looks = floors.map((room) => lookFor(state, room));
  for (const key of ['scene', 'palette', 'wall', 'sky', 'finish', 'lounge'])
    assert.equal(new Set(looks.map((l) => l[key])).size, 4);
  for (const prop of ['P', 'A'])
    assert.equal(new Set(gallery.map((order) => order.indexOf(prop))).size, 4);
  const copy = JSON.parse(JSON.stringify(state));
  new Office(copy, () => {}, null);
  assert.deepEqual(
    looks,
    floors.map((room) => lookFor(copy, room)),
  );
  office.decorate(floors[0].name);
  const changed = lookFor(state, floors[0]);
  assert.equal(changed.pet, looks[0].pet);
  assert.equal(new Set(looks.map((x) => x.pet)).size, 4);
  assert.notEqual(looks[0].pet % 2, looks[1].pet % 2);
  assert.notEqual(changed.scene, looks[0].scene);
  assert.notEqual(changed.wall, looks[0].wall);
  assert.deepEqual(
    looks.slice(1),
    floors.slice(1).map((room) => lookFor(state, room)),
  );
  assert.deepEqual(copy.people, state.people);
  assert.equal(state.jobs.length, 0);
  assert.throws(() => office.decorate('Unknown'));
});

test('room plans keep all six desks in bounds and delegated arrangements persist locally', () => {
  const state = newOffice(),
    [vp, analyst] = state.people;
  const office = new Office(state, () => {}, null);
  for (const { desks } of plans) {
    assert.equal(desks.length, 6);
    for (const [x, y] of desks) {
      assert.ok(x >= 57 && x <= 503 && y >= 100 && y <= 310);
      assert.equal(
        desks.filter(([a, b]) => Math.abs(a - x) < 115 && Math.abs(b - y) < 88).length,
        1,
      );
    }
  }
  assert.throws(() => office.arrange(vp.team, null, analyst.id));
  office.arrange(analyst.team, 3);
  office.arrange(analyst.team, null, analyst.id);
  const saved = structuredClone(state);
  assert.notEqual(planFor(saved, rooms(saved.people)[1]), 3);
  assert.equal(saved.layouts[0].by, analyst.id);
  assert.equal(saved.jobs.length, 0);
});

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
  for (let i = 1; i <= 7; i++)
    office.hire({ ...coordinator, role: 'Software Engineer', name: 'Dev ' + i });
  assert.deepEqual(
    rooms(state.people).map((r) => [r.floor, r.title, r.people.length]),
    [
      [1, 'Leadership', 1],
      [2, 'Product', 1],
      [3, 'Engineering · Room 1', 6],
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
