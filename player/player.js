import { match, neighbours, songs } from "./model.js";
import { parseBlob, selectCover } from "./tags.js";
import { Progress, features, shortlist, reorder, exposure } from "./rank.js";

const $ = (id) => document.getElementById(id);
const audio = document.querySelector("audio"),
  deck = document.querySelector(".deck");
const library = [];
let current,
  last,
  progress,
  qualified = false,
  balanced = true,
  queue = [],
  editing,
  importing = false;
function element(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
for (const h of [
  7, 15, 24, 13, 26, 43, 71, 31, 50, 29, 12, 21, 45, 68, 47, 28, 53, 36, 20, 8,
]) {
  const bar = element("i");
  bar.style.height = h + "%";
  document.querySelector(".wave").append(bar);
}
const clock = (seconds) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");
function info(song, container) {
  const square = element(
    song.art ? "img" : "span",
    undefined,
    "square c" + (song.index % 5),
  );
  if (song.art) {
    square.alt = "";
    square.src = song.art;
  } else square.textContent = song.title[0]?.toUpperCase() || "♪";
  const text = element("span", undefined, "info");
  text.append(
    element("span", song.title, "title"),
    element(
      "small",
      song.disabled
        ? "Unavailable in this browser"
        : (song.artist || "Unknown artist") +
            (match(song) !== undefined ? " · LightGCN match" : ""),
    ),
  );
  container.append(square, text);
}
function row(song, list, index, rank) {
  const item = element("div", undefined, "track");
  const play = element("button", undefined, "song");
  const active = song === current;
  play.setAttribute("aria-current", String(active));
  play.disabled = !!song.disabled;
  play.setAttribute(
    "aria-label",
    (active && !audio.paused ? "Pause " : "Play ") +
      song.title +
      " by " +
      (song.artist || "Unknown artist"),
  );
  play.onclick = () => start(song, list);
  if (rank) play.append(element("span", String(index + 1), "rank"));
  info(song, play);
  if (rank) {
    const move = rank - index - 1;
    if (move)
      play.append(
        element("span", (move > 0 ? "↑ " : "↓ ") + Math.abs(move), "move"),
      );
  } else
    play.append(
      element(
        "span",
        active && !audio.paused ? "Ⅱ" : clock(song.duration),
        "duration",
      ),
    );
  item.append(play);
  if (!rank) {
    const edit = element("button", undefined, "edit");
    edit.setAttribute("aria-label", "Edit tags for " + song.title);
    edit.innerHTML =
      '<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M4 16 17 3l4 4-13 13-5 1zM14 6l4 4"/></svg>';
    edit.onclick = () => {
      editing = song;
      for (const key of ["title", "artist", "album", "genre"])
        $("edit").querySelector("input[name=" + key + "]").value = song[key];
      $("edit").showModal();
    };
    item.append(edit);
  }
  return item;
}
function render() {
  const focus = document.activeElement?.getAttribute("aria-label");
  const region = document.activeElement?.closest("#songs, #picks");
  $("session").hidden = !library.length;
  $("start").hidden = !!library.length;
  $("count").textContent = library.length;
  const n = library.filter((s) => match(s) !== undefined).length;
  $("matches").textContent =
    n + " of " + library.length + " tracks match LightGCN tags";
  const query = $("filter").value.trim().toLowerCase();
  const filtered = library.filter((s) =>
    (s.artist + " " + s.title).toLowerCase().includes(query),
  );
  $("songs").replaceChildren(...filtered.map((s) => row(s, filtered)));
  if (!filtered.length) $("songs").append(element("p", "No matching songs."));
  if (current) {
    const display = element("span", undefined, "song");
    info(current, display);
    $("playing").replaceChildren(display);
  }
  drawRanking();
  if (region && focus)
    Array.from(region.querySelectorAll("button"))
      .find((el) => el.getAttribute("aria-label") === focus)
      ?.focus({ preventScroll: true });
}
function drawRanking() {
  const pool = shortlist(library, last);
  $("ready").hidden = !pool.length;
  $("empty").hidden = !!pool.length;
  if (!pool.length) {
    $("explain").textContent = last
      ? "No related track yet. Add another song with a shared artist, genre, album or title word, or use the pencil to complete missing tags."
      : "Play a song for 30 seconds or half its duration, whichever comes first.";
    updateProgress();
    return;
  }
  const blended = pool.filter((r) => r.blended).length;
  $("source").textContent = blended
    ? "LightGCN + metadata for " +
      blended +
      " of " +
      pool.length +
      " candidates. Remaining scores use metadata."
    : "Scoring by metadata alone. LightGCN needs a matching listen and candidate.";
  const level = Number($("strength").value);
  $("level").textContent = level + "%";
  const base = reorder(pool, 0),
    fair = reorder(pool, level / 100);
  const comparison = $("comparison");
  comparison.replaceChildren();
  const same = base.every((r, i) => r === fair[i]);
  const missing = !exposure(base, pool);
  if (!missing)
    for (const [name, list] of [
      ["Relevance", base],
      ["Exposure-aware", fair],
    ]) {
      const v = exposure(list, pool);
      const card = element("div");
      card.append(
        element("small", name),
        element(
          "strong",
          v.artists + (v.artists === 1 ? " artist" : " artists"),
        ),
        element("small", "Gini " + v.gini.toFixed(3)),
      );
      comparison.append(card);
    }
  $("caption").textContent = missing
    ? "Fill in missing artists to compare exposure."
    : "Top " +
      base.length +
      " · Lower Gini means more even exposure. " +
      (same
        ? "The order is unchanged."
        : "Arrows show changes from relevance order.");
  $("original").setAttribute("aria-pressed", String(!balanced));
  $("balanced").setAttribute("aria-pressed", String(balanced));
  const selected = balanced ? fair : base;
  const list = selected.map((r) => r.song);
  $("picks").replaceChildren(
    ...selected.map(({ song, rank }, i) => row(song, list, i, rank)),
  );
}
function updateProgress() {
  $("earned").hidden = !current || !!last;
  if (!current || last) return;
  const seconds = Math.min(30, current.duration / 2);
  $("earned").value = Math.min(1, progress.seconds / seconds);
  $("explain").textContent =
    "Listen for " +
    Math.ceil(Math.max(0, seconds - progress.seconds)) +
    " more seconds to unlock recommendations.";
}
function tick() {
  if (!current || qualified || audio.seeking || audio.paused) return;
  progress.sample(audio.currentTime, performance.now());
  updateProgress();
  if (progress.seconds >= Math.min(30, current.duration / 2)) {
    qualified = true;
    current.plays++;
    last = current;
    drawRanking();
  }
}
function start(song, list, force = false) {
  if (!song || song.disabled) return;
  if (song === current && !force && !audio.ended) {
    if (!audio.paused) {
      audio.pause();
      return;
    }
  } else {
    audio.pause();
    queue = list.slice();
    current = song;
    progress = new Progress();
    qualified = false;
    audio.src = song.url;
    deck.hidden = false;
  }
  $("status").textContent = "";
  audio.play().catch((e) => {
    if (e.name !== "AbortError" && current === song)
      $("status").textContent =
        "Use the audio controls to play, or try a different file.";
  });
  render();
}
function step(direction, wrap) {
  const list = queue.filter((s) => !s.disabled);
  const i = list.indexOf(current) + direction;
  if (!wrap && i >= list.length) return;
  if (list.length) start(list[(i + list.length) % list.length], list, true);
}
$("prev").onclick = () => step(-1, true);
$("next").onclick = () => step(1, true);
audio.addEventListener("timeupdate", tick);
audio.addEventListener("playing", () => {
  progress?.reset();
  tick();
  render();
});
for (const type of ["pause", "waiting", "seeking", "seeked", "stalled"])
  audio.addEventListener(type, () => progress?.reset());
audio.addEventListener("pause", render);
audio.addEventListener("ended", () => step(1, false));
audio.addEventListener("error", () => {
  if (!current || audio.currentSrc !== current.url) return;
  current.disabled = true;
  $("status").textContent = "This browser could not play the selected file.";
  render();
});
$("strength").oninput = () => {
  balanced = true;
  drawRanking();
};
$("original").onclick = () => {
  balanced = false;
  drawRanking();
};
$("balanced").onclick = () => {
  balanced = true;
  drawRanking();
};
$("filter").oninput = render;
$("cancel").onclick = () => $("edit").close();
$("edit").querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const tags = Object.fromEntries(new FormData(e.target));
  if (!tags.title.trim()) return;
  for (const key of Object.keys(tags)) editing[key] = tags[key].trim();
  editing.features = features(editing);
  $("edit").close();
  render();
};
function probe(url) {
  return new Promise((resolve) => {
    const test = new Audio();
    const timeout = setTimeout(() => finish(0), 10000);
    function finish(seconds) {
      clearTimeout(timeout);
      test.onloadedmetadata = test.onerror = null;
      test.removeAttribute("src");
      test.load();
      resolve(Number.isFinite(seconds) && seconds > 0 ? seconds : 0);
    }
    test.preload = "metadata";
    test.onloadedmetadata = () => finish(test.duration);
    test.onerror = () => finish(0);
    test.src = url;
  });
}
async function add(files) {
  if (importing || !files.length) return;
  importing = true;
  let skipped = 0;
  try {
    for (const [index, file] of files.entries()) {
      $("status").textContent =
        "Checking audio " + (index + 1) + " of " + files.length + "…";
      if (
        !(
          file.type.startsWith("audio/") ||
          /\.(mp3|m4a|ogg|wav|flac|opus)$/i.test(file.name)
        ) ||
        !file.size ||
        file.size > 150 * 1024 ** 2
      ) {
        skipped++;
        continue;
      }
      const id = JSON.stringify([file.name, file.size, file.lastModified]);
      if (library.some((s) => s.id === id)) {
        skipped++;
        continue;
      }
      const url = URL.createObjectURL(file);
      const duration = await probe(url);
      if (!duration) {
        URL.revokeObjectURL(url);
        skipped++;
        continue;
      }
      let tags = {},
        art;
      try {
        tags = (
          await parseBlob(file, { duration: false, skipPostHeaders: true })
        ).common;
        const image = selectCover(tags.picture);
        if (
          image &&
          /^image\/(jpeg|png|webp)$/.test(image.format) &&
          image.data.length < 5e6
        )
          art = URL.createObjectURL(
            new Blob([image.data], { type: image.format }),
          );
      } catch {
        /* Playable files may have no usable tags. */
      }
      const stem = file.name.replace(/\.[^.]+$/, "").replace(/^\d+\s+-\s+/, "");
      const parts = stem.split(/\s+[-–—]\s+/);
      const text = (value) =>
        String(value || "")
          .trim()
          .slice(0, 180);
      const song = {
        id,
        url,
        duration,
        art,
        index: library.length,
        plays: 0,
        title:
          text(
            tags.title ||
              (parts.length > 1 ? parts.slice(1).join(" - ") : stem),
          ) || "Untitled",
        artist: text(tags.artist || (parts.length > 1 ? parts[0] : "")),
        album: text(tags.album),
        genre: text(tags.genre?.[0]),
      };
      song.features = features(song);
      library.push(song);
    }
    $("status").textContent = skipped
      ? skipped +
        " skipped. Check for duplicates, unsupported audio or files over 150 MB."
      : "";
    $("filter").value = "";
    render();
  } finally {
    importing = false;
    $("files").value = "";
  }
}
document
  .querySelectorAll(".pick")
  .forEach((b) => (b.onclick = () => $("files").click()));
