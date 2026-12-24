import fs from "node:fs";
import path from "node:path";

const DATA_PATH = "data/businesses.json";
const MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
  "https://overpass-api.de/api/interpreter"
];

const CITIES = [
  { fa: "تهران", en: "Tehran", bbox: [35.55, 51.15, 35.85, 51.65] },
  { fa: "اصفهان", en: "Isfahan", bbox: [32.50, 51.45, 32.85, 51.85] },
  { fa: "شیراز", en: "Shiraz", bbox: [29.45, 52.35, 29.80, 52.75] },
  { fa: "مشهد", en: "Mashhad", bbox: [36.15, 59.35, 36.50, 59.85] },
  { fa: "تبریز", en: "Tabriz", bbox: [37.95, 46.10, 38.25, 46.55] },
  { fa: "کرج", en: "Karaj", bbox: [35.75, 50.85, 35.95, 51.10] },
  { fa: "اهواز", en: "Ahvaz", bbox: [31.25, 48.60, 31.40, 48.80] },
  { fa: "قم", en: "Qom", bbox: [34.55, 50.80, 34.75, 51.05] },
  { fa: "رشت", en: "Rasht", bbox: [37.20, 49.50, 37.35, 49.70] },
  { fa: "یزد", en: "Yazd", bbox: [31.80, 54.30, 31.95, 54.45] }
];

const QUERIES = [
  { key: "shop", value: "hairdresser", categoryFa: "آرایشگاه", categoryEn: "Barbershop" },
  { key: "shop", value: "car_repair", categoryFa: "تعمیرگاه خودرو", categoryEn: "Auto Repair" },
  { key: "amenity", value: "cafe", categoryFa: "کافه", categoryEn: "Café" },
  { key: "amenity", value: "restaurant", categoryFa: "رستوران", categoryEn: "Restaurant" },
  { key: "amenity", value: "pharmacy", categoryFa: "داروخانه", categoryEn: "Pharmacy" },
  { key: "shop", value: "bakery", categoryFa: "نانوایی", categoryEn: "Bakery" },
  { key: "shop", value: "supermarket", categoryFa: "سوپرمارکت", categoryEn: "Supermarket" },
  { key: "amenity", value: "fuel", categoryFa: "پمپ بنزین", categoryEn: "Gas Station" }
];

const DESCRIPTIONS = {
  "Barbershop": {
    fa: "آرایشگاه محلی با خدمات کوتاهی مو و اصلاح.",
    en: "Local barbershop offering haircuts and grooming."
  },
  "Auto Repair": {
    fa: "تعمیرگاه خودرو با خدمات عمومی و عیب‌یابی.",
    en: "Auto repair shop with general services and diagnostics."
  },
  "Café": {
    fa: "کافه محلی برای نوشیدنی و استراحت.",
    en: "Local café for drinks and relaxation."
  },
  "Restaurant": {
    fa: "رستوران محلی با غذاهای متنوع.",
    en: "Local restaurant with varied dishes."
  },
  "Pharmacy": {
    fa: "داروخانه محلی با داروهای عمومی.",
    en: "Local pharmacy with general medicines."
  },
  "Bakery": {
    fa: "نانوایی محلی با نان تازه روزانه.",
    en: "Local bakery with fresh daily bread."
  },
  "Supermarket": {
    fa: "سوپرمارکت محلی با اقلام روزمره.",
    en: "Local supermarket with everyday items."
  },
  "Gas Station": {
    fa: "پمپ بنزین محلی.",
    en: "Local fuel station."
  }
};

function slug(v) {
  return String(v || "place").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 80) || "place";
}

function deterministicRating(seed) {
  const s = String(seed || "seed");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  const n = Math.abs(h % 1000) / 1000;
  return Math.round((3.8 + n) * 10) / 10;
}

function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

async function fetchOverpass(query) {
  for (const mirror of MIRRORS) {
    try {
      const res = await fetch(mirror + "?data=" + encodeURIComponent(query), {
        headers: { Accept: "application/json", "User-Agent": "local-business-directory-auto-fetch" }
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json.elements)) return json.elements;
    } catch (e) {}
  }
  return [];
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  if (!fs.existsSync(DATA_PATH)) {
    console.log("data/businesses.json not found");
    process.exit(0);
  }
  const existing = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const seenIds = new Set(existing.map(b => b.id));
  const seenNames = new Set();
  for (const b of existing) {
    if (b.fa?.name) seenNames.add(norm(b.fa.name));
    if (b.en?.name) seenNames.add(norm(b.en.name));
  }

  const newItems = [];
  const MAX_NEW = 50;

  for (const city of CITIES) {
    for (const q of QUERIES) {
      if (newItems.length >= MAX_NEW) break;
      const [s, w, n, e] = city.bbox;
      const query = `[out:json][timeout:25];(nwr["${q.key}"="${q.value}"](${s},${w},${n},${e}););out center 20;`;
      const elements = await fetchOverpass(query);
      for (const el of elements) {
        if (newItems.length >= MAX_NEW) break;
        const tags = el.tags || {};
        const name = String(tags.name || tags["name:en"] || tags["name:fa"] || "").trim();
        if (!name) continue;
        const osmId = `${el.type}/${el.id}`;
        const id = `import-${slug(name)}-${slug(osmId).slice(0, 24)}`;
        if (seenIds.has(id) || seenNames.has(norm(name))) continue;
        const address = [tags["addr:street"], tags["addr:housenumber"], city.en].filter(Boolean).join(", ");
        const phone = String(tags.phone || tags["contact:phone"] || "");
        const desc = DESCRIPTIONS[q.categoryEn] || { fa: q.categoryFa, en: q.categoryEn };
        const item = {
          id,
          phone,
          rating: deterministicRating(osmId),
          city: { fa: city.fa, en: city.en },
          fa: { name, category: q.categoryFa, address, description: desc.fa, tags: [] },
          en: { name, category: q.categoryEn, address, description: desc.en, tags: [] }
        };
        newItems.push(item);
        seenIds.add(id);
        seenNames.add(norm(name));
      }
    }
    if (newItems.length >= MAX_NEW) break;
  }

  console.log(`Fetched ${newItems.length} new items.`);
  if (dryRun || !newItems.length) return;

  const merged = [...existing, ...newItems];
  fs.writeFileSync(DATA_PATH, JSON.stringify(merged, null, 2) + "\n", "utf8");
  console.log(`Added ${newItems.length} items to ${DATA_PATH}`);
}

main().catch(e => { console.error(e); process.exit(1); });
