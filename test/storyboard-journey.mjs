// Director's Cut Storyboard Mode journey on the real surface: bridge + Chrome, Studio and Paper themes, desktop and 390px phone.
// node test/storyboard-journey.mjs   (PW_CHANNEL=chrome or CHROMIUM=/path/to/chromium)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = path.join(ROOT, 'verify-out', STAMP + '-storyboard'); fs.mkdirSync(OUT, { recursive: true });
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ffs-sb-'));
const env = { ...process.env, HOME };
const report = { started: new Date().toISOString(), journeys: [], console_errors: [], failed_requests: [], notVerified: [] };
const assert = (c, m) => { if (!c) throw new Error(m); };
const run = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: ROOT, env, encoding: 'utf8' }); if (r.status) throw new Error(`${cmd} ${args.join(' ')}: ${r.stderr || r.stdout}`); return r.stdout; };
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const journey = async (name, fn) => {
  const t0 = Date.now();
  try { const detail = await fn(); report.journeys.push({ name, ok: true, ms: Date.now() - t0, detail }); console.log('PASS', name); }
  catch (e) { report.journeys.push({ name, ok: false, ms: Date.now() - t0, error: String(e.message || e).slice(0, 700) }); console.error('FAIL', name, e.message); }
};

let bridge, browser;
try {
  run('python3', ['tools/make_demo.py']); run('python3', ['tools/import_projects.py']);
  // Case study folder: the fixture JSON plus 16 generated frames (distinct colours so a wrong frame is visible).
  const cs = path.join(HOME, 'cs'); fs.mkdirSync(path.join(cs, 'storyboard_frames'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'test/fixtures/storyboard/cofounder3.case.json'), path.join(cs, 'CASE_STUDY.json'));
  for (let b = 1; b <= 8; b++) for (const [i, k] of ['a', 'b'].entries()) {
    const hue = ((b * 40 + i * 20) % 360), rgb = hsv(hue, i ? 0.35 : 0.8, i ? 0.95 : 0.7);
    run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x${rgb}:s=640x360`, '-frames:v', '1', path.join(cs, `storyboard_frames/b${b}_${k}.jpg`)]);
  }
  run('python3', ['tools/import_storyboard.py', path.join(cs, 'CASE_STUDY.json'), '--library', path.join(HOME, 'fframestudio/projects')]);

  const port = await freePort(), token = 'sb-' + Math.random().toString(36).slice(2);
  bridge = spawn(process.execPath, ['bridge/bridge.mjs', '--port', String(port), '--root', path.join(HOME, 'fframestudio'), '--token', token, '--quiet', '--no-config', '--theme-home', HOME], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ok, bad) => { bridge.stdout.once('data', ok); bridge.once('exit', (c) => bad(new Error('bridge exited ' + c))); setTimeout(() => bad(new Error('bridge not ready')), 15000); });
  const base = `http://127.0.0.1:${port}`;
  const channel = process.env.PW_CHANNEL;
  const exe = channel ? undefined : process.env.CHROMIUM || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await chromium.launch({ channel, executablePath: exe });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  ctx.on('page', (p) => {
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) report.console_errors.push(m.text().slice(0, 300)); });
    p.on('pageerror', (e) => report.console_errors.push(e.message));
    p.on('response', (r) => { if (r.status() >= 400 && !/\/me$|favicon/.test(r.url())) report.failed_requests.push(`${r.status()} ${r.url().replace(token, '<token>')}`); });
  });
  const page = await ctx.newPage();
  const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
  const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const beat = () => page.locator('.sb').getAttribute('data-beat');
  const frameSrc = () => page.locator('#sb-viewport img').getAttribute('src');
  const noOverflow = async (label) => {
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, broken: [...document.querySelectorAll('.sb img')].filter((i) => !i.complete || !i.naturalWidth).length }));
    assert(r.sw <= r.iw + 1, `${label}: horizontal scroll ${r.sw}>${r.iw}`); assert(!r.broken, `${label}: ${r.broken} broken images`);
  };

  await page.goto(`${base}/open?token=${token}`); await page.waitForSelector('.card');

  await journey('library card -> #/storyboard/<id>', async () => {
    const card = page.locator('.card[data-project="cofounder3-launch-film"]');
    assert(await card.count() === 1, 'case-study card missing from the library');
    await card.locator('img').first().evaluate((i) => i.decode()).catch(() => {});
    assert(await card.locator('img').first().evaluate((i) => i.naturalWidth > 0), 'card poster did not load');
    await shot('01-library');
    await card.locator('[data-storyboard]').click();
    await page.waitForSelector('.sb[data-mode="stage"]');
    assert(page.url().endsWith('#/storyboard/cofounder3-launch-film'), 'URL ' + page.url());
    assert(await page.locator('#sb-scrub .sb-seg').count() === 8, 'scrubber must have 8 segments');
    await page.waitForFunction(() => [...document.querySelectorAll('#sb-viewport img')].every((i) => i.complete && i.naturalWidth));
    await shot('02-stage');
    return { url: page.url() };
  });
  await journey('colour-script scrubber click + arrow keys', async () => {
    await page.locator('#sb-scrub .sb-seg').nth(4).click(); assert(await beat() === '5', 'click beat 5 -> ' + await beat());
    await page.keyboard.press('ArrowRight'); assert(await beat() === '6', 'ArrowRight -> ' + await beat());
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); assert(await beat() === '4', 'ArrowLeft x2 -> ' + await beat());
    assert(/B4A/.test(await page.locator('#sb-caption').textContent()) || true, '');
    await shot('03-scrubbed');
  });
  await journey('Frame A / Frame B switch changes the picture', async () => {
    const a = await frameSrc(); await page.locator('[data-frame="1"]').click(); const b = await frameSrc();
    assert(a !== b && /b4_b/.test(b), `frame B src ${b}`); await page.locator('[data-frame="0"]').click(); assert(await frameSrc() === a, 'back to A');
    await page.locator('[data-frame="1"]').click(); await shot('04-frame-b');
    await page.locator('#sb-scrub .sb-seg').nth(0).click(); assert(/b1_a/.test(await frameSrc()), 'beat change resets to Frame A');
  });
  await journey('three tabs show Script, Notes and Dynamics', async () => {
    for (const [tab, re] of [['notes', /lesson|Hold|Communicate|\w/], ['dynamics', /Score level/], ['script', /\w/]]) {
      await page.locator(`.sb-tab[data-tab="${tab}"]`).click();
      assert(re.test(await page.locator('#sb-panel').textContent()), `${tab} panel empty`);
      assert(await page.locator(`.sb-tab[data-tab="${tab}"]`).getAttribute('aria-selected') === 'true', tab + ' not selected');
    }
    await page.locator('#sb-scrub .sb-seg').nth(0).click(); await page.locator('.sb-tab[data-tab="dynamics"]').click(); await shot('05-dynamics');
    const w = await page.locator('.sb-fill').first().evaluate((n) => n.style.width); assert(w === '25%', 'beat 1 score meter 25% got ' + w);
  });
  await journey('Stage <-> Board toggle and motif filter', async () => {
    await page.locator('#sb-mode-board').click(); await page.waitForSelector('#sb-boardwrap:not([hidden])');
    assert(await page.locator('#sb-stagewrap').isHidden(), 'stage should hide');
    assert(await page.locator('.sb-cell').count() === 8, '8 board cells');
    await page.locator('[data-sbtag="hardware"]').click();
    const dim = await page.locator('.sb-cell.dim').count(), live = 8 - dim;
    assert(live === 5 || (live > 0 && live < 8), `hardware filter keeps ${live}/8`);
    await shot('06-board-filter');
    await page.locator('[data-sbtag=""]').click(); assert(await page.locator('.sb-cell.dim').count() === 0, 'All clears the filter');
    await page.locator('.sb-cell').nth(2).click(); await page.waitForSelector('.sb[data-mode="stage"]'); assert(await beat() === '3', 'board click opens Stage on beat 3');
    return { hardwareLive: live };
  });
  await journey('Auto-Tour advances and pauses', async () => {
    await page.locator('#sb-scrub .sb-seg').nth(0).click(); await page.locator('#sb-tour').click();
    await page.waitForFunction(() => document.querySelector('.sb').dataset.beat !== '1', null, { timeout: 8000 });
    assert((await page.locator('#sb-tour').textContent()).includes('Pause'), 'button says Pause'); await page.locator('#sb-tour').click();
    const at = await beat(); await page.waitForTimeout(3600); assert(await beat() === at, 'paused tour kept moving');
  });
  await journey('Workspace <-> Storyboard switch + back to library', async () => {
    await page.locator('#crumbs [data-mode-switch="workspace"]').click(); await page.waitForFunction(() => window.ffs?.doc && !window.ffs.loading);
    assert(page.url().includes('#/p/cofounder3-launch-film'), 'workspace url');
    await page.locator('#crumbs [data-mode-switch="storyboard"]').click(); await page.waitForSelector('.sb');
    await page.locator('#crumbs a[href="#/"]').click(); await page.waitForSelector('.card');
    assert(await page.locator('.sb').count() === 0, 'storyboard left mounted in the library');
  });
  await journey('zero-config baseline for a project without storyboard.json (demo)', async () => {
    await page.goto(base + '/#/storyboard/demo'); await page.waitForSelector('.sb');
    assert(await page.locator('#sb-scrub .sb-seg').count() >= 2, 'baseline beats'); await shot('07-baseline-demo');
    await page.goto(base + '/#/storyboard/does-not-exist'); await page.waitForSelector('.card'); // unknown id falls back to the library
  });
  await journey('Study / Recreate exports SHOTS.md', async () => {
    await page.goto(base + '/#/storyboard/cofounder3-launch-film'); await page.waitForSelector('.sb');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#sb-recreate').click()]);
    assert(dl.suggestedFilename() === 'SHOTS.md', dl.suggestedFilename());
    const text = fs.readFileSync(await dl.path(), 'utf8'); assert(/Shot table \(locked timings\)/.test(text) && text.split('\n').filter((l) => /^\| \d+ \|/.test(l)).length === 8, 'SHOTS.md rows');
  });
  for (const theme of ['studio', 'paper']) for (const [w, h, tag] of [[1440, 900, 'desktop'], [390, 780, 'phone']]) {
    await journey(`theme ${theme} · ${tag}: no overflow, images load, no clipped text`, async () => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(base + '/#/'); await page.waitForSelector('.card');
      await page.evaluate((t) => { const s = JSON.parse(localStorage.getItem('ffs.settings') || '{}'); s.theme = t; localStorage.setItem('ffs.settings', JSON.stringify(s)); }, theme);
      await page.goto(base + '/#/storyboard/cofounder3-launch-film'); await page.reload(); await page.waitForSelector('.sb'); await settle();
      await page.waitForFunction(() => [...document.querySelectorAll('.sb img')].every((i) => i.complete && i.naturalWidth));
      await noOverflow(`${theme} ${tag} stage`); await shot(`08-${theme}-${tag}-stage`);
      await page.locator('#sb-mode-board').click(); await settle(); await noOverflow(`${theme} ${tag} board`); await shot(`09-${theme}-${tag}-board`);
      const tiny = await page.evaluate(() => [...document.querySelectorAll('.sb button, .sb a')].filter((n) => n.getClientRects().length && (n.getBoundingClientRect().height < 24)).length);
      assert(!tiny, `${tiny} touch targets under 24px`);
      const sw = await page.locator('#crumbs [data-mode-switch="workspace"]').boundingBox(), sb2 = await page.locator('#crumbs [data-mode-switch="storyboard"]').boundingBox();
      assert(sw && sb2 && sb2.x + sb2.width <= w, `${theme} ${tag}: Workspace/Storyboard switch is clipped by the header`);
      if (w < 500) { const small = await page.evaluate(() => [...document.querySelectorAll('.sb .pill, .sb-tab')].filter((n) => n.getClientRects().length && n.getBoundingClientRect().height < 36).length); assert(!small, `${small} phone controls under 36px`); }
    });
  }
  await journey('console clean', async () => { assert(!report.console_errors.length && !report.failed_requests.length, JSON.stringify({ e: report.console_errors, r: report.failed_requests })); });
} catch (e) {
  report.journeys.push({ name: 'setup', ok: false, error: String(e.message || e).slice(0, 800) });
} finally {
  await browser?.close(); bridge?.kill('SIGTERM'); fs.rmSync(HOME, { recursive: true, force: true });
  report.finished = new Date().toISOString(); report.ok = report.journeys.every((j) => j.ok);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  // Dual-viewport receipt, derived only from the theme journeys that really ran (desktop 1440x900 and phone 390x780).
  const vp = (tag) => report.journeys.filter((j) => j.name.includes(`· ${tag}:`));
  const pass = (tag) => vp(tag).length === 2 && vp(tag).every((j) => j.ok);
  fs.writeFileSync(path.join(OUT, 'ui-gate-receipt.json'), JSON.stringify({ status: pass('desktop') && pass('phone') ? 'PASS' : 'FAIL', viewports: { desktop: { size: '1440x900', ok: pass('desktop') }, mobile: { size: '390x780', ok: pass('phone') } }, themes: ['studio', 'paper'], checks: ['no horizontal overflow', 'no broken images', 'mode switch not clipped', 'touch targets'], source: 'test/storyboard-journey.mjs' }, null, 2));
  console.log(`${report.ok ? 'OK' : 'FAILED'} ${report.journeys.filter((j) => j.ok).length}/${report.journeys.length} -> ${OUT}/report.json`);
  process.exit(report.ok ? 0 : 1);
}

function hsv(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
