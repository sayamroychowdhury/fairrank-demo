// The guest session only holds browser memory and local blob URLs.
import { songs, modelProfile, match } from "./player/model.js";
import {
  artistKey,
  features,
  shortlist,
  reorder,
  discount,
  exposure,
} from "./player/rank.js";

export function compare(ids, level) {
  const seeds = new Map(ids.map((id) => [id, 1]));
  const score = modelProfile(seeds);
  const candidates = songs
    .filter((s) => !seeds.has(s.id))
    .map((song) => ({ song, score: score(song) }))
    .sort((a, b) => b.score - a.score)
    .map((row, i) => ({ ...row, rank: i + 1 }));
  const base = candidates.slice(0, 10),
    list = reorder(candidates, level);
  return {
    list,
    before: exposure(base, candidates),
    after: exposure(list, candidates),
  };
}

const serial = () => crypto.randomUUID();
function metadata(track, tags) {
  Object.assign(track, tags);
  track.matched = match(track) !== undefined;
  track.features = features(track);
}
export function createSession() {
  const library = new Map(),
    originals = new Map(),
    history = [],
    playlists = new Map(),
    events = new Map(),
    viewed = new Map(),
    offers = new Map();
  const user = {
    name: "Guest",
    demo: false,
    exploration: 0.75,
    threshold: 30,
    fraction: 0.5,
  };
  function track(id) {
    const t = library.get(id);
    if (!t) throw Error("Track unavailable");
    return t;
  }
  function add(item) {
    const { artist, title, album, genre } = item;
    const id = serial();
    const song = {
      ...item,
      id,
      fileKey: item.id,
      rating: 0,
      plays: 0,
      skips: 0,
      edited: false,
    };
    originals.set(id, { artist, title, album, genre });
    metadata(song, originals.get(id));
    library.set(id, song);
    return id;
  }
  function record(song, { kind, id, seconds }) {
    if (kind === "start" && !events.has(id))
      events.set(id, { song, qualified: false, closed: false });
    const event = events.get(id);
    if (!event || event.song !== song) throw Error("Invalid listening session");
    if (!event.closed) {
      if (
        !event.qualified &&
        seconds >= Math.min(user.threshold, song.duration * user.fraction)
      ) {
        event.qualified = true;
        song.plays++;
        history.unshift({ id: song.id, at: Date.now() / 1000 });
      }
      if (kind === "skip" || kind === "end") {
        if (kind === "skip" && !event.qualified) song.skips++;
        event.closed = true;
      }
    }
    return { qualified: event.qualified };
  }
  function recommend() {
    if (!history.length) return [];
    const last = track(history[0].id);
    const saved = new Set([...playlists.values()].flatMap((p) => p.tracks));
    const pool = shortlist([...library.values()], last, (s) =>
      Math.max(
        0,
        Math.log2(1 + s.plays) +
          (s === last ? 0.7 : 0) +
          s.rating * 2 +
          (saved.has(s.id) ? 0.7 : 0) -
          0.3 * s.skips,
      ),
    );
    const past = new Map();
    for (const [id, weight] of viewed) {
      const key = artistKey(track(id));
      if (key) past.set(key, (past.get(key) || 0) + weight);
    }
    const scale = Math.log1p(Math.max(0, ...past.values())) || 1;
    const ranking = reorder(
      pool,
      user.exploration,
      20,
      (s) =>
        0.04 / (1 + s.plays) -
        (0.15 * Math.log1p(past.get(artistKey(s)) || 0)) / scale,
    );
    return ranking.map(({ song, blended }, index) => {
      const offer = song.id + "-" + index;
      offers.set(offer, { id: song.id, weight: discount(index) });
      return { id: song.id, blended, offer };
    });
  }
  async function request(path, method, data) {
    const [route, query] = path.split("?");
    const [action, id, sub] = route.split("/");
    const params = new URLSearchParams(query);
    switch (action) {
      case "me":
        return user;
      case "import": {
        const { readAudio } = await import("./player/audio.js");
        const item = await readAudio(data.get("file"), (key) =>
          [...library.values()].some((t) => t.fileKey === key),
        );
        if (!item) throw Error("Duplicate, unsupported or over 150 MB");
        add(item);
        return;
      }
      case "library": {
        if (!id)
          return [...library.values()]
            .reverse()
            .map((t) => ({
              ...t,
              cover: !!t.art,
              artist: t.artist || "Unknown artist",
              missing_artist: !t.artist,
            }));
        const t = track(id);
        if (sub === "tags") {
          const tags = Object.fromEntries(
            ["artist", "title", "album", "genre"].map((k) => [
              k,
              data[k].trim().slice(0, 300),
            ]),
          );
          if (!tags.title) throw Error("Enter a title");
          metadata(t, tags);
          t.edited = true;
        } else if (sub === "restore-tags") {
          metadata(t, originals.get(id));
          t.edited = false;
        }
        return { matched: t.matched };
      }
      case "history":
        return history.slice();
      case "play":
        return record(track(id), data);
      case "rating":
        track(id).rating = Number(params.get("value"));
        return;
      case "preferences":
        user.exploration = Number(params.get("exploration"));
        return;
      case "recommendations":
        return recommend();
      case "impressions": {
        const row = offers.get(id);
        if (row && !viewed.has(row.id)) viewed.set(row.id, row.weight);
        return;
      }
      case "playlists": {
        if (method === "GET")
          return [...playlists.values()].map((p) => ({
            ...p,
            tracks: [...p.tracks],
          }));
        if (!id) {
          const name = params.get("name")?.trim();
          if (!name) throw Error("Enter a playlist name");
          const key = serial();
          playlists.set(key, { id: key, name, tracks: [] });
          return { id: key };
        }
        const list = playlists.get(id);
        track(sub);
        if (method === "DELETE")
          list.tracks = list.tracks.filter((key) => key !== sub);
        else if (!list.tracks.includes(sub)) list.tracks.push(sub);
        return;
      }
      default:
        throw Error("Unavailable in this guest session");
    }
  }
  return {
    add,
    request,
    user,
    compare,
    songs,
    media: (id, kind) => (kind === "cover" ? track(id).art : track(id).url),
  };
}
export const session = createSession();
