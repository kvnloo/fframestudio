// End-to-end, Pixel 7 viewport: search "lofi" in each free source (YouTube anonymous, SoundCloud, Audius, Internet
// Archive), play one result from each, check the Media Session follows the embedded players, and that a YouTube
// song paused by the browser while the page was hidden resumes when the page returns.
// Usage: node test/music-atlas/sources-e2e.mjs <base-url> [shots-dir]
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";
const [base = "http://127.0.0.1:8874/", shots = ""] = process.argv.slice(2);
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage(), errs = [];
page.on("pageerror", (e) => errs.push(e.message));
const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("  ✓ " + m); };
const wait = (fn, arg, ms = 30000) => page.waitForFunction(fn, arg, { timeout: ms });

await page.goto(base); await wait(() => window.__sa?.all?.length > 0);
await page.fill("#q", "lofi"); await page.press("#q", "Enter"); await page.waitForTimeout(800);
const have = (p) => page.evaluate((p) => window.__sa.all.filter((t) => t.provider === p).length, p);
for (const [src, prov] of [["audius", "audius"], ["archive", "archive"], ["sc", "sc"], ["yt", "yt"]]) {
  await page.evaluate(() => document.querySelector("#body").scrollTo(0, 1e6));
  await page.locator(`[data-src="${src}"]`).scrollIntoViewIfNeeded(); await page.click(`[data-src="${src}"]`);
  await wait((p) => window.__sa.all.some((t) => t.provider === p), prov, 45000);
  ok(await have(prov) > 0, `${src}: ${await have(prov)} results for "lofi"`);
}
await shot("1-sources");
const play = (prov) => page.evaluate((p) => window.__sa.select(window.__sa.all.find((t) => t.provider === p).id, { play: true, fly: true }), prov);

await play("audius"); await wait(() => window.__sa.audio.currentTime > 1 && !window.__sa.audio.paused, null, 30000);
ok(true, "Audius plays as <audio>"); 
await play("archive"); await wait(() => window.__sa.audio.currentTime > 1 && !window.__sa.audio.paused, null, 30000);
ok(true, "Internet Archive plays as <audio>");
await play("sc");
await wait(() => { const s = document.querySelector(".scmini.on"); return s && window.__sa.state.sel.startsWith("sc-"); });
await wait(() => window.__sa.sc?.sc.time > 1, null, 45000);
const sc = await page.evaluate(() => ({ ...window.__sa.sc.sc }));
ok(sc.time > 1 || sc.dur > 0, `SoundCloud widget plays: ${sc.time.toFixed(1)} s of ${Math.round(sc.dur)} s`);
await shot("2-soundcloud");
await play("yt");
await wait(() => { const y = window.__sa.yt?.yt; return y && !y.paused && y.time > 1; }, null, 45000).catch(() => { throw new Error("YouTube result didn't play (YouTube may have flagged this automated session)"); });
ok(true, "YouTube search result plays in the tile"); await shot("3-youtube");
ok(await page.evaluate(() => navigator.mediaSession.playbackState) === "playing", "Media Session says playing while the tile plays");
// Background: the browser pauses the iframe when the page is hidden; coming back must resume it.
await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); window.__sa.yt.toggle(); });
await wait(() => window.__sa.yt.yt.paused);
await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
await wait(() => !window.__sa.yt.yt.paused, null, 15000);
ok(true, "YouTube resumed on return after being paused in the background");
ok(!errs.length, "no page errors" + (errs.length ? ": " + errs[0] : ""));
await browser.close(); console.log("sources e2e ok");
