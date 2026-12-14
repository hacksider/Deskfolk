import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// The owner chooses the endpoint. Never follow URLs from chat, project files or model output.
export function testAddress(value, port = process.env.PORT || 4376) {
  if (!value) return '';
  if (typeof value === 'string' && /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}(\/[a-zA-Z0-9_./-]*)?$/.test(value)) {
    const url = new URL(value);
    if (+url.port >= 1024 && +url.port !== +port && +url.port !== 4376) return url.href;
  }
  throw Error('Use a local app address like http://localhost:5180/ without credentials, queries or fragments.');
}

async function launch() {
  const { chromium } = await import('playwright-core');
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch({ channel, headless: true, timeout: 8000, chromiumSandbox: true });
    } catch { /* Try the next installed browser. */ }
  }
  throw Error('Browser unavailable');
}

export async function capture(address) {
  const url = testAddress(address);
  const origin = new URL(url).origin;
  const browser = await launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', async (route) => {
      // Intercept redirects as well as subresources, including scripts on the page.
      const request = route.request();
      const target = new URL(request.url());
      if (target.origin !== origin || target.username || target.password || request.method() !== 'GET')
        return route.abort();
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout: 5000 });
        if (response.status() >= 300 && response.status() < 400) return await route.abort();
        await route.fulfill({ response });
      } catch { await route.abort().catch(() => {}); }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const response = await page.goto(url);
    if (!response?.ok() || !/^text\/html\b/i.test(response.headers()['content-type']))
      throw Error('No web page');
    await page.locator('body').waitFor({ state: 'visible' });
    const images = [];
    for (const [width, height] of [[1366, 860], [390, 844]]) {
      await page.setViewportSize({ width, height });
      images.push(await page.screenshot({ animations: 'disabled', type: 'png' }));
      if (page.url() !== url) throw Error('Page changed');
    }
    return images;
  } finally { await browser.close(); }
}

const imageName = /^[0-9a-f-]{36}\.png$/;
export class Previews {
  constructor(office, file, render = capture) {
    this.office = office;
    this.root = dirname(file);
    this.render = render;
    this.queue = Promise.resolve();
    for (const job of office.state.jobs) {
      const preview = job.completion?.preview;
      if (preview?.status === 'pending') preview.status = 'interrupted';
    }
  }
  image(name) {
    if (!imageName.test(name) ||
        !this.office.state.jobs.some((j) => j.completion?.preview?.images?.includes(name)))
      throw Error('Unknown screenshot');
    const path = join(this.root, name);
    if (!lstatSync(path).isFile()) throw Error('Invalid screenshot');
    return readFileSync(path);
  }
  request(job) {
    const report = job.completion;
    if (!report || job.status !== 'accepted') throw Error('Open an accepted completion report.');
    const project = this.office.projects.items.find((p) => p.id === job.projectId);
    if (!project?.testUrl || report.preview?.status === 'pending') return;
    const url = testAddress(project.testUrl);
    const previous = report.preview;
    const preview = { status: 'pending', url, images: previous?.images || [],
      captured: previous?.captured, source: previous?.source, title: previous?.title };
    report.preview = preview;
    this.office.save();
    const current = () => this.office.projects.items.includes(project) && project.testUrl === url;
    this.queue = this.queue.then(async () => {
      const names = [];
      try {
        if (!current()) throw Error('Address changed');
        const images = await this.render(url);
        if (!current()) throw Error('Address changed');
        for (const data of images) {
          const name = randomUUID() + '.png';
          writeFileSync(join(this.root, name), data, { flag: 'wx', mode: 0o600 });
          names.push(name);
        }
        const old = preview.images;
        Object.assign(preview, { images: names, captured: Date.now(), source: url, status: 'ready',
          title: project.previewLabel });
        this.office.save();
        for (const name of old) if (imageName.test(name)) {
          try { unlinkSync(join(this.root, name)); } catch { /* Already removed. */ }
        }
      } catch (error) {
        preview.status = error.message === 'Browser unavailable' ? 'browser' : 'unavailable';
        this.office.save();
      }
    }).catch(() => console.warn('Deskfolk could not save the local preview.'));
  }
}
