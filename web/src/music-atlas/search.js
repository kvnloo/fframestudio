// Sound Atlas search: facets, lexical match and semantic similarity. Queries are embedded in the
// browser with all-MiniLM-L6-v2, the model tools/music-catalog.mjs embedded the catalogue with, so
// "clean geometry dash energy" lands near tracks described as bright, driving electronic.
// A live Openverse query adds CC0 / CC BY music from across the web (Jamendo, Freesound, Wikimedia...).
import { classify, expand, bpmBand, FEELS, familyById, styleName } from "./taxonomy.js";
import { DIM, prepHay, attachVectors, search as coreSearch } from "./engine/core/search.js";
import { loadModel, modelReady, embed } from "./engine/ui/model.js";
export { loadModel, modelReady, embed };

const feelName = (id) => FEELS.find((f) => f.id === id)?.name ?? "";
const hayOf = (t) => ({
  title: t.title, author: t.author || "",
  meta: [feelName(t.feel), familyById[t.family]?.name, styleName(t.family, t.style), ...(t.tags || []), t.band].join(" "),
  desc: t.desc || "",
});
export function prep(t) { t.title = String(t.title ?? "Untitled"); t.author = String(t.author ?? "Unknown"); t.band = bpmBand(t.bpm); return prepHay(t, hayOf); }

export async function loadCatalog(base = "./") {
  const [cat, buf] = await Promise.all([
    fetch(base + "catalog.json").then((r) => { if (!r.ok) throw new Error("catalog.json " + r.status); return r.json(); }),
    fetch(base + "vectors.bin").then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
  ]);
  cat.tracks.forEach((t) => prep(t));
  attachVectors(cat.tracks, buf, DIM);
  return cat;
}

// --- ranking (delegated to canonical radial-atlas core/search.js with music facet filter) ----------
// opts: { q, qv (Int8Array query vector), like (track), feels:Set, bands:Set, cc0, picks:Set|null, keep:(t)=>bool, web }
export function search(tracks, opts = {}) {
  const keep = (t) =>
    (!opts.feels?.size || opts.feels.has(t.feel)) &&
    (!opts.bands?.size || opts.bands.has(t.band)) &&
    (!opts.cc0 || t.license === "CC0") &&
    (!opts.keep || opts.keep(t)) &&
    (opts.web !== false || t.src !== "web");
  return coreSearch(tracks, { q: opts.q, qv: opts.qv, like: opts.like, picks: opts.picks, keep, expand });
}

// --- Openverse: CC0 / CC BY music from across the web ----------------------------------------------
const LIC = { cc0: () => "CC0", by: (v) => `CC BY ${v || "4.0"}` };
export async function webSearch(q, known) {
  const key = "ov:" + q.toLowerCase();
  let rows = null;
  try { rows = JSON.parse(sessionStorage.getItem(key)); } catch {}
  if (!rows) {
    const u = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0,by&page_size=20&mature=false`; // anonymous page_size caps at 20
    const r = await fetch(u);
    if (r.status === 429) throw new Error("Openverse rate limit: try again in a minute");
    if (!r.ok) throw new Error("Openverse " + r.status);
    rows = (await r.json()).results ?? [];
    try { sessionStorage.setItem(key, JSON.stringify(rows)); } catch {}
  }
  const seen = new Set(known.map((t) => (t.title + "|" + t.author).toLowerCase()));
  const out = [];
  for (const r of rows) {
    // Licence gate again on the client: plain CC0 / BY only, full songs (>= 30 s), streamable.
    if (!LIC[r.license] || !r.url || (r.duration ?? 0) < 30000 || r.category === "sound_effect" || r.category === "podcast") continue;
    const k = (r.title + "|" + r.creator).toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    const tags = [...(r.genres || []), ...(r.tags || []).map((x) => x.name)].slice(0, 14);
    const text = [r.title, tags.join(", ")].join(". ");
    out.push(prep({
      id: "ov-" + r.id, src: "web", provider: r.provider, title: r.title || "Untitled", author: r.creator || "Unknown",
      license: LIC[r.license](r.license_version), licenseUrl: r.license_url, sourceUrl: r.foreign_landing_url, audio: r.url,
      bpm: null, dur: Math.round(r.duration / 1000), tags, desc: "", ...classify(text), _text: text,
    }));
  }
  if (out.length && modelReady()) (await embed(out.map((t) => t._text)))?.forEach((v, i) => (out[i].v = v));
  return out;
}

export const creditLine = (t) => `"${t.title}" by ${t.author}${t.src === "incompetech" ? " (incompetech.com)" : ""}, ${t.license}${t.licenseUrl ? " " + t.licenseUrl : ""}${t.sourceUrl ? " · " + t.sourceUrl : ""}`;
