import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

test(
  'local server delivers modules, rejects external writes, and persists team changes',
  { timeout: 45000 },
  async (t) => {
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    socket.close();
    const base = 'http://127.0.0.1:' + port;
    const dir = mkdtempSync(join(tmpdir(), 'deskfolk-test-'));
    let server;
    async function boot() {
      server = spawn(process.execPath, ['server.js'], {
        env: { ...process.env, DESKFOLK_DATA: dir, PORT: String(port) },
        windowsHide: true,
      });
      const [msg] = await once(server.stdout, 'data');
      assert.ok(String(msg).includes(base));
    }
    async function stop() {
      if (server?.exitCode === null) {
        const exited = once(server, 'exit');
        server.kill();
        await exited;
      }
    }
    t.after(async () => {
      await stop();
      rmSync(dir, { recursive: true, force: true });
    });
    await boot();
    for (const path of [
      '/',
      '/app.js',
      '/learning.js',
      '/interactions.js',
      '/productivity.js',
      '/floors.js',
      '/positions.js',
      '/art.js',
      '/marked.js',
      '/purify.js',
      '/font.woff2',
      '/icons.svg',
      '/style.css',
    ]) {
      const res = await fetch(base + path);
      assert.equal(res.status, 200, path);
      if (path.endsWith('.js')) assert.match(res.headers.get('content-type'), /javascript/);
      assert.ok((await res.arrayBuffer()).byteLength > 0);
    }
    assert.equal((await fetch(base + '/.deskfolk/office.json')).status, 403);
    const send = (data, origin = base) =>
      fetch(base + '/action', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
    const hire = {
      action: 'hire',
      name: 'Robin',
      role: 'Editor',
      trait: 'Curious',
      method: 'Check spelling.',
    };
    assert.equal((await send(hire, 'https://example.org')).status, 403);
    const result = await (await send(hire)).json();
    assert.equal(result.people.length, 3);
    assert.equal(result.breaks.length, 2);
    assert.ok(result.breaks[1].pair.includes(result.id));
    const simulated = await (
      await send({
        action: 'coffee',
        from: result.id,
        to: result.people[0].id,
        topic: result.topics[0],
      })
    ).json();
    assert.equal(simulated.breaks.at(-1).source, 'simulated');
    assert.equal(simulated.breaks.at(-1).lines.length, 3);
    assert.equal(simulated.jobs.length, 0);
    const vp = result.people[0].id;
    assert.equal((await send({ action: 'rename', id: vp, name: 'ROBIN' })).status, 400);
    await send({ action: 'rename', id: vp, name: 'Lia Reyes' });
    await send({ action: 'rename', id: result.id, name: 'Alex' });
    await send({ action: 'quiet', quiet: true });
    await send({ action: 'hiring', enabled: false });
    await stop();
    await boot();
    const saved = await (await fetch(base + '/state')).json();
    assert.equal(saved.people[2].name, 'Alex');
    assert.equal(saved.people[0].name, 'Lia Reyes');
    assert.equal(saved.people[0].id, vp);
    assert.equal(saved.people[0].kind, 'vp');
    assert.deepEqual(saved.breaks, simulated.breaks);
    assert.equal(saved.quiet, true);
    assert.equal(saved.requireApproval, true);
    const fired = await (await send({ action: 'fire', id: result.id })).json();
    assert.ok(fired.people[2].fired);
  },
);
