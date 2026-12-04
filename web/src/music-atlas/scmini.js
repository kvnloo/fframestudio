// SoundCloud plays in SoundCloud's own embeddable widget (its documented, key-free route; the widget shows
// SoundCloud's attribution). Same contract as ytmini.js: play / toggle / seek / stop, and `sc` mirrors the state.
export const sc = { url: null, paused: true, time: 0, dur: 0 };
let api = null, w = null, el = null, hooks = {}, want = null;

const loadApi = () => (api ??= new Promise((ok, no) => {
  if (window.SC?.Widget) return ok(window.SC);
  const s = Object.assign(document.createElement("script"), { src: "https://w.soundcloud.com/player/api.js", async: true });
  s.onload = () => ok(window.SC); s.onerror = () => { api = null; no(new Error("SoundCloud didn't load here (a blocker?)")); }; document.head.append(s);
}));
const src = (u) => `https://w.soundcloud.com/player/?url=${encodeURIComponent(u)}&auto_play=true&hide_related=true&show_comments=false&visual=false`;

export async function play(t, h = {}) {
  hooks = h; want = t.id; sc.url = t.scUrl;
  let SC; try { SC = await loadApi(); } catch (e) { return h.onError?.(e.message); }
  if (want !== t.id) return;
  if (!el) {
    el = document.createElement("iframe"); el.className = "scmini on"; el.title = "SoundCloud player"; el.allow = "autoplay"; el.src = src(t.scUrl);
    document.body.append(el); w = SC.Widget(el);
    const ev = SC.Widget.Events;
    w.bind(ev.PLAY, () => { sc.paused = false; hooks.onChange?.(); });
    w.bind(ev.PAUSE, () => { sc.paused = true; hooks.onChange?.(); });
    w.bind(ev.FINISH, () => { sc.paused = true; hooks.onEnded?.(); });
    w.bind(ev.ERROR, () => hooks.onError?.("SoundCloud couldn't play that; skipping"));
    w.bind(ev.PLAY_PROGRESS, (e) => { sc.time = e.currentPosition / 1000; hooks.onChange?.(); });
    w.bind(ev.READY, () => { w.play(); w.getDuration((ms) => { sc.dur = ms / 1000; hooks.onDur?.(sc.dur); hooks.onChange?.(); }); });
  } else {
    el.classList.add("on"); sc.time = 0;
    w.load(t.scUrl, { auto_play: true, hide_related: true, show_comments: false, visual: false, callback: () => w.getDuration((ms) => { sc.dur = ms / 1000; hooks.onDur?.(sc.dur); }) });
  }
}
export const toggle = () => w?.toggle();
export const seek = (k) => { if (w && sc.dur) w.seekTo(k * sc.dur * 1000); };
export function stop() { want = null; w?.pause(); sc.paused = true; sc.time = 0; el?.classList.remove("on"); }
