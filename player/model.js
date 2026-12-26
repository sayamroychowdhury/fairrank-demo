import { study } from "./study-data.js";

export const normal = (value) =>
  (value || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
export const songs = study.songs.map(([artist, title], id) => ({
  artist,
  title,
  id,
}));
const key = ({ artist, title }) =>
  JSON.stringify([normal(artist), normal(title)]);
const ids = new Map(songs.map((song) => [key(song), song.id]));
export const match = (song) => ids.get(key(song));

export function cosine(i, j) {
  const row = Math.max(i, j);
  return i === j ? 1 : study.pairs[(row * (row - 1)) / 2 + Math.min(i, j)];
}

// Dot products with a normalised weighted sum can be calculated from
// item cosines alone. The browser never needs the embedding matrix.
export function modelProfile(weights) {
  const dot = (id) => {
    let sum = 0;
    for (const [i, w] of weights) sum += w * cosine(i, id);
    return sum;
  };
  let squared = 0;
  for (const [i, w] of weights) squared += w * dot(i);
  const norm = Math.sqrt(squared);
  const scores = norm ? songs.map(({ id }) => dot(id) / norm) : [];
  return (song) => scores[match(song)];
}

export function neighbours(reference) {
  return songs
    .filter((song) => song.id !== reference)
    .map((song) => ({ song, score: cosine(song.id, reference) }))
    .sort((a, b) => b.score - a.score)
    .map((row, i) => ({ ...row, rank: i + 1 }));
}
