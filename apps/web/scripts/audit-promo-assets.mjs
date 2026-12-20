// Local evidence snapshot for docs/70-ops/promo-asset-register.md.
// Checks file identity and lineage only. Never grants publication rights.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "../../..");
const web = "apps/web";
const pub = web + "/public";
const fonts = pub + "/fonts/aether-serif";
const require = createRequire(import.meta.url);
const rows = new Map();
const problems = [];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const read = file => readFileSync(path.join(root, file));
const json = file => JSON.parse(read(file).toString("utf8"));
const list = dir => readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
  .sort();

function record(file, group, extra = {}) {
  const bytes = read(file);
  const row = { group, file, bytes: bytes.length, sha256: sha256(bytes), ...extra };
  if (!row.bytes) problems.push("Empty: " + file);
  if (rows.has(file)) problems.push("Duplicate: " + file);
  rows.set(file, row);
  return row;
}

const deckFile = "data/decks/rider-waite-smith.json";
const manifestFile = "data/decks/card-asset-manifest.json";
const deck = json(deckFile);
const manifest = json(manifestFile);
if (new Set(deck.map(card => card.id)).size !== 78 || deck.length !== 78 || manifest.entries.length !== 79) {
  problems.push("Expected 78 distinct cards + one back");
}
const cards = [...deck, { id: "card-back", imageUrl: "/cardsV2/back.png" }];
for (const card of cards) {
  const entry = manifest.entries.find(item => item.assetId === card.id);
  if (!/^\/cardsV2\/[\w-]+\.png$/.test(card.imageUrl) || entry?.imageUrl !== card.imageUrl) {
    problems.push("Manifest URL: " + card.id);
    continue;
  }
  const source = pub + card.imageUrl;
  const png = record(source, card.id === "card-back" ? "A2" : "A1", {
    assetId: card.id, sourceKind: entry.sourceKind, batch: manifest.generatedAt,
  });
  const { width, height } = await sharp(path.join(root, source)).metadata();
  Object.assign(png, { width, height });
  if (png.sha256 !== entry.sha256 || width !== entry.width || height !== entry.height) {
    problems.push("Manifest bytes or dimensions: " + source);
  }
  if (card.id === "card-back") continue;
  // Same transforms as scripts/generate-thumbnails.mjs, in memory only.
  for (const [kind, w, h, quality] of [["thumbs", 120, 204, 70], ["reveal", 384, 653, 76]]) {
    const url = "/cardsV2/" + kind + "/" + path.basename(source, ".png") + ".webp";
    if (kind === "thumbs" && url !== card.thumbnailUrl) problems.push("Thumbnail URL: " + card.id);
    const derived = record(pub + url, "A3", { assetId: card.id, source });
    const expected = await sharp(path.join(root, source))
      .resize(w, h, { fit: "cover" }).webp({ quality }).toBuffer();
    derived.matchesRecipe = sha256(expected) === derived.sha256;
    if (!derived.matchesRecipe) problems.push("Check WebP recipe or encoder: " + url);
  }
}

function packageDir(name) {
  let dir = path.dirname(require.resolve(name));
  while (!existsSync(path.join(dir, "package.json"))) {
    if (dir === path.dirname(dir)) throw new Error("Package not found: " + name);
    dir = path.dirname(dir);
  }
  return path.relative(root, dir).split(path.sep).join("/");
}

const fontPkg = packageDir("@chinese-fonts/syst/package.json");
const iconPkg = packageDir("lucide-react");
for (const [pkg, group] of [[fontPkg, "F2"], [iconPkg, "I1"]]) {
  const { name, version, license } = json(pkg + "/package.json");
  record(pkg + "/LICENSE", group, { name, version, license });
}
const sourceDir = fontPkg + "/dist/SourceHanSerifCN";
const embed = fonts + "/aether-serif-share-embed.css";
const embedded = [...read(embed).toString().matchAll(/data:font\/woff2;base64,([\w+/=]+)/g)]
  .map(match => sha256(Buffer.from(match[1], "base64")));
