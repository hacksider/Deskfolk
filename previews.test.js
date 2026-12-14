import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Previews, testAddress } from './previews.js';

test('test links are explicit local HTTP endpoints only', () => {
  assert.equal(testAddress('http://localhost:5180'), 'http://localhost:5180/');
  assert.equal(testAddress('http://127.0.0.1:5001/demo'), 'http://127.0.0.1:5001/demo');
  for (const invalid of ['https://example.com', 'file:///C:/', 'http://localhost:4376/state',
    'http://localhost:5011/', 'http://user@localhost:5180/', 'http://localhost:5180/?secret',
    'http://localhost:5180@evil.net/', 'http://127.0.0.1:80', 'javascript:alert(1)'])
    assert.throws(() => testAddress(invalid, 5011));
});

test('private captures survive failed refreshes, replace stale files and handle restarts', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'deskfolk-previews-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const project = { id: 'demo', testUrl: 'http://localhost:5180/' };
  const job = { status: 'accepted', projectId: project.id, completion: {} };
  const office = { state: { jobs: [job] }, projects: { items: [project] }, save() {} };
  const file = join(folder, 'office.json');
  let offline = false;
  const previews = new Previews(office, file, async () => {
    if (offline) throw Error('Offline');
    return [Buffer.from('wide'), Buffer.from('narrow')];
  });
  assert.throws(() => previews.request({ ...job, status: 'delivered' }));
  previews.request(job);
  previews.request(job);
  await previews.queue;
  const first = job.completion.preview;
  assert.equal(first.status, 'ready');
  assert.equal(previews.image(first.images[0]).toString(), 'wide');
  assert.throws(() => previews.image('../office.json'));
  offline = true;
  previews.request(job);
  await previews.queue;
  assert.equal(job.completion.preview.status, 'unavailable');
  assert.deepEqual(job.completion.preview.images, first.images);
  offline = false;
  previews.request(job);
  await previews.queue;
  assert.throws(() => previews.image(first.images[0]));
  assert.equal(readdirSync(folder).length, 2);
  job.completion.preview.status = 'pending';
  new Previews(office, file);
  assert.equal(job.completion.preview.status, 'interrupted');
});
