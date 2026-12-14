import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { topics } from './lounge.js';
import { interactions } from './public/interactions.js';

function setup(ask) {
  const state = newOffice(),
    [a, b] = state.people;
  const office = new Office(state, () => {}, ask);
  return { state, a, b, office };
}
test('prior handoffs and consultations appear on both sides, without unrelated or private conversations', () => {
  const { state, a, b } = setup();
  a.messages.push({ text: 'confidential chat' });
  const task = {
    id: 'first',
    agent: b.id,
    manager: a.id,
    type: 'task',
    brief: 'Design checkout',
    time: 1,
    thread: [
      { from: b.id, to: a.id, message: 'Which currency?', kind: 'Question', time: 2 },
      { from: a.id, to: b.id, message: 'Pesos.', kind: 'Reply', time: 3 },
      { from: b.id, to: 'someone-else', message: 'Additional details', kind: 'Reply', time: 4 },
    ],
    result: 'Delivery',
    report: 'Ready',
    completed: 5,
  };
  a.messages.push({ link: task.id, text: b.name + ' reported back. Ready' });
  state.jobs.push(task, { type: 'review', agent: a.id, subject: b.id, result: 'private review' });
  const rows = interactions(state, a.id, 'work')[0].lines;
  assert.deepEqual(
    rows.map((l) => l.kind),
    ['Assignment', 'Question', 'Reply', 'Report'],
  );
  assert.deepEqual(
    rows.map((l) => l.time),
    [1, 2, 3, 5],
  );
  assert.equal(interactions(state, b.id)[0].lines.length, 5);
  assert.equal(interactions(state, 'stranger').length, 0);
  assert.equal(interactions(state, b.id, 'fun').length, 0);
});
test('automatic scenes respect quiet mode, busy employees and spacing, and survive a reload', () => {
  const { office, state, a, b } = setup(() => {
    throw Error('unexpected model call');
  });
  state.quiet = true;
  assert.equal(office.lounge.automatic(), undefined);
  state.quiet = false;
  state.jobs.push({ type: 'chat', agent: b.id, status: 'working' });
  assert.equal(office.lounge.automatic(), undefined);
  state.jobs.pop();
  const first = office.lounge.automatic();
  assert.equal(first.lines.length, 3);
  assert.equal(office.lounge.automatic(), undefined);
  assert.equal(interactions(state, a.id, 'work').length, 0);
  first.time -= 31 * 60000;
  const next = office.lounge.automatic();
  assert.notEqual(first.title, next.title);
  const restored = new Office(structuredClone(state), () => {}, null);
  assert.deepEqual(interactions(restored.state, b.id, 'fun'), interactions(state, a.id, 'fun'));
  assert.equal(restored.lounge.automatic(), undefined);
});
test('a live break uses the two personalities and the real first reply without consulting the work context', async () => {
  const calls = [];
  const { office, state, a, b } = setup(async (prompt) => {
    calls.push(prompt);
    return { answer: calls.length === 1 ? 'Tea or catnip?' : 'Both, in separate mugs.' };
  });
  a.messages.push({ text: 'secret project details' });
  const id = office.lounge.start(a.id, b.id, topics[0]);
  assert.throws(() => office.lounge.start(b.id, a.id, topics[0]), /available/);
  assert.equal(office.busy(a), false);
  await settle();
  assert.equal(calls.length, 2);
  assert.match(calls[0], /Decisive strategist/);
  assert.match(calls[1], /Methodical investigator/);
  assert.match(calls[1], /Tea or catnip/);
  assert.doesNotMatch(calls.join(''), /secret project details/);
  assert.equal(state.jobs.length, 0);
  assert.equal(office.evidence(b.id).length, 0);
  assert.doesNotMatch(office.prompt({ type: 'chat', brief: 'How are you?' }, a), /catnip/);
  for (const p of [a, b]) {
    const group = interactions(state, p.id)[0];
    assert.equal(group.id, id);
    assert.equal(group.pending, false);
    assert.deepEqual(
      group.lines.map((l) => l.from),
      [a.id, b.id],
    );
  }
});
test('fired employees retain their attribution and replacements do not inherit past conversations', () => {
  const { state, office, a, b } = setup();
  const old = office.lounge.automatic();
  office.fire(b.id);
  const replacement = office.hire({ kind: 'bsa', name: b.name });
  assert.ok(interactions(state, a.id).some((g) => g.id === old.id));
  assert.ok(!interactions(state, replacement.id).some((g) => g.id === old.id));
  assert.throws(() => office.lounge.start(a.id, b.id, topics[0]), /no longer/);
});
test('an interrupted or failed break never fabricates a reply or blocks later work', async () => {
  const { office, state, a, b } = setup(async () => {
    throw Error('offline');
  });
  assert.throws(() => office.lounge.start(a.id, a.id, topics[0]));
  assert.throws(() => office.lounge.start(a.id, b.id, 'unapproved topic'));
  office.lounge.start(a.id, b.id, topics[1]);
  const copy = structuredClone(state);
  new Office(copy, () => {}, null);
  assert.equal(copy.breaks[0].pending, false);
  await settle();
  assert.equal(state.breaks[0].pending, false);
  assert.equal(state.breaks[0].lines.length, 0);
  assert.match(state.breaks[0].error, /interrupted/);
});
test('a report is tied to the actual recipient, even after a change of VP', async () => {
  const { office, state, a, b } = setup(async () => ({
    answer: 'Done',
    report: 'Review the flow',
    issue: { message: 'Risk', blocking: false },
  }));
  office.start(b.id, 'task', 'Draft a flow');
  await settle();
  office.fire(a.id);
  const successor = office.hire({ kind: 'vp', name: 'Kim' });
  const rows = interactions(state, a.id, 'work')[0].lines;
  assert.deepEqual(
    rows.map((e) => e.kind),
    ['Risk', 'Report'],
  );
  assert.equal(interactions(state, successor.id, 'work').length, 0);
});
