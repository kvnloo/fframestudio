// fframestudio.storyboard-case-study/1: the data shape behind Director's Cut Storyboard Mode.
// A storyboard is optional and lives beside a project as projects/<id>/storyboard.json.
// Pure functions only (no DOM, no network) so Node tests and the browser share one definition.
export const SCHEMA = 'fframestudio.storyboard-case-study/1';
export const FILE = 'storyboard.json';

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const str = (v) => typeof v === 'string';
const PCT = (v) => num(v) && v >= 0 && v <= 100;

// Boundary check. Throws on a shape the view cannot draw; unknown extra fields are kept.
export function validateStoryboard(sb) {
  const ok = (c, m) => { if (!c) throw Error('Invalid storyboard: ' + m); };
  ok(sb && typeof sb === 'object', 'not an object');
  ok(sb.schema === SCHEMA, `schema must be ${SCHEMA}`);
  ok(str(sb.id) && sb.id, 'missing id');
  ok(str(sb.title), 'missing title');
  ok(num(sb.durationSec) && sb.durationSec > 0, 'durationSec must be > 0');
  ok(Array.isArray(sb.beats) && sb.beats.length, 'beats must be a non-empty array');
  const ids = new Set();
  let prevEnd = 0;
  for (const b of sb.beats) {
    ok(Number.isInteger(b.id) && !ids.has(b.id), `beat id ${b.id} missing or duplicated`);
    ids.add(b.id);
    ok(num(b.startSec) && num(b.endSec) && b.endSec > b.startSec, `beat ${b.id}: need startSec < endSec`);
    ok(b.startSec >= prevEnd - 1e-6, `beat ${b.id}: overlaps the previous beat`);
    prevEnd = b.endSec;
    ok(str(b.title), `beat ${b.id}: missing title`);
    ok(Array.isArray(b.frames) && b.frames.length >= 1 && b.frames.length <= 2, `beat ${b.id}: frames must hold 1 or 2 entries (A, B)`);
    for (const f of b.frames) ok(str(f.file) && !f.file.startsWith('/') && !f.file.split('/').includes('..'), `beat ${b.id}: frame file must be a relative path inside the project`);
    if (b.tags !== undefined) ok(Array.isArray(b.tags) && b.tags.every(str), `beat ${b.id}: tags must be strings`);
    if (b.dynamics) for (const k of ['score', 'foley', 'energy']) ok(b.dynamics[k] === undefined || PCT(b.dynamics[k]), `beat ${b.id}: dynamics.${k} must be 0-100`);
  }
  for (const c of sb.colorScript || []) ok(HEX.test(c.from) && HEX.test(c.to) && ids.has(c.beat), `colorScript entry for beat ${c.beat} is invalid`);
  return sb;
}

