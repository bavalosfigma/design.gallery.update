// Writes small WebP copies of every image shown on the canvas to public/thumbs/.
// Full-size originals stay in place for the lightbox.
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { THUMB_MAX, thumbPath } from "../js/thumb-path.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");

const readJson = async (file) => JSON.parse(await readFile(path.join(root, file), "utf8"));
const site = await readJson("content/site.json");
const team = await readJson("content/team.json");

const sources = new Set(
  [
    ...site.grid.map((item) => item.image),
    ...team.map((item) => item.image),
    ...Object.values(site.contributors ?? {}).map((person) => person.avatar),
  ].filter(Boolean)
);

async function mtime(file) {
  try {
    return (await stat(file)).mtimeMs;
  } catch {
    return 0;
  }
}

let made = 0;
let missing = 0;
await Promise.all(
  [...sources].map(async (source) => {
    const input = path.join(publicDir, source);
    const output = path.join(publicDir, thumbPath(source));
    const sourceTime = await mtime(input);
    if (!sourceTime) {
      missing += 1;
      return;
    }
    if ((await mtime(output)) >= sourceTime) return;
    await mkdir(path.dirname(output), { recursive: true });
    await sharp(input, { animated: /\.(gif|webp)$/i.test(source) })
      .rotate()
      .resize({ width: THUMB_MAX, height: THUMB_MAX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(output);
    made += 1;
  })
);

console.log(`thumbs: ${made} written, ${sources.size - made - missing} up to date${missing ? `, ${missing} sources missing` : ""}`);
