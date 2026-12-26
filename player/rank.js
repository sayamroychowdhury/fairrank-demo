import { normal, match, modelProfile } from "./model.js";
export const artistKey = (song) => normal(song.artist);
export const discount = (index) => 1 / Math.log2(index + 2);

export class Progress {
  seconds = 0;
  reset() {
    this.last = undefined;
  }
  sample(position, now) {
    if (this.last) {
      const media = position - this.last[0],
        elapsed = (now - this.last[1]) / 1000;
      if (media > 0 && media <= elapsed + 0.25)
        this.seconds += Math.min(media, elapsed + 0.015);
    }
    this.last = [position, now];
  }
}

export function features(song) {
  const f = new Map();
  for (const [key, weight] of [
    ["artist", 1],
    ["album", 0.6],
    ["genre", 0.75],
  ]) {
    const value = normal(song[key]);
    if (value) f.set(key + ":" + value, weight);
  }
  for (const word of normal(song.title).match(/[\p{L}\p{N}]+/gu) || []) {
    if (word.length > 2) f.set("word:" + word, 0.35);
  }
  const norm = Math.hypot(...f.values()) || 1;
  for (const [key, value] of f) f.set(key, value / norm);
  return f;
}

export function shortlist(
  library,
  last,
  weightOf = (song) => Math.log2(1 + song.plays) + (song === last ? 0.7 : 0),
) {
  if (!last || !last.plays) return [];
  const profile = new Map(),
    weights = new Map();
  for (const song of library) {
    const weight = weightOf(song);
    if (!weight) continue;
    const id = match(song);
    if (id !== undefined) weights.set(id, (weights.get(id) || 0) + weight);
    for (const [key, value] of song.features)
      profile.set(key, (profile.get(key) || 0) + weight * value);
  }
  const modelScore = modelProfile(weights);
  let squared = 0;
  for (const value of profile.values()) squared += value * value;
  const norm = Math.sqrt(squared) || 1;
  const pool = [];
  for (const song of library) {
    if (song === last || song.disabled || song.rating === -1) continue;
    let score = 0;
    for (const [key, value] of song.features)
      score += value * (profile.get(key) || 0);
    score /= norm;
    const learned = modelScore(song);
    const blended = learned !== undefined;
    if (blended) score = 0.4 * score + 0.6 * learned;
    if (score > 0) pool.push({ song, score, blended });
  }
  pool.sort((a, b) => b.score - a.score);
  const peak = pool[0]?.score || 1;
  return pool
    .slice(0, 100)
    .map((row, i) => ({ ...row, score: row.score / peak, rank: i + 1 }));
}

// Reorder the same candidates using a within-list penalty. Unknown artists
// get no artist penalty and do not count as evidence of artist diversity.
export function reorder(candidates, strength, limit = 10, adjust = () => 0) {
  const remaining = candidates.slice(),
    seen = new Map(),
    result = [];
  while (remaining.length && result.length < limit) {
    const floor = 0.7 * remaining[0].score;
    let best = -Infinity,
      pick = 0;
    for (let i = 0; i < remaining.length; i++) {
      const { score, song } = remaining[i];
      if (score < floor) break;
      const adjusted =
        score +
        strength * (adjust(song) - 0.35 * (seen.get(artistKey(song)) || 0));
      if (adjusted > best) {
        best = adjusted;
        pick = i;
      }
    }
    const [item] = remaining.splice(pick, 1),
      artist = artistKey(item.song);
    if (artist)
      seen.set(artist, (seen.get(artist) || 0) + discount(result.length));
    result.push(item);
  }
  return result;
}

export function exposure(list, candidates) {
  const counts = new Map(candidates.map(({ song }) => [artistKey(song), 0]));
  if (counts.has("") || !list.length) return null;
  list.forEach(({ song }, i) => {
    const key = artistKey(song);
    counts.set(key, counts.get(key) + discount(i));
  });
  const values = [...counts.values()].sort((a, b) => a - b);
  const n = values.length;
  const gini =
    values.reduce((total, v, i) => total + v * (2 * i + 1 - n), 0) /
    (n * values.reduce((a, b) => a + b));
  return { artists: values.filter((x) => x > 0).length, gini };
}
