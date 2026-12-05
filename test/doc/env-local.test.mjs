import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseEnv, loadEnvLocal } from '../../bridge/env-local.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

test('.env.local parser: comments, export, quotes, inline comments', () => {
  assert.deepEqual(parseEnv('# c\n\nexport A=1\nB = "two words"\nC=\'x#y\'\nD=v # note\nbad line\n'),
    { A: '1', B: 'two words', C: 'x#y', D: 'v' });
});

test('.env.local fills only unset keys; the environment wins', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffs-env-'));
  try {
    const f = path.join(dir, '.env.local');
    fs.writeFileSync(f, 'FFS_COMFY_URL=http://192.0.2.5:8188\nFFS_GEN_MODEL_DIR=/home/user/models\n');
    const env = { FFS_GEN_MODEL_DIR: '/home/user/other' };
    assert.deepEqual(loadEnvLocal(f, env), { FFS_COMFY_URL: 'http://192.0.2.5:8188' });
    assert.equal(env.FFS_GEN_MODEL_DIR, '/home/user/other');
    assert.deepEqual(loadEnvLocal(path.join(dir, 'missing'), {}), {});
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('.env.example lists every key the code reads from .env.local, with placeholders only', () => {
  const ex = parseEnv(fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8'));
  for (const k of ['FFS_COMFY_URL', 'FFS_GEN_PYTHON', 'FFS_GEN_MODEL_DIR', 'FFS_WHISPER_MODEL', 'SOUND_ATLAS_TV_HOST', 'TIZEN_PROFILE'])
    assert.ok(k in ex, k);
  for (const k of Object.keys(ex)) assert.doesNotMatch(k, /KEY|TOKEN|SECRET|PASSWORD/, `${k}: secrets stay out of .env.example`);
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n');
  assert.ok(ignore.includes('.env.local') && ignore.includes('.env'));
});

test('sound-atlas-tv install.sh takes the TV host from .env.local, and refuses without one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffs-tv-'));
  try {
    const bin = path.join(dir, 'bin'), log = path.join(dir, 'curl.log');
    fs.mkdirSync(bin);
    // a stub curl records the URL and fails, so the script stops before any device step
    fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/sh\necho "$@" >> '${log}'\nexit 7\n`, { mode: 0o755 });
    const run = (envFile, extra = {}) => spawnSync('bash', [path.join(ROOT, 'tools/sound-atlas-tv/install.sh')], {
      encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir, FFS_ENV_FILE: envFile, ...extra } });
    const none = run(path.join(dir, 'missing'));
    assert.equal(none.status, 2, none.stderr); assert.match(none.stderr, /SOUND_ATLAS_TV_HOST/);
    const f = path.join(dir, '.env.local');
    fs.writeFileSync(f, 'SOUND_ATLAS_TV_HOST="198.51.100.20"   # living room\n');
    run(f);
    assert.match(fs.readFileSync(log, 'utf8'), /http:\/\/198\.51\.100\.20:8001\/api\/v2\//);
    run(f, { SOUND_ATLAS_TV_HOST: '203.0.113.30' });
    assert.match(fs.readFileSync(log, 'utf8'), /203\.0\.113\.30:8001/, 'the environment wins over the file');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
