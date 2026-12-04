import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const unknown = { sha: null, branch: null, dirty: null };

// Snapshot the source checkout at bridge startup. Never consult the library, caller cwd,
// or deployment environment for identity; an exported tree is not evidence of a Git build.
export function buildIdentity(checkout, web, token) {
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'core.fsmonitor=false', '-C', checkout, ...args], {
      encoding: 'utf8', timeout: 1500, maxBuffer: 1024 * 1024,
      env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0' },
    });
    return result.status === 0 ? result.stdout : null;
  };
  try {
    if (fs.realpathSync(web) !== path.join(checkout, 'web') ||
        git('rev-parse', '--show-toplevel')?.trim() !== checkout) return { ...unknown };
  } catch { return { ...unknown }; }
  const sha = git('rev-parse', '--verify', 'HEAD^{commit}')?.trim();
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(sha ?? '')) return { ...unknown };
  const branch = git('symbolic-ref', '--quiet', 'HEAD')?.trim().match(/^refs\/heads\/(.+)$/)?.[1];
  const status = git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none');
  return {
    sha,
    branch: branch && /^[\w.-]+(?:\/[\w.-]+)*$/.test(branch) && branch.length <= 160 &&
      !branch.includes(token) ? branch : null,
    dirty: status === null ? null : status.length > 0,
  };
}
