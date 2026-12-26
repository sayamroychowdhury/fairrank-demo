// Keep the demo offline after page load. Bundle every audio parser locally.
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const notices = [];
for (const [dir, pkg] of Object.entries(lock.packages)) {
  if (!dir || pkg.dev) continue;
  const license = readdirSync(dir).find((name) =>
    /^license(\.txt)?$/i.test(name),
  );
  if (!license) throw Error("License missing for " + dir);
  notices.push(
    dir.replace("node_modules/", "") +
      " " +
      pkg.version +
      "\n" +
      readFileSync(dir + "/" + license, "utf8").trim(),
  );
}
writeFileSync(
  "player/NOTICES.txt",
  notices
    .join("\n\n")
    .replaceAll("\r\n", "\n")
    .replace(/[ \t]+$/gm, "") + "\n",
);
await build({
  stdin: {
    contents: "export { parseBlob, selectCover } from 'music-metadata'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  outfile: "player/tags.js",
  banner: { js: "/*! Audio metadata parser licenses in NOTICES.txt */" },
});
