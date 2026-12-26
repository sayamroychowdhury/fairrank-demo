import { parseBlob, selectCover } from "./tags.js";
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
export async function readAudio(file, isDuplicate) {
  if (
    !(
      file.type.startsWith("audio/") ||
      /\.(mp3|m4a|ogg|wav|flac|opus)$/i.test(file.name)
    ) ||
    !file.size ||
    file.size > 150 * 1024 ** 2
  ) {
    return null;
  }
  const id = JSON.stringify([file.name, file.size, file.lastModified]);
  if (isDuplicate(id)) {
    return null;
  }
  const url = URL.createObjectURL(file);
  const duration = await probe(url);
  if (!duration) {
    URL.revokeObjectURL(url);
    return null;
  }
  let tags = {},
    art;
  try {
    tags = (await parseBlob(file, { duration: false, skipPostHeaders: true }))
      .common;
    const image = selectCover(tags.picture);
    if (
      image &&
      /^image\/(jpeg|png|webp)$/.test(image.format) &&
      image.data.length < 5e6
    )
      art = URL.createObjectURL(new Blob([image.data], { type: image.format }));
  } catch {
    /* Playable files may have no usable tags. */
  }
  const stem = file.name.replace(/\.[^.]+$/, "").replace(/^\d+\s+-\s+/, "");
  const parts = stem.split(/\s+[-–—]\s+/);
  const text = (value) =>
    String(value || "")
      .trim()
      .slice(0, 180);
  return {
    id,
    url,
    duration,
    art,

    plays: 0,
    title:
      text(
        tags.title || (parts.length > 1 ? parts.slice(1).join(" - ") : stem),
      ) || "Untitled",
    artist: text(tags.artist || (parts.length > 1 ? parts[0] : "")),
    album: text(tags.album),
    genre: text(tags.genre?.[0]),
  };
}