const remaining = new Set(embedded);
for (const source of list(sourceDir).filter(file => file.endsWith(".woff2"))) {
  const file = fonts + "/" + path.basename(source);
  const font = record(file, "F2", { source });
  font.inShareEmbed = remaining.delete(font.sha256);
  if (font.sha256 !== sha256(read(source))) problems.push("Font differs: " + file);
}
if (remaining.size || !embedded.length) problems.push("Missing or unknown embedded fonts");
record(embed, "F2", { embeddedFonts: embedded.length });
record(fonts + "/aether-serif.css", "F2", { source: sourceDir + "/result.css" });
record(fonts + "/aether-serif.meta.json", "F2");
record(pub + "/fonts/README.md", "F2");
record(pub + "/preview.jpg", "A4", { inputs: ["A2", "F1", "F2", "B1", "B2",
  pub + "/cardsV2/reveal/major_19_sun.webp", pub + "/cardsV2/reveal/major_9_hermit.webp"] });
record(web + "/src/app/favicon.ico", "B2");
for (const file of list(pub)) {
  if (rows.has(file)) continue;
  const url = file.slice(pub.length);
  if (url.startsWith("/cards/")) record(file, "X1");
  else if (["/home/ritual_cover.png", "/home/journey_cover.png"].includes(url)) record(file, "X2");
  else if (/^\/(file|globe|next|vercel|window)\.svg$/.test(url)) record(file, "X3");
  else {
    record(file, "UNREVIEWED");
    problems.push("Unclassified: " + file);
  }
}

record(web + "/src/app/globals.css", "F1");
record(web + "/src/lib/brand.ts", "B1");
record(web + "/src/components/home/IntroCover.tsx", "B2");
record(web + "/src/components/share/ReadingShareCard.tsx", "A5");
for (const file of ["components/ui/LegacyIcon.tsx", "app/admin/page.tsx"]) {
  const icons = record(web + "/src/" + file, "I1");
  const names = read(icons.file).toString().match(/import\s*{([^{}]+)}\s*from "lucide-react"/)?.[1];
  if (!names) problems.push("Check icon imports: " + file);
  icons.symbols = names?.split(",").map(name => name.trim()).filter(name => /^[A-Z]/.test(name));
}
record(manifestFile, "A1");
record(deckFile, "T1");
record(web + "/src/lib/quickAnalysis.ts", "T1");
for (const file of [...list("data/spreads"), ...list(web + "/src/lib/quick-analysis")]) record(file, "T1");
record("knowledge/AGENTS.md", "T2");
for (const file of list("knowledge/wiki").filter(file => file.endsWith(".md"))) {
  const sources = read(file).toString().match(/^sources:\s*\[([^\]]*)\]/m)?.[1] ?? "";
  record(file, "T2", { sourceIds: sources.match(/[A-Z0-9]+/g) ?? [] });
}

const report = {
  register: "docs/70-ops/promo-asset-register.md",
  scope: "Local file evidence only. No release or advertising clearance.",
  sharp: sharp.versions.sharp, webp: sharp.versions.webp, problems,
  files: [...rows.values()].sort((a, b) => a.file.localeCompare(b.file, "en")),
};
const content = JSON.stringify(report, null, 2) + "\n";
const output = "scratch/sprint3/rights/assets-" + sha256(content).slice(0, 16) + ".json";
const target = path.join(root, output);
mkdirSync(path.dirname(target), { recursive: true });
if (!existsSync(target)) writeFileSync(target, content, { flag: "wx" });
if (read(output).toString() !== content) throw new Error("Snapshot conflict: " + output);
console.log(output, rows.size, "files,", problems.length, "file check issues");
if (problems.length) {
  console.error(problems.slice(0, 10));
  process.exitCode = 1;
}
