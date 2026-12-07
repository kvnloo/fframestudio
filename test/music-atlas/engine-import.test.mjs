import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { shade, FEELS, FAMILIES } from "../../web/src/music-atlas/taxonomy.js";
import { shade as engineShade } from "atlas-engine/core/color";
import { TUFT, tuft, seedOf, zoomDamp } from "../../web/src/music-atlas/dance.js";
import { TUFT as engineTUFT, tuft as engineTuft, seedOf as engineSeedOf, zoomDamp as engineZoomDamp } from "atlas-engine/core/motion";
import { keyOf, remember, shuffled } from "../../web/src/music-atlas/browse.js";
import { keyOf as engineKeyOf, remember as engineRemember, shuffled as engineShuffled } from "atlas-engine/core/browse";
import { layout } from "../../web/src/music-atlas/atlas.js";
import { prep, search } from "../../web/src/music-atlas/search.js";
import { organise } from "../../web/src/music-atlas/sound.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

test("package.json pins canonical kvnloo/radial-atlas commit SHA", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.match(pkg.dependencies["atlas-engine"] ?? "", /^github:kvnloo\/radial-atlas#[0-9a-f]{40}$/);
});

test("Sound Atlas core modules delegate directly to canonical atlas-engine exports", () => {
  assert.equal(shade, engineShade);
  assert.equal(TUFT, engineTUFT);
  assert.equal(tuft, engineTuft);
  assert.equal(seedOf, engineSeedOf);
  assert.equal(zoomDamp, engineZoomDamp);
  assert.equal(keyOf, engineKeyOf);
  assert.equal(remember, engineRemember);
  assert.equal(shuffled, engineShuffled);
});

test("Sound Atlas layout() delegates to radial-atlas core/layout while preserving feel/family/style contract", () => {
  const tracks = [
    prep({ id: "t1", title: "Alpha Pulse", author: "Artist A", feel: "drive", family: "electronic", style: "dance", bpm: 128, f: { tempo: 128, camelot: "8A", key: "A minor" }, p: { tempo: 0.7 } }),
    prep({ id: "t2", title: "Quiet Rain", author: "Artist B", feel: "calm", family: "ambient", style: "pads", bpm: 78, f: { tempo: 78, camelot: "4B", key: "Ab major" }, p: { tempo: 0.2 } }),
    prep({ id: "t3", title: "Beta Chase", author: "Artist A", feel: "drive", family: "electronic", style: "dance", bpm: 140, f: { tempo: 140, camelot: "8A", key: "A minor" }, p: { tempo: 0.9 } }),
  ];

  const g = layout(tracks);
  assert.equal(g.leaves.length, 3);
  assert.equal(g.styles.length, 2);
  const drive = g.byId.get("f:drive");
  assert.ok(drive && drive.feel === "drive" && drive.level === 1);
  const wedge = g.byId.get("s:drive:electronic:dance");
  assert.ok(wedge && wedge.tracks.length === 2 && wedge.tracks[0].id === "t1" && wedge.tracks[1].id === "t3");

  // Re-organise by tempo lens: leaves keep stable ids so the canvas morphs smoothly
  const org = organise("tempo", FEELS, Object.fromEntries(FAMILIES.map((f) => [f.id, f])));
  const g2 = layout(tracks, org);
  assert.deepEqual(new Set(g2.leaves.map((n) => n.id)), new Set(["t1", "t2", "t3"]));
  assert.ok(g2.colors && g2.colors.up && g2.colors.slow);

  // Search delegates to radial-atlas core/search with music facets intact
  const res = search(tracks, { q: "rain", feels: new Set(["calm"]) });
  assert.equal(res.ranked, true);
  assert.equal(res.hits[0]?.t.id, "t2");
});
