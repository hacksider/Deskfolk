import http from 'node:http';
import { readFileSync, existsSync, renameSync, writeFileSync } from 'node:fs';
import { officeFile } from './storage.js';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { Office, newOffice } from './office.js';
import { ask, connected, model } from './codex.js';
import { headlines } from './news.js';
import { Previews } from './previews.js';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || 4376);
const address = '127.0.0.1:' + port;
const origin = 'http://' + address;
let file;
const { version } = JSON.parse(readFileSync('package.json'));
const files = {
  '/': 'public/index.html',
  '/app.js': 'public/app.js',
  '/learning.js': 'learning.js',
  '/interactions.js': 'public/interactions.js',
  '/productivity.js': 'public/productivity.js',
  '/floors.js': 'public/floors.js',
  '/positions.js': 'public/positions.js',
  '/art.js': 'public/art.js',
  '/style.css': 'public/style.css',
  '/logo.svg': 'public/logo.svg',
  '/font.woff2':
    'node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  '/icons.svg': 'node_modules/lucide-static/sprite.svg',
  '/marked.js': 'node_modules/marked/lib/marked.esm.js',
  '/purify.js': 'node_modules/dompurify/dist/purify.es.mjs',
};
const types = {
  js: 'text/javascript',
  mjs: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
};
let office,
  previews,
  state,
  revision = Date.now(),
  online = false;
function save() {
  writeFileSync(file + '.tmp', JSON.stringify(state), { flush: true, mode: 0o600 });
  renameSync(file + '.tmp', file);
  revision++;
}
function dispatch(d) {
  switch (d.action) {
    case 'coffee':
      return office.lounge.start(d.from, d.to, d.topic);
    case 'banter':
      if (office.lounge.automatic()) save();
      return;
    case 'stroll':
      if (office.lounge.stroll(d.team,d.number)) save();
      return;
    case 'quiet':
      state.quiet = d.quiet === true;
      save();
      return;
    case 'hiring':
      state.requireApproval = d.enabled !== true;
      office.schedule();
      return;
    case 'configureProject':
      return office.projects.configure(d);
    case 'activeProject':
      return office.projects.setActive(d.id);
    case 'assignProjects':
      return office.assignProjects(d.entries);
    case 'projectNotes':
      return office.projects.saveNotes(d.id, d.notes);
    case 'push':
      return office.projects.push(d.id);
    case 'publishApproved':
      return office.projects.publishApproved(d.id);
    case 'reverse':
      return office.projects.reverse(d.id);
    case 'disconnectProject':
      return office.projects.disconnect(d.id);
    case 'hire':
      return office.hire(d).id;
    case 'fire':
      return office.fire(d.id);
    case 'rename':
      return office.rename(d.id, d.name);
    case 'arrange':
      return office.arrange(d.team, d.plan, d.agent);
    case 'shuffleDecor':
      return office.decorate(d.team);
    case 'start':
      return office.start(d.agent, d.type, d.brief, d.subject, 'You', null, {
        depends: d.depends,
        solo: d.solo,
        advice: d.advice,
        projectId: d.projectId,
        noProject: d.noProject === true,
        projectGoal: d.projectGoal === true,
      }).id;
    case 'resolve':
      return office.board.resolve(d.id, d.index, d.answer, null, { keepLocal: d.keepLocal === true });
    case 'readCompletion':
      return office.board.readCompletion(d.id);
    case 'refreshPreview':
      return previews.request(office.board.task(d.id));
    case 'retryReview': {
      const job = office.board.task(d.id);
      if (!job.reviewError || !['delivered', 'blocked', 'accepted'].includes(job.status))
        throw Error('No interrupted review.');
      delete job.reviewError;
      return office.schedule();
    }
    case 'cancel':
      return office.board.cancel(d.id);
    case 'learning':
      return office.setLearning(d.id, d.enabled);
    case 'memory':
      return office.setMemory(d.id, d.enabled);
    case 'accept':
    case 'revise':
      return office.decide(d.id, d.action === 'accept', d.feedback, d.learn);
    case 'retry': {
      const job = state.jobs.find((j) => j.id === d.id);
      if (job?.status !== 'failed') throw Error('Nothing to retry.');
      if (job.type === 'task') return office.board.retry(job);
      const result = office.start(
        job.agent,
        job.type,
        job.brief,
        job.subject,
        job.source,
        job.manager,
        {
          projectId: job.projectId,
          advice: job.advice,
          projectGoal: job.projectGoal,
        },
      );
      job.status = 'retried';
      save();
      return result.id;
    }
    default:
      throw Error('Unknown action.');
  }
}
async function refresh() {
  const value = await connected();
  if (online !== value) {
    online = value;
    revision++;
  }
}
const server = http.createServer(async (req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.host !== address || (req.headers.origin && req.headers.origin !== origin)) {
    res.writeHead(403).end();
    return;
  }
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && path.startsWith('/previews/')) {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.writeHead(403).end();
    try {
      const data = previews.image(path.slice('/previews/'.length));
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(data);
    } catch { res.writeHead(404).end(); }
    return;
  }
  if (req.method === 'GET' && Object.hasOwn(files, path)) {
    try {
      const data = readFileSync(files[path]);
      res.writeHead(200, { 'Content-Type': types[files[path].split('.').at(-1)] }).end(data);
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  const send = (id) =>
    res.end(
      JSON.stringify({
        revision,
        online,
        version,
        model,
        topics: office.lounge.topics,
        ...state,
        id,
      }),
    );
  if (req.method === 'GET' && path === '/state') {
    if (req.headers['if-none-match'] === String(revision)) return res.writeHead(304).end();
    return send();
  }
  if (
    req.method !== 'POST' ||
    path !== '/action' ||
    req.headers.origin !== origin ||
    req.headers['content-type'] !== 'application/json'
  ) {
    res.writeHead(403).end();
    return;
  }
  try {
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 180000) throw Error('Request too large.');
    }
    const data = JSON.parse(body);
    if (data.action === 'projectDiff')
      return res.end(JSON.stringify({ diff: office.projects.diff(data.id) }));
    send(dispatch(data));
  } catch (e) {
    res.writeHead(400).end(JSON.stringify({ error: e.message }));
  }
});
function open() {
  if (process.argv.includes('--open'))
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', origin], { windowsHide: true });
}
server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE' && process.argv.includes('--open')) {
    const existing = await fetch(origin + '/state')
      .then((r) => r.json())
      .catch(() => null);
    if (existing?.model === model && existing.people) return open();
  }
  throw err;
});
server.listen(port, '127.0.0.1', () => {
  file = officeFile();
  state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : newOffice();
  office = new Office(state, save, ask, { managed: true });
  previews = new Previews(office, file);
  office.onCompletion = (job) => previews.request(job);
  office.lounge.automatic();
  save();
  refresh();
  async function updateNews() {
    const news = await headlines();
    if (news.length) office.lounge.news = news;
    revision++;
  }
  updateNews();
  setInterval(updateNews, 30 * 60000).unref();
  setInterval(refresh, 60000).unref();
  setInterval(() => office.projects.retryPublishing(), 15000).unref();
  console.log('Deskfolk ' + version + '  ' + origin + '  |  Keep this window open while working.');
  console.log('Local office data: ' + file);
  open();
});
