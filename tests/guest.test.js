import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, createSession } from "../guest-session.js";
import { songs, neighbours } from "../player/model.js";

test("preview uses published scores, keeps picks out of the list and never creates listens", async () => {
  const { request } = createSession();
  for (const { id } of songs) {
    const base = compare([id], 0);
    assert.deepEqual(base.list, neighbours(id).slice(0, 10));
    assert.deepEqual(base.before, base.after);
  }
  const trial = compare([0], 0.75);
  assert.equal(trial.before.artists, 4);
  assert.equal(trial.after.artists, 8);
  assert.ok(trial.after.gini < trial.before.gini);
  const picks = [0, 3, 7];
  const { list } = compare(picks, 1);
  assert.equal(new Set(list.map((r) => r.song.id)).size, 10);
  assert.ok(
    list.every(
      (row) => Number.isFinite(row.score) && !picks.includes(row.song.id),
    ),
  );
  assert.deepEqual(await request("history"), []);
  assert.deepEqual(await request("recommendations"), []);
});
const file = (id) => ({
  ...songs[id],
  duration: 205,
  url: "blob:local",
  album: "",
  genre: "",
});
test("listening, ratings, impressions and playlists are local to a guest", async () => {
  const { add, request } = createSession();
  const a = add(file(0)),
    b = add(file(3));
  const listen = (kind, seconds) =>
    request("play/" + a, "POST", { id: "event", kind, seconds });
  await listen("start", 0);
  await listen("progress", 29);
  assert.deepEqual(await request("recommendations"), []);
  await listen("progress", 30);
  await listen("end", 140);
  assert.equal((await request("history")).length, 1);
  const [offer] = await request("recommendations");
  assert.equal(offer.id, b);
  assert.equal(offer.blended, true);
  await request("impressions/" + offer.offer, "POST");
  const { id } = await request("playlists?name=New", "POST");
  const path = "playlists/" + id + "/" + b;
  await request(path, "PUT");
  await request(path, "PUT");
  assert.deepEqual((await request("playlists", "GET"))[0].tracks, [b]);
  await request(path, "DELETE");
  assert.deepEqual((await request("playlists", "GET"))[0].tracks, []);
  await request("rating/" + b + "?value=-1", "PUT");
  assert.deepEqual(await request("recommendations"), []);
  const other = createSession();
  for (const path of ["library", "playlists", "history", "recommendations"])
    assert.deepEqual(await other.request(path, "GET"), []);
});
test("editing and restoring tags rematches without changing audio", async () => {
  const { add, request, media } = createSession();
  const id = add({ ...file(0), artist: "" });
  const path = "library/" + id;
  assert.equal((await request("library"))[0].matched, false);
  assert.equal((await request(path + "/tags", "PUT", file(0))).matched, true);
  await request(path + "/restore-tags", "POST");
  const [song] = await request("library");
  assert.equal(song.missing_artist, true);
  assert.equal(song.matched, false);
  assert.equal(media(id, "audio"), "blob:local");
});
