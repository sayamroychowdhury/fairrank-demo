import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Progress,
  features,
  shortlist,
  reorder,
  exposure,
} from "../player/rank.js";
function make(artist, genre = "rock", plays = 0) {
  const song = { artist, genre, plays };
  song.features = features(song);
  return song;
}
test("only actual forward movement counts", () => {
  const p = new Progress();
  p.sample(0, 0);
  p.sample(1, 1000);
  p.sample(60, 1020);
  p.reset();
  p.sample(63, 15000);
  p.sample(64, 16000);
  assert.equal(p.seconds, 2);
});
test("qualifying history and available related songs are required", () => {
  const a = make("One"),
    b = make("One"),
    c = make("Two", "opera"),
    d = make("Three");
  const lib = [a, b, c, d];
  d.disabled = true;
  assert.deepEqual(shortlist(lib, a), []);
  a.plays = 1;
  assert.deepEqual(
    shortlist(lib, a).map((t) => t.song),
    [b],
  );
});
test("the same shortlist yields a more diverse list with a relevance floor", () => {
  const pool = ["A", "A", "B", "C"].map((artist, i) => ({
    song: make(artist),
    score: [1, 0.97, 0.92, 0.1][i],
  }));
  const base = reorder(pool, 0, 2),
    fair = reorder(pool, 1, 2);
  assert.deepEqual(base, pool.slice(0, 2));
  assert.deepEqual(fair, [pool[0], pool[2]]);
  assert.equal(exposure(base, pool).artists, 1);
  assert.equal(exposure(fair, pool).artists, 2);
  assert.ok(exposure(fair, pool).gini < exposure(base, pool).gini);
  assert.equal(reorder(pool, 1)[3], pool[3]);
  assert.equal(exposure(fair, [...pool, { song: make("") }]), null);
});

import { study } from "../player/study-data.js";
import {
  songs,
  cosine,
  match,
  neighbours,
  modelProfile,
} from "../player/model.js";
test("published scores cover the selected catalogue and preserve symmetry", () => {
  assert.deepEqual(Object.keys(study), ["version", "songs", "pairs"]);
  assert.equal(songs.length, 24);
  assert.equal(study.pairs.length, 276);
  for (const a of songs) {
    assert.equal(match(a), a.id);
    assert.equal(cosine(a.id, a.id), 1);
    for (const b of songs) {
      assert.equal(cosine(a.id, b.id), cosine(b.id, a.id));
      assert.ok(Math.abs(cosine(a.id, b.id)) <= 1);
    }
  }
  const pool = neighbours(0);
  assert.equal(pool.length, 23);
  assert.equal(pool[0].song.title, "The Scientist");
  assert.equal(pool[0].score, 0.736034);
  assert.equal(exposure(reorder(pool, 0), pool).artists, 4);
  assert.equal(exposure(reorder(pool, 0.75), pool).artists, 8);
});
test("weighted model cosine normalises the sum of matched vectors", () => {
  const profile = modelProfile(
    new Map([
      [0, 2],
      [3, 1],
    ]),
  );
  const expected =
    (2 * cosine(0, 8) + cosine(3, 8)) / Math.sqrt(5 + 4 * 0.736034);
  assert.ok(Math.abs(profile(songs[8]) - expected) < 1e-9);
  assert.equal(profile({ artist: "Other", title: "Yellow" }), undefined);
  assert.equal(modelProfile(new Map())(songs[0]), undefined);
});
test("a tag match alone never qualifies as listening", () => {
  const last = { artist: " ColdPLAY ", title: "Ｙellow", plays: 0 };
  const candidate = { ...songs[8] },
    other = { artist: "Coldplay", title: "Unknown" };
  const lib = [last, candidate, other];
  for (const item of lib) item.features = features(item);
  assert.equal(match(last), 0);
  assert.deepEqual(shortlist(lib, last), []);
  last.plays = 1;
  const pool = shortlist(lib, last);
  assert.equal(pool.length, 2);
  assert.equal(pool.find((r) => r.song === candidate).blended, true);
  assert.equal(pool.find((r) => r.song === other).blended, false);
  candidate.disabled = true;
  assert.deepEqual(
    shortlist(lib, last).map((r) => r.song),
    [other],
  );
  last.title = "Yellow (Live)";
  assert.equal(match(last), undefined);
  candidate.disabled = false;
  assert.deepEqual(
    shortlist(lib, last).map((r) => r.song),
    [other],
  );
});