export const hhmmss = (t) => { t = Math.max(0, Math.round(+t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
export const range = (b) => `${hhmmss(b.startSec)}–${hhmmss(b.endSec)}`;

// Colour for a beat: explicit colorScript entry, else the beat's own palette, else neutral.
export function beatColours(sb, beat) {
  const c = (sb.colorScript || []).find((x) => x.beat === beat.id);
  const p = beat.palette || [];
  const from = c?.from || p[0] || '#55544f', to = c?.to || p[1] || p[0] || from;
  return { from, to, mood: c?.mood || '', gradient: `linear-gradient(135deg, ${from}, ${to})` };
}

// Tag chips: All first, then the three house tags if used, then any custom tags in order of first use.
export function tagList(sb) {
  const used = [...new Set(sb.beats.flatMap((b) => b.tags || []))];
  const house = ['human', 'hardware'].filter((t) => used.includes(t));
  return [...house, ...used.filter((t) => !house.includes(t))];
}

// Notes tab: explicit notes[], else the case study's one-line `lesson`.
export const notesOf = (b) => b.notes?.length ? b.notes : b.lesson ? [{ k: 'Director’s lesson', v: b.lesson }] : [];

// Pacing numbers shown on the Dynamics tab. Labels are optional, values are 0-100.
export function dynamicsOf(b) {
  const d = b.dynamics || {};
  return [['Score level', 'score'], ['Ambient foley', 'foley'], ['Kinetic energy', 'energy']]
    .filter(([, k]) => d[k] !== undefined)
    .map(([label, k]) => ({ label, key: k, value: d[k], text: d[k + 'Label'] || '' }));
}

// Zero-config fallback: a baseline storyboard from any project.json (v0 shots or the v1 doc).
// One beat per shot with one frame (the shot thumb or the poster). Honest about being a baseline.
export function fromProject(project, { poster = null } = {}) {
  let shots = project.shots || [];
  if (!shots.length && project.videos?.[0]?.clips?.length) {
    // fframestudio.project/1: clips are in frames at doc.fps.
    const fps = project.fps.num / project.fps.den;
    shots = project.videos[0].clips.map((c) => ({ name: c.name, t0: c.start / fps, t1: (c.start + c.duration) / fps, thumb: c.thumb, reference: { palette: project.videos[0].styles?.[c.styleId]?.palette } }));
    poster = project.preview?.poster || poster;
  }
  const total = project.duration_s || shots.at(-1)?.t1 || 1;
  const beats = shots.length ? shots.map((s, i) => ({
    id: i + 1, startSec: s.t0, endSec: Math.max(s.t1, s.t0 + 0.04), title: s.name || `Shot ${i + 1}`,
    tags: [], frames: [{ tcSec: s.t0, file: s.thumb || poster || '', label: 'Frame A', caption: '' }],
    palette: (s.reference?.palette || []).filter((c) => HEX.test(c)).slice(0, 2),
  })) : [{ id: 1, startSec: 0, endSec: total, title: project.title || 'Whole film', tags: [], frames: [{ tcSec: 0, file: poster || '', label: 'Frame A', caption: '' }] }];
  return { schema: SCHEMA, id: project.id, title: project.title || project.id, durationSec: total, tags: project.tags || [], generated: 'baseline-from-project', beats };
}

// Synthesise a storyboard from a /reference/analyze result (fframestudio.reference/1).
// Shot boundaries -> beats; palette -> colour script; audio RMS -> pacing meters.
// `frames` maps shot.index -> relative file path of its saved keyframe.
export function fromAnalysis(analysis, { id, title, frames = {} }) {
  if (analysis?.schema !== 'fframestudio.reference/1' || !analysis.shots?.length) throw Error('Analyze the reference before building a storyboard.');
  const rms = analysis.shots.map((s) => s.audio?.rmsDb).filter(num);
  const lo = Math.min(...rms), hi = Math.max(...rms);
  const level = (db) => (num(db) ? Math.round(hi > lo ? 5 + 90 * (db - lo) / (hi - lo) : 50) : undefined);
  const longest = Math.max(...analysis.shots.map((s) => s.duration));
  const beats = analysis.shots.map((s, i) => {
    const colours = (s.palette || []).map((p) => p.color).filter((c) => HEX.test(c));
    const file = frames[s.index] || s.keyframe;
    return {
      id: i + 1, startSec: s.start, endSec: s.end, title: `Detected shot ${s.index}`, tags: [],
      frames: [{ tcSec: +((s.start + s.end) / 2).toFixed(2), file, label: 'Frame A', caption: 'Evidence midpoint' }],
      palette: colours.slice(0, 2),
      // Short shots read as faster pacing; longer holds as calmer.
      dynamics: { energy: Math.round(100 - 90 * (s.duration / longest)), ...(level(s.audio?.rmsDb) !== undefined ? { score: level(s.audio.rmsDb), scoreLabel: `${s.audio.rmsDb} dBFS` } : {}) },
      notes: [], dialogue: [],
    };
  });
  const colorScript = beats.filter((b) => b.palette.length).map((b) => ({ beat: b.id, from: b.palette[0], to: b.palette[1] || b.palette[0], mood: '' }));
  return validateStoryboard({
    schema: SCHEMA, id, title, durationSec: analysis.shots.at(-1).end, fps: analysis.media.fps.num / analysis.media.fps.den,
    resolution: [analysis.media.width, analysis.media.height], tags: ['reference'], generated: 'reference-analysis',
    directorThesis: '', colorScript, beats,
  });
}

// SHOTS.md for @director: the locked beat timings, colour script and shot table.
export function toShotsMd(sb) {
  const row = (b) => { const c = beatColours(sb, b); return `| ${b.id} | ${range(b)} | ${(b.endSec - b.startSec).toFixed(1)}s | ${b.title.replace(/\|/g, '/')} | ${(b.lens || '').replace(/\|/g, '/')} | ${c.from} → ${c.to} | ${(b.tags || []).join(', ')} |`; };
  return [
    `# SHOTS — ${sb.title}`, '',
    `Source schema: \`${sb.schema}\` · ${hhmmss(sb.durationSec)} · ${sb.beats.length} beats`,
    sb.sourceUrl ? `Reference: ${sb.sourceUrl}` : '', sb.directorThesis ? `\n## Thesis\n${sb.directorThesis}` : '', '',
    '## Shot table (locked timings)', '',
    '| # | Time | Dur | Beat | Lens / camera | Colour script | Tags |', '|---|---|---|---|---|---|---|',
    ...sb.beats.map(row), '',
    '## Craft notes', '',
    ...sb.beats.flatMap((b) => [`### ${b.id}. ${b.title}`, ...notesOf(b).map((n) => `- **${n.k}:** ${n.v}`), '']),
  ].filter((l) => l !== undefined).join('\n');
}

// Analysis-shaped hand-off for recreate.js: locked timings + colour script, source-linked to the project media.
export function toAnalysis(sb, { fps = 30, width = 1920, height = 1080 } = {}) {
  const frames = Math.round(sb.durationSec * fps);
  return {
    schema: 'fframestudio.reference/1', contentHash: 'storyboard:' + sb.id, settings: null,
    media: { fps: { num: Math.round(fps), den: 1 }, duration: sb.durationSec, frames, width, height },
    limitations: ['Built from a storyboard: beat timings and colour script are locked; typography, motion and effects are not reconstructed.'],
    shots: sb.beats.map((b) => ({
      startFrame: Math.round(b.startSec * fps), endFrame: Math.round(b.endSec * fps), confidence: null,
      palette: (() => { const c = beatColours(sb, b); return [...new Set([c.from, c.to])].map((color) => ({ color })); })(),
    })),
  };
}
