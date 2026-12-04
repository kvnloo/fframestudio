// Free public sources: YouTube / SoundCloud result parsing (edge function) and the client's source adapters,
// with fetch stubbed to each service's real response shape. SOURCES_LIVE=1 also hits the live services.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ytResults, scResults } from "../../tools/sound-atlas-api/_import.js";
import handler from "../../tools/sound-atlas-api/import.js";
import { sourceSearch, SOURCES } from "../../web/src/music-atlas/sources.js";

const ytPage = `<script>var ytInitialData = ${JSON.stringify({ a: [
  { videoRenderer: { videoId: "abcdefghijk", title: { runs: [{ text: "lofi beats" }] }, ownerText: { runs: [{ text: "Lofi Girl" }] }, lengthText: { simpleText: "1:02:03" } } },
  { videoRenderer: { videoId: "abcdefghijk", title: { runs: [{ text: "dup" }] } } },
  { videoRenderer: { videoId: "lmnopqrstuv", title: { runs: [{ text: "live" }] } } },
] })};</script>`;
const scPage = `<ul><li><h2><a href="/some-artist/chill-track">Chill &amp; Track</a></h2></li><li><h2><a href="/a/b/c">not a track</a></h2></li></ul>`;

test("YouTube results: id, title, channel, seconds; duplicates dropped; live streams have no duration", () => {
  assert.deepEqual(ytResults(ytPage), [
    { id: "abcdefghijk", title: "lofi beats", artist: "Lofi Girl", dur: 3723 },
    { id: "lmnopqrstuv", title: "live", artist: "", dur: null },
  ]);
});
test("SoundCloud results: only /artist/track links", () => {
  assert.deepEqual(scResults(scPage), [{ url: "https://soundcloud.com/some-artist/chill-track", title: "Chill & Track", artist: "some artist" }]);
});
test("/api/import?s= and ?sc= answer, and refuse empty queries", async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(String(u).includes("youtube") ? ytPage : scPage);
  try {
    const y = await handler(new Request("http://x/api/import?s=lofi")); assert.equal(y.status, 200); assert.equal((await y.json()).results[0].id, "abcdefghijk");
    const c = await handler(new Request("http://x/api/import?sc=lofi")); assert.equal((await c.json()).results[0].artist, "some artist");
    assert.equal((await handler(new Request("http://x/api/import?s="))).status, 400);
  } finally { globalThis.fetch = f; }
});
test("source adapters give playable tracks tagged with their provider", async () => {
  const f = globalThis.fetch, json = (o) => new Response(JSON.stringify(o));
  globalThis.fetch = async (u) => {
    u = String(u);
    if (u.includes("api.audius.co")) return json({ data: [{ id: "A1", title: "Lofi One", duration: 120, is_streamable: true, permalink: "/x/lofi-one", user: { name: "Ann" }, tags: "lofi,chill", license: "Attribution CC BY" }, { id: "A2", title: "No stream", duration: 120, is_streamable: false, user: {} }, { id: "A3", title: "Short", duration: 5, is_streamable: true, user: {} }] });
    if (u.includes("advancedsearch")) return json({ response: { docs: [{ identifier: "ia1", title: "Old tune", creator: "Bo", licenseurl: "https://creativecommons.org/licenses/by/4.0/" }, { identifier: "ia2", title: "NC tune", licenseurl: "https://creativecommons.org/licenses/by-nc/4.0/" }] } });
    if (u.includes("archive.org/metadata/ia1")) return json({ files: [{ name: "t.ogg", size: "10", length: "200" }, { name: "t.mp3", size: "5", length: "200" }, { name: "meta.xml", source: "metadata" }] });
    if (u.includes("/api/import?s=")) return json({ results: [{ id: "abcdefghijk", title: "lofi", artist: "Girl", dur: 300 }, { id: "livelivelive", title: "live", artist: "", dur: null }] });
    if (u.includes("/api/import?sc=")) return json({ results: [{ url: "https://soundcloud.com/a/b", title: "B", artist: "a" }] });
    throw new Error("unexpected " + u);
  };
  try {
    const au = await sourceSearch("audius", "lofi", []); assert.equal(au.length, 1);
    assert.match(au[0].audio, /api\.audius\.co\/v1\/tracks\/A1\/stream/); assert.equal(au[0].provider, "audius"); assert.equal(au[0].src, "web");
    const ia = await sourceSearch("archive", "lofi", []); assert.equal(ia.length, 1); // the NC item is refused
    assert.equal(ia[0].audio, "https://archive.org/download/ia1/t.mp3"); assert.equal(ia[0].license, "CC BY 4.0");
    const y = await sourceSearch("yt", "lofi", []); assert.deepEqual([y.length, y[0].provider, y[0].yt], [1, "yt", "abcdefghijk"]);
    const s = await sourceSearch("sc", "lofi", []); assert.deepEqual([s[0].provider, s[0].scUrl], ["sc", "https://soundcloud.com/a/b"]);
    assert.equal((await sourceSearch("audius", "lofi", au)).length, 0); // already in the library
    for (const t of [...au, ...ia, ...y, ...s]) assert.ok(t.family && t.feel && t.band !== undefined, "classified into the atlas");
  } finally { globalThis.fetch = f; }
  assert.deepEqual(SOURCES.map((x) => x.id), ["openverse", "audius", "archive", "sc", "yt"]);
});
