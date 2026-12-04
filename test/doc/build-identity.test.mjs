import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildIdentity } from '../../bridge/build-identity.mjs';

test('build identity uses the source checkout and reports clean, dirty and detached states', t => {
  const checkout = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ffs-build-fixture-')));
  t.after(() => fs.rmSync(checkout, { recursive: true, force: true }));
  const web = path.join(checkout, 'web');
  fs.mkdirSync(web);
  const token = 'synthetic-token';
  const git = (...args) => execFileSync('git', args, {
    cwd: checkout, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  }).trim();
  assert.deepEqual(buildIdentity(checkout, web, token), { sha: null, branch: null, dirty: null });
  git('init', '-b', 'fixture/build');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--allow-empty', '-m', 'fixture');
  const sha = git('rev-parse', 'HEAD');
  assert.deepEqual(buildIdentity(checkout, web, token), { sha, branch: 'fixture/build', dirty: false });
  assert.deepEqual(buildIdentity(checkout, web, 'fixture'), { sha, branch: null, dirty: false });
  fs.writeFileSync(path.join(web, 'fixture.txt'), 'synthetic');
  assert.deepEqual(buildIdentity(checkout, web, token), { sha, branch: 'fixture/build', dirty: true });
  git('add', 'web/fixture.txt');
  assert.deepEqual(buildIdentity(checkout, web, token), { sha, branch: 'fixture/build', dirty: true });
  git('checkout', '--detach');
  assert.deepEqual(buildIdentity(checkout, web, token), { sha, branch: null, dirty: true });
  assert.deepEqual(buildIdentity(checkout, checkout, token), { sha: null, branch: null, dirty: null });
});
