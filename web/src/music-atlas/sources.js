// Free, public music sources beyond the CC0 / CC BY catalogue. Each one is searched anonymously (no sign-in,
// no key) and returns Sound Atlas tracks with src "web" and a `provider`, so the library and the search bar's
// source filter treat them alike. Playback: audius / archive stream as <audio>; yt and sc play in their own
// embeds (ytmini.js, scmini.js), which is what each service's terms allow.
import { classify } from "./taxonomy.js";
import { prep } from "./search.js";

export const SOURCES = [
  { id: "openverse", name: "Open web", note: "Openverse · Jamendo, Wikimedia · CC0 / CC BY" },
  { id: "audius", name: "Audius", note: "Artist uploads · streams in full" },
  { id: "archive", name: "Internet Archive", note: "Creative Commons and public domain audio" },
  { id: "sc", name: "SoundCloud", note: "Public search · plays in SoundCloud's player" },
  { id: "yt", name: "YouTube", note: "Anonymous search · plays in the tiny tile" },
];
export const providerName = (p) => ({ yt: "YouTube", sc: "SoundCloud", audius: "Audius", archive: "Internet Archive" })[p] ?? p;

const get = async (url, what) => {
  const r = await fetch(url).catch(() => null);
  if (!r) throw new Error(`${what} didn't answer`);
  if (!r.ok) throw new Error(`${what} ${r.status}`);
  return r.json();
};
const mk = (id, provider, o) => prep({ id, src: "web", provider, bpm: null, desc: "", tags: [], license: "", ...o, ...classify([o.title, ...(o.tags || [])].join(". ")) });

async function audius(q) {
  const j = await get(`https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=SoundAtlas&limit=20`, "Audius");
  return j.data.filter((t) => t.is_streamable && t.duration >= 30).map((t) => mk("au-" + t.id, "audius", {
    title: t.title, author: t.user?.name, dur: t.duration, tags: String(t.tags || "").split(",").filter(Boolean).slice(0, 10),
    license: t.license || "Artist upload", sourceUrl: "https://audius.co" + t.permalink,
    audio: `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=SoundAtlas`,
  }));
}

const CC = /creativecommons\.org\/(licenses\/by\/|publicdomain\/)/;
async function archive(q) {
  const f = ["identifier", "title", "creator", "licenseurl", "runtime"].map((x) => "&fl[]=" + x).join("");
  const j = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${q} AND mediatype:audio AND licenseurl:*creativecommons.org*`)}${f}&rows=60&output=json`, "Internet Archive");
  const docs = (j.response?.docs || []).filter((d) => CC.test(d.licenseurl || "")).slice(0, 10); // by-nc / by-sa / by-nd are dropped here: the wildcard query cannot tell them apart
  const rows = await Promise.all(docs.map(async (d) => {
    const m = await get(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`, "Internet Archive").catch(() => null);
    const files = (m?.files || []).filter((x) => /\.(mp3|ogg|opus)$/i.test(x.name) && x.source !== "metadata").sort((a, b) => (+b.size || 0) - (+a.size || 0));
    const file = files.find((x) => /mp3$/i.test(x.name)) || files[0]; if (!file) return null;
    const lic = d.licenseurl.includes("publicdomain") ? "CC0" : "CC BY " + (d.licenseurl.match(/by\/([\d.]+)/)?.[1] || "");
    return mk("ia-" + d.identifier, "archive", {
      title: String(d.title || d.identifier), author: String([].concat(d.creator || "Unknown")[0]), dur: Math.round(+file.length) || null,
      license: lic.trim(), licenseUrl: d.licenseurl, sourceUrl: "https://archive.org/details/" + d.identifier,
      audio: `https://archive.org/download/${encodeURIComponent(d.identifier)}/${file.name.split("/").map(encodeURIComponent).join("/")}`,
    });
  }));
  return rows.filter(Boolean);
}

async function viaApi(kind, q, base) {
  const j = await get(`${base}?${kind}=${encodeURIComponent(q)}`, kind === "s" ? "YouTube" : "SoundCloud");
  return j.results;
}
const yt = async (q, base) => (await viaApi("s", q, base)).filter((v) => v.dur && v.dur >= 30).map((v) =>
  mk("yt-" + v.id, "yt", { title: v.title, author: v.artist || "Unknown", dur: v.dur, yt: v.id, license: "YouTube", sourceUrl: "https://www.youtube.com/watch?v=" + v.id }));
const sc = async (q, base) => (await viaApi("sc", q, base)).map((v) =>
  mk("sc-" + v.url.replace(/^https:\/\/soundcloud\.com\//, "").replace(/\W+/g, "-"), "sc", { title: v.title, author: v.artist, dur: null, scUrl: v.url, license: "SoundCloud", sourceUrl: v.url }));

// Tracks for query q from source id (not "openverse": search.js owns that one), minus those already in `known`.
export async function sourceSearch(id, q, known, base = "/api/import") {
  const rows = await ({ audius, archive, yt: (x) => yt(x, base), sc: (x) => sc(x, base) })[id](q);
  const have = new Set(known.map((t) => t.id));
  return rows.filter((t) => !have.has(t.id));
}
