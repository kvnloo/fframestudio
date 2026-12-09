import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCHEMA, validateStoryboard, fromAnalysis, fromProject, tagList, beatColours, toShotsMd, toAnalysis, dynamicsOf, notesOf } from '../../web/src/storyboard-schema.js';

const raw = JSON.parse(fs.readFileSync(new URL('../fixtures/storyboard/cofounder3.case.json', import.meta.url), 'utf8'));

test('Cofounder 3 case study is a valid storyboard-case-study/1', () => {
  const sb = validateStoryboard(raw);
  assert.equal(sb.schema, SCHEMA);
  assert.equal(sb.beats.length, 8);
  assert.equal(sb.beats.reduce((n, b) => n + b.frames.length, 0), 16);
});

test('validation rejects shapes the view cannot draw', () => {
  const clone = () => structuredClone(raw);
  assert.throws(() => validateStoryboard({ ...clone(), schema: 'x' }), /schema/);
  assert.throws(() => { const s = clone(); s.beats = []; validateStoryboard(s); }, /beats/);
  assert.throws(() => { const s = clone(); s.beats[1].startSec = 0; validateStoryboard(s); }, /overlaps|startSec/);
  assert.throws(() => { const s = clone(); s.beats[0].frames[0].file = '../../etc/passwd'; validateStoryboard(s); }, /relative path/);
  assert.throws(() => { const s = clone(); s.beats[0].frames[0].file = '/etc/passwd'; validateStoryboard(s); }, /relative path/);
  assert.throws(() => { const s = clone(); s.beats[0].dynamics = { score: 250 }; validateStoryboard(s); }, /0-100/);
});

test('helpers: tags, colours, notes, dynamics, SHOTS.md', () => {
  const sb = validateStoryboard(raw);
  assert.ok(tagList(sb).length >= 1);
  assert.match(beatColours(sb, sb.beats[0]).gradient, /^linear-gradient/);
  assert.ok(dynamicsOf(sb.beats[0]).every((d) => d.value >= 0 && d.value <= 100));
  assert.ok(notesOf(sb.beats[0]).length >= 1);
  const md = toShotsMd(sb);
  assert.match(md, /Shot table \(locked timings\)/);
  assert.equal(md.split('\n').filter((l) => /^\| \d+ \|/.test(l)).length, 8);
  const an = toAnalysis(sb, { fps: 24 });
  assert.equal(an.shots.length, 8);
  assert.equal(an.shots[0].startFrame, Math.round(sb.beats[0].startSec * 24));
});

const analysis = {
  schema: 'fframestudio.reference/1', media: { fps: { num: 30, den: 1 }, width: 1280, height: 720 },
  shots: [
    { index: 0, start: 0, end: 2, duration: 2, keyframe: 'k0.jpg', palette: [{ color: '#112233' }, { color: '#445566' }], audio: { rmsDb: -30 } },
    { index: 1, start: 2, end: 8, duration: 6, keyframe: 'k1.jpg', palette: [{ color: '#aa0000' }], audio: { rmsDb: -10 } },
  ],
};

test('fromAnalysis: shots become beats with palette colour script and RMS pacing', () => {
  const sb = fromAnalysis(analysis, { id: 'r1', title: 'R1', frames: { 0: 'storyboard_frames/s0.jpg' } });
  assert.equal(sb.beats.length, 2);
  assert.equal(sb.beats[0].frames[0].file, 'storyboard_frames/s0.jpg');
  assert.equal(sb.beats[1].frames[0].file, 'k1.jpg');
  assert.deepEqual(sb.colorScript.map((c) => c.from), ['#112233', '#aa0000']);
  assert.equal(sb.beats[0].dynamics.score, 5);
  assert.equal(sb.beats[1].dynamics.score, 95);
  assert.ok(sb.beats[0].dynamics.energy > sb.beats[1].dynamics.energy, 'shorter shot reads as higher energy');
  assert.throws(() => fromAnalysis({ schema: 'nope' }, { id: 'x', title: 'x' }), /Analyze/);
});

test('fromProject: baseline from v0 shots and never throws on an empty project', () => {
  const sb = fromProject({ id: 'p', title: 'P', duration_s: 10, shots: [{ t0: 0, t1: 4, thumb: 'a.jpg' }, { t0: 4, t1: 10, thumb: 'b.jpg' }] });
  validateStoryboard(sb);
  assert.equal(sb.beats.length, 2);
  validateStoryboard(fromProject({ id: 'q', title: 'Q', duration_s: 5 }, { poster: 'p.jpg' }));
});
