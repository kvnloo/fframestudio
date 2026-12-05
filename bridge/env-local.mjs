// Machine-specific settings (hosts, LAN/tailnet addresses, local paths) live in the checkout's gitignored
// `.env.local`, never in code. `.env.example` lists every key. Values already in the environment win, so a
// shell export or a CLI flag still overrides the file. Secrets stay in the environment (or `.env`), not here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

export function loadEnvLocal(file = process.env.FFS_ENV_FILE || path.join(fileURLToPath(new URL('../', import.meta.url)), '.env.local'), env = process.env) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return {}; }
  const vals = parseEnv(text), applied = {};
  for (const [k, v] of Object.entries(vals)) if (env[k] === undefined || env[k] === '') { env[k] = v; applied[k] = v; }
  return applied;
}

loadEnvLocal();
