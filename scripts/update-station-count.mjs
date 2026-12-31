// Fetches working station count (stations - stations_broken) from Radio Browser
// and updates the static snapshot + SEO/manifest/lite fallback files.
import { readFileSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const dryRun = process.argv.includes("--dry-run");

const MIRRORS = [
  "https://all.api.radio-browser.info",
  "https://de1.api.radio-browser.info",
  "https://fr1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://at1.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
];

const MIN_SANE = 10_000;
const MAX_SANE = 10_000_000;

function fmtSpace(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
function fmtComma(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

async function fetchStats() {
  for (const mirror of MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${mirror}/json/stats`, {
        headers: { "User-Agent": "RadioSphere-Updater/1.0" },
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const data = await res.json();
      const total = Number(data?.stations);
      const broken = Number(data?.stations_broken ?? 0);
      const working = Math.round(total - broken);
      if (
        Number.isFinite(total) &&
        Number.isFinite(broken) &&
        broken >= 0 &&
        working >= MIN_SANE &&
        working <= MAX_SANE
      ) {
        return { total: Math.round(total), broken: Math.round(broken), working, mirror };
      }
    } catch {
      // Try next mirror
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function replaceFile(relPath, transform) {
  const full = resolve(root, relPath);
  const before = readFileSync(full, "utf8");
  const after = transform(before);
  if (before === after) return false;
  if (!dryRun) writeFileSync(full, after, "utf8");
  console.log(`${dryRun ? "[dry-run] would update" : "✓ Updated"} ${relPath}`);
  return true;
}

const stats = await fetchStats();
if (!stats) {
  console.warn("⚠ Radio Browser stats unreachable — keeping existing snapshot.");
  process.exit(0);
}

console.log(
  `Radio Browser (${stats.mirror}): ${stats.working} working stations (${stats.total} total - ${stats.broken} broken)`
);

const frNum = fmtSpace(stats.working);
const enNum = fmtComma(stats.working);
const statsJsonPath = resolve(root, "src/data/stationStats.json");
const existing = JSON.parse(readFileSync(statsJsonPath, "utf8"));

if (existing.workingStations === stats.working) {
  console.log("Working station count unchanged — nothing to update.");
  process.exit(0);
}

replaceFile("src/data/stationStats.json", () =>
  JSON.stringify(
    {
      workingStations: stats.working,
      totalStations: stats.total,
      brokenStations: stats.broken,
      updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    },
    null,
    2
  ) + "\n"
);

replaceFile("index.html", (html) =>
  html
    .replace(/(Écoutez )[\d\s\u00a0\u202f]+(?:\+)?( radios gratuites)/g, `$1${frNum}$2`)
    .replace(/(Free radio streaming app with )[\d,]+(?:\+)?( stations worldwide)/g, `$1${enNum}$2`)
);

replaceFile("public/manifest.json", (json) =>
  json
    .replace(/(Écoutez )[\d\s\u00a0\u202f]+(?:\+)?( stations radio gratuites)/g, `$1${frNum}$2`)
    .replace(/(recherche et lecture de )(?:plus de )?[\d\s\u00a0\u202f]+(?:\+)?( radios gratuites)/g, `$1${frNum}$2`)
);

replaceFile("public/lite.html", (html) =>
  html.replace(/(var DEFAULT_STATIONS = )\d+(;)/, `$1${stats.working}$2`)
);