import path from 'node:path';

export async function verifyBuildIdentity({ browser, base, token, out, expected, pid, version }) {
  const failures = [];
  const check = (condition, message) => { if (!condition) failures.push(message); };
  const observations = {};
  const anonymous = await fetch(base + '/status');
  observations.anonymous = anonymous.status;
  check(anonymous.status === 401 && JSON.stringify(await anonymous.json()) === '{"error":"bad token"}',
    'anonymous /status did not return only the existing auth error');
  const health = await fetch(base + '/health').then(r => r.json());
  check(JSON.stringify(health) === JSON.stringify({ ok: true, name: 'fframestudio-bridge', version }),
    'anonymous /health changed or included diagnostics');
  const authenticated = await fetch(base + '/status', { headers: { Authorization: 'Bearer ' + token } });
  const status = await authenticated.json();
  observations.authenticated = authenticated.status;
  check(authenticated.status === 200 && authenticated.headers.get('cache-control') === 'no-store',
    'authenticated /status did not return 200 no-store');
  check(JSON.stringify(status) === JSON.stringify({ version, build: expected, pid, library: 'Local library' }),
    'authenticated /status did not return precisely the expected identity and safe fields');
  const invalid = await fetch(base + '/status', { headers: { Authorization: 'Bearer invalid-fixture-token' } });
  check(invalid.status === 401, 'invalid credentials were accepted');
  const foreign = await fetch(base + '/status', { headers: { Authorization: 'Bearer ' + token, Origin: 'https://example.test' } });
  check(foreign.status === 403, 'foreign origin was accepted');

  for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } })) {
    const context = await browser.newContext({ viewport, isMobile: name === 'phone', hasTouch: name === 'phone' });
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.locator('.gate').waitFor();
      check(!await page.locator('#build-identity').count(), name + ' anonymous gate rendered build information');
      await page.screenshot({ path: path.join(out, 'identity-' + name + '-gate.png') });
      await page.goto(base + '/open?token=' + token);
      await page.locator('.card[data-project="demo"]').click();
      await page.locator('#preview-video').waitFor();
      await page.locator('[data-action="settings"]').click();
      await page.locator('#settings[open]').waitFor();
      const text = `SHA: ${expected.sha} · Branch: ${expected.branch || 'unknown'} · Worktree: ${expected.dirty ? 'dirty' : 'clean'} at bridge start`;
      await page.waitForFunction(value => document.querySelector('#build-identity')?.textContent === value, text,
        { timeout: 3500 }).catch(() => failures.push(name + ' Workspace did not display the expected build identity'));
      observations[name] = await page.locator('#build-identity').allTextContents();
      const fits = await page.locator('#settings').evaluate(el =>
        el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth);
      check(fits, name + ' Workspace overflows horizontally');
      await page.screenshot({ path: path.join(out, 'identity-' + name + '-workspace.png') });
      if (name === 'desktop') {
        await page.locator('[data-action="close-settings"]').click();
        await page.route('**/status', route => route.abort());
        await page.reload();
        await page.locator('[data-action="settings"]').click();
        const fallback = await page.locator('#build-identity').allTextContents();
        check(fallback[0] === 'SHA: unknown · Branch: unknown · Worktree: unknown', 'missing status did not show explicit unknowns');
      }
    } finally { await context.close(); }
  }
  if (failures.length) throw new Error(failures.join('; ') + ' | ' + JSON.stringify(observations));
  return { ...observations, invalid: invalid.status, foreign: foreign.status, fallback: 'unknown', fields: Object.keys(status) };
}
