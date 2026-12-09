// Director's Cut Storyboard Mode view. Mount into any element; returns { destroy, select, state }.
// Theme comes from the app's CSS variables (--bg, --ink, --acc, --line), so Studio, Paper and the retained themes all apply.
import { beatColours, dynamicsOf, hhmmss, notesOf, range, tagList } from './storyboard-schema.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TABS = [['script', 'Script & Audio'], ['notes', 'Director’s Notes'], ['dynamics', 'Pacing & Dynamics']];
const TOUR_MS = 3200;

export function mountStoryboard(root, { sb, frameURL, onRecreate }) {
  const state = { beat: 0, frame: 0, mode: 'stage', tab: 'script', tag: '', tour: false };
  let timer = null;
  const tags = tagList(sb), beatAt = () => sb.beats[state.beat];
  const media = (f) => (f?.file ? frameURL(f.file) : '');
  const img = (f, alt) => (media(f) ? `<img src="${esc(media(f))}" alt="${esc(alt)}" decoding="async">` : '<div class="sb-noframe">no frame</div>');

  root.innerHTML = `<section class="sb" aria-label="Director's Cut storyboard">
    <div class="sb-head"><div><div class="cap">DIRECTOR’S CUT · ${esc(sb.author || 'STORYBOARD')}</div><h1>${esc(sb.title)}</h1>
      ${sb.directorThesis ? `<p class="sb-thesis">${esc(sb.directorThesis)}</p>` : ''}</div>
      <div class="sb-actions">
        <div class="sb-seg-toggle" role="group" aria-label="Storyboard layout"><button class="pill" id="sb-mode-stage" aria-pressed="true">Stage</button><button class="pill" id="sb-mode-board" aria-pressed="false">Board</button></div>
        <button class="pill" id="sb-tour" aria-pressed="false">▶ Auto-Tour</button>
        <button class="pill on" id="sb-recreate">Study / Recreate in Studio</button>
      </div></div>
    <div class="sb-script" id="sb-scrub" role="tablist" aria-label="Colour script and beat timeline">${sb.beats.map((b, i) => `<button class="sb-seg" role="tab" data-beat="${i}" style="flex:${(b.endSec - b.startSec).toFixed(3)};background:${beatColours(sb, b).gradient}" title="${esc(b.title)} · ${esc(range(b))}" aria-label="Beat ${b.id}: ${esc(b.title)}"><span>${b.id}</span></button>`).join('')}</div>
    <p class="sb-hint cap">Colour script · click a beat · ← / → keys</p>
    <div class="sb-stagewrap" id="sb-stagewrap">
      <figure class="sb-stage"><div class="sb-viewport" id="sb-viewport"></div>
        <figcaption><div class="sb-switch" id="sb-switch" role="group" aria-label="Frame"></div><p id="sb-caption"></p></figcaption></figure>
      <aside class="sb-inspector"><div class="sb-tabs" role="tablist">${TABS.map(([k, l]) => `<button class="sb-tab" role="tab" data-tab="${k}">${l}</button>`).join('')}</div><div class="sb-panel" id="sb-panel" role="tabpanel"></div></aside>
    </div>
    <div class="sb-boardwrap" id="sb-boardwrap" hidden>
      <div class="sb-chips" role="group" aria-label="Filter by tag"><button class="pill on" data-sbtag="">All</button>${tags.map((t) => `<button class="pill" data-sbtag="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="sb-board" id="sb-board">${sb.beats.map((b, i) => `<button class="sb-cell" data-beat="${i}" data-tags="${esc((b.tags || []).join(' '))}"><span class="sb-cellimg">${img(b.frames[0], b.title)}</span><span class="sb-cellmeta"><b>${b.id}. ${esc(b.title)}</b><i>${esc(range(b))}${b.lens ? ' · ' + esc(b.lens) : ''}</i></span><span class="sb-cellbar" style="background:${beatColours(sb, b).gradient}"></span></button>`).join('')}</div>
    </div></section>`;

  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];

  function renderStage() {
    const b = beatAt(), f = b.frames[state.frame] || b.frames[0], c = beatColours(sb, b);
    q('#sb-viewport').innerHTML = `${img(f, `${b.title} · ${f.label || 'Frame'}`)}<span class="sb-badge sb-tc">${hhmmss(f.tcSec ?? b.startSec)}</span><span class="sb-badge sb-beatn">BEAT ${b.id} / ${sb.beats.length}</span>${b.lens ? `<span class="sb-badge sb-lens">${esc(b.lens)}</span>` : ''}`;
    q('#sb-viewport').style.setProperty('--sb-glow', c.from);
    q('#sb-switch').innerHTML = b.frames.map((fr, i) => `<button class="pill ${i === state.frame ? 'on' : ''}" data-frame="${i}" aria-pressed="${i === state.frame}">Frame ${'AB'[i]}${fr.label ? ' · ' + esc(fr.label) : ''}</button>`).join('');
    q('#sb-caption').innerHTML = `<b>${b.id}. ${esc(b.title)}</b> <span class="cap">${esc(range(b))}${c.mood ? ' · ' + esc(c.mood) : ''}</span><br>${esc(f.caption || '')}`;
    qa('#sb-switch [data-frame]').forEach((n) => (n.onclick = () => { state.frame = +n.dataset.frame; renderStage(); }));
    renderPanel();
  }
  function renderPanel() {
    const b = beatAt();
    qa('.sb-tab').forEach((t) => { const on = t.dataset.tab === state.tab; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); });
    const p = q('#sb-panel');
    if (state.tab === 'script') p.innerHTML = (b.dialogue || []).length ? (b.dialogue).map((d) => `<div class="sb-line"><span class="sb-who ${esc(d.kind || '')}">${esc(d.who)}</span><span>${esc(d.text)}</span></div>`).join('') : '<p class="sb-empty">No script or audio notes for this beat yet. Add <code>dialogue</code> entries to storyboard.json.</p>';
    else if (state.tab === 'notes') p.innerHTML = notesOf(b).length ? notesOf(b).map((n) => `<div class="sb-note"><div class="cap">${esc(n.k)}</div><p>${esc(n.v)}</p></div>`).join('') : '<p class="sb-empty">No director’s notes for this beat yet.</p>';
    else p.innerHTML = dynamicsOf(b).length ? dynamicsOf(b).map((d) => `<div class="sb-meter"><span>${d.label}</span><div class="sb-track"><div class="sb-fill sb-${d.key}" style="width:${d.value}%"></div></div><span class="sb-val">${esc(d.text || d.value + '%')}</span></div>`).join('') : '<p class="sb-empty">No dynamics measured for this beat.</p>';
  }
  function renderChrome() {
    qa('#sb-scrub .sb-seg').forEach((s, i) => { s.classList.toggle('on', i === state.beat); s.setAttribute('aria-selected', i === state.beat); });
    qa('#sb-board .sb-cell').forEach((s, i) => { s.classList.toggle('on', i === state.beat); s.classList.toggle('dim', !!state.tag && !(sb.beats[i].tags || []).includes(state.tag)); });
    qa('[data-sbtag]').forEach((c) => c.classList.toggle('on', c.dataset.sbtag === state.tag));
    q('#sb-mode-stage').setAttribute('aria-pressed', state.mode === 'stage'); q('#sb-mode-board').setAttribute('aria-pressed', state.mode === 'board');
    q('#sb-mode-stage').classList.toggle('on', state.mode === 'stage'); q('#sb-mode-board').classList.toggle('on', state.mode === 'board');
    q('#sb-stagewrap').hidden = state.mode !== 'stage'; q('#sb-boardwrap').hidden = state.mode !== 'board';
    q('#sb-tour').textContent = state.tour ? '⏸ Pause tour' : '▶ Auto-Tour'; q('#sb-tour').setAttribute('aria-pressed', state.tour);
    root.firstElementChild.dataset.mode = state.mode; root.firstElementChild.dataset.beat = String(beatAt().id);
  }
  function select(i, { fromTour = false } = {}) {
    state.beat = (i + sb.beats.length) % sb.beats.length; state.frame = 0;
    if (!fromTour) stopTour();
    renderStage(); renderChrome();
  }
  function stopTour() { clearInterval(timer); timer = null; state.tour = false; }
  function toggleTour() {
    if (state.tour) { stopTour(); renderChrome(); return; }
    state.tour = true; state.mode = 'stage';
    timer = setInterval(() => select(state.beat + 1, { fromTour: true }), TOUR_MS);
    renderChrome();
  }

  qa('[data-beat]').forEach((n) => (n.onclick = () => { select(+n.dataset.beat); state.mode = 'stage'; renderChrome(); }));
  qa('.sb-tab').forEach((t) => (t.onclick = () => { state.tab = t.dataset.tab; renderPanel(); }));
  qa('[data-sbtag]').forEach((c) => (c.onclick = () => { state.tag = c.dataset.sbtag; renderChrome(); }));
  q('#sb-mode-stage').onclick = () => { state.mode = 'stage'; renderChrome(); };
  q('#sb-mode-board').onclick = () => { stopTour(); state.mode = 'board'; renderChrome(); };
  q('#sb-tour').onclick = toggleTour;
  q('#sb-recreate').onclick = () => onRecreate?.();
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); select(state.beat + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); select(state.beat - 1); }
  };
  addEventListener('keydown', onKey);
  select(0);
  return { state, select, destroy() { stopTour(); removeEventListener('keydown', onKey); root.replaceChildren(); } };
}