$("files").onchange = (e) => add(Array.from(e.target.files));
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("dragging");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  add(Array.from(e.dataTransfer.files));
});
$("reset").onclick = () => location.reload();

// This fixed comparison never reads or modifies the listener's library.
for (const { artist, title, id } of songs)
  $("reference").add(new Option(artist + " — " + title, String(id)));
function compare() {
  const pool = neighbours(Number($("reference").value));
  const level = Number($("adjust").value);
  $("amount").textContent = level + "%";
  const result = reorder(pool, level / 100);
  const base = exposure(pool.slice(0, 10), pool),
    after = exposure(result, pool);
  $("changes").replaceChildren(
    ...[
      ["Artists", base.artists, after.artists],
      ["Gini", base.gini.toFixed(3), after.gini.toFixed(3)],
    ].map(([label, a, b]) => {
      const stat = element("div");
      stat.append(element("small", label), element("strong", a + " → " + b));
      return stat;
    }),
  );
  $("neighbours").replaceChildren(
    ...result.map(({ song, score, rank }, i) => {
      const item = element("li");
      const delta = rank - i - 1;
      const name = element("div");
      name.append(element("b", song.title), element("small", song.artist));
      const bar = element("span", undefined, "similarity");
      bar.style.setProperty("--score", score * 100 + "%");
      item.append(
        element("span", String(i + 1).padStart(2, "0")),
        name,
        element(
          "span",
          delta ? (delta > 0 ? "↑" : "↓") + Math.abs(delta) : "·",
          delta > 0 ? "up" : "down",
        ),
        bar,
        element("span", score.toFixed(3)),
      );
      return item;
    }),
  );
}
$("reference").onchange = compare;
$("adjust").oninput = compare;
compare();
