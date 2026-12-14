import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { privatePath } from './privacy.mjs';

const read = (file) => readFileSync(file, 'utf8');
const script = read('windows/Deskfolk.ps1');

test('setup includes the server dependencies and web assets without packaging local data', () => {
  function paths(group, prefix = '') {
    const list = script.split('$' + group + ' = @(')[1].split(')')[0];
    return [...list.matchAll(/'([^']+)'/g)].map(([, path]) => prefix + path.replaceAll('\\', '/'));
  }
  const files = new Set([...paths('files'), ...paths('assets', 'node_modules/')]);
  for (const file of files) {
    assert.ok(!privatePath(file) && !file.includes('..') && !file.startsWith('.'), file);
    assert.ok(statSync(file).isFile(), file);
    if (!file.endsWith('.js') || file.startsWith('node_modules/')) continue;
    for (const [, name] of read(file).matchAll(/from ['"]\.\/([^'"]+)['"]/g)) {
      assert.ok(files.has((file.startsWith('public/') ? 'public/' : '') + name), name);
    }
  }
  for (const [, file] of read('server.js').matchAll(/'(public\/[^']+|node_modules\/[^']+)'/g))
    assert.ok(files.has(file), file);
  for (const file of ['server.js', 'package.json', 'Start Deskfolk.bat', 'windows/Deskfolk.ps1'])
    assert.ok(files.has(file), file);
});

test('Windows launchers and setup documentation match the application release', () => {
  const { version } = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.ok(read('README.md').includes('Deskfolk-Setup-' + version + '.exe'));
  for (const action of ['Start', 'Install', 'Build']) {
    const launcher = action === 'Build' ? 'Build Installer.bat' : action + ' Deskfolk.bat';
    assert.ok(read(launcher).includes('windows\\Deskfolk.ps1" ' + action));
  }
});
