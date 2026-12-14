import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { Office, newOffice } from './office.js';
import { topics } from './lounge.js';
import { interactions } from './public/interactions.js';
import { parseFeed } from './news.js';

test('only fresh public stories enter the lounge, with source attribution and no work calls', () => {
  const { office, a, b, state } = setup(() => {
    throw Error('No model call expected');
  });
  const feed = (time, url) =>
    '<item><title><![CDATA[Launch day]]></title><pubDate>' +
    new Date(time).toUTCString() +
    '</pubDate><link>' +
    url +
    '</link></item>';
  const url = 'https://www.nasa.gov/news/';
  const stories = parseFeed(
    feed(Date.now(), url) + feed(0, url) + feed(Date.now(), 'https://example.com/'),
    'NASA',
  );
  assert.equal(stories.length, 1);
  office.lounge.news = stories;
  office.lounge.start(a.id, b.id, 'Latest news and events');
  const chat = state.breaks.at(-1);
  assert.equal(chat.story.url, url);
  assert.match(chat.lines[0].message, /Launch day/);
  assert.equal(state.jobs.length, 0);
  assert.doesNotMatch(office.prompt({ type: 'chat', brief: 'Anything new?' }, a), /Launch day/);
  office.lounge.news = [{ ...stories[0], published: 0 }];
  assert.ok(!office.lounge.topics.includes('Latest news and events'));
  office.lounge.start(a.id, b.id, 'Our hobbies');
  assert.ok(state.breaks.at(-1).lines[0].message.includes(a.hobby));
});

test('walks rotate sourced trends and jokes without repeating the last headline or using a model', () => {
  const { office, state, a, b } = setup(() => {
    throw Error('Unexpected model request');
  });
  office.lounge.news = ['One', 'Two'].map((title) => ({
    source: 'BBC Technology',
    published: Date.now(),
    title,
    url: 'https://www.bbc.com/' + title,
  }));
  const walk = () => {
    const entry = office.lounge.stroll(a.team, 1);
    entry.time -= 181000;
    return entry;
  };
  const first = walk(),
    second = walk(),
    third = walk();
  assert.ok(first.story);
  assert.notEqual(first.story.url, third.story.url);
  assert.equal(second.title, 'Tell me a joke');
  assert.equal(state.jobs.length, 0);
  office.lounge.news[0].published = office.lounge.news[1].published = 0;
  assert.throws(() => office.lounge.start(a.id, b.id, first.title), /available/);
});
test('employees have distinct perspectives and can debate locally without importing the exchange into work', () => {
  const { office, state, a, b } = setup(() => {
    throw Error('Unexpected model call');
  });
  assert.notEqual(a.viewpoint, b.viewpoint);
  office.lounge.start(a.id, b.id, 'Friendly debate');
  const scene = state.breaks.at(-1);
  assert.match(scene.lines[0].message, /one-week trial/);
  assert.match(scene.lines[1].message, /interrupted/);
  const prompt = office.prompt({ type: 'chat', brief: 'Your take?' }, a);
  assert.ok(prompt.includes(a.viewpoint));
  assert.match(prompt, /respectfully challenge/);
  assert.doesNotMatch(prompt, /quiet mornings/);
});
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
test('all manual coffee topics work offline, avoid immediate repeats and never call a model', () => {
  let calls = 0;
  const { office, state, a, b } = setup(() => {
    calls++;
    throw Error('offline');
  });
  state.quiet = true;
  a.messages.push({ text: 'private project data' });
  for (const topic of topics) {
    office.lounge.start(a.id, b.id, topic);
    const id = office.lounge.start(a.id, b.id, topic);
    const last = state.breaks.at(-1);
    assert.equal(last.id, id);
    assert.equal(last.source, 'simulated');
    assert.notEqual(last.lines[2].message, state.breaks.at(-2).lines[2].message);
    assert.deepEqual(
      last.lines.map((l) => l.from),
      [a.id, b.id, a.id],
    );
    assert.doesNotMatch(JSON.stringify(last), /private project data/);
    assert.ok(
      !office.prompt({ type: 'chat', brief: 'Update?' }, a).includes(last.lines[2].message),
    );
  }
  assert.equal(calls, 0);
  assert.equal(state.jobs.length, 0);
  assert.equal(office.evidence(b.id).length, 0);
  assert.equal(office.busy(a), false);
  assert.deepEqual(interactions(state, a.id, 'fun'), interactions(state, b.id, 'fun'));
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
test('legacy breaks survive reload without resuming model work', () => {
  const { office, state, a, b } = setup();
  assert.throws(() => office.lounge.start(a.id, a.id, topics[0]));
  assert.throws(() => office.lounge.start(a.id, b.id, 'unapproved topic'));
  state.breaks.push({ source: 'live', pending: true, lines: [], pair: [a.id, b.id] });
  new Office(state, () => {}, null);
  assert.equal(state.breaks[0].pending, false);
  assert.match(state.breaks[0].error, /restarted/);
  assert.equal(state.breaks[0].source, 'live');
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
