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
