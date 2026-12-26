#!/usr/bin/env node
/**
 * fetch-provinces-osm.mjs
 * Fetches every OSM business for Iranian provinces (admin_level=4, ISO3166-2 IR-XX)
 * into one JSON file per province: data/provinces/IR-XX.json
 *
 * Usage:
 *   node scripts/fetch-provinces-osm.mjs --provinces=all
 *   node scripts/fetch-provinces-osm.mjs --provinces=IR-23,IR-10
 *   node scripts/fetch-provinces-osm.mjs --provinces=IR-23 --delay=800 --max=0
 * Options: --provinces=<all|IR-XX,...>  --delay=<ms>  --max=<per-province cap, 0 = no cap>
 * Exit codes: 0 ok, 1 invalid province input / fatal error, 2 some province failed.
 *
 * Existing province files are merged (dedupe by OSM type/id), never truncated.
 * Existing records (including hand-edited or LLM-generated descriptions) are kept as-is;
 * only OSM ids that are not on disk yet are added. Each record stores lat/lng for the
 * map view; records saved before lat/lng existed get their coordinates filled in once
 * (nothing else on them changes).
 *
 * Automatic rotation (used by the scheduled workflow):
 *   node scripts/fetch-provinces-osm.mjs --provinces=auto --batch=5 --delay=5000 \
 *        --state=data/provinces/fetch-state.json --report=/tmp/osm-fetch-report.md \
 *        --summary-json=/tmp/osm-fetch-summary.json --tolerant=1
 * Options: --provinces=<all|auto|IR-XX,...>  --batch=<n>  --state=<path>
 *          --min-interval-hours=<n>  --tolerant=1  --report=<path>  --summary-json=<path>
 *          --list-only=1  --delay=<ms>  --max=<per-province cap, 0 = no cap>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(HERE, "..", "data", "provinces");
const REGIONS_FILE = path.join(OUT_DIR, "regions.json");
const INDEX_FILE = path.join(OUT_DIR, "index.json");

const MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://z.overpass-api.de/api/interpreter"
];
// The mirror that answered last is tried first (round-robin on failures only).
let mirrorCursor = 0;
const UA = "zeitounli-local-business-directory/1.0 (province batch fetch)";

const CATEGORIES = [
  ["shop", "bakery", "Bakery", "نانوایی", "نان تازه روزانه", "fresh bread daily"],
  ["shop", "butcher", "Butcher", "قصابی", "گوشت تازه محلی", "fresh local meat"],
  ["shop", "greengrocer", "Fruits & Vegetables", "میوه و سبزی‌فروشی", "میوه و سبزی تازه", "fresh produce"],
  ["shop", "supermarket", "Supermarket", "سوپرمارکت", "خرید روزانه خانواده", "daily household shopping"],
  ["shop", "convenience", "Grocery Store", "خواربار فروشی", "خریدهای سریع محله", "quick neighborhood errands"],
  ["amenity", "pharmacy", "Pharmacy", "داروخانه", "دارو و اقلام بهداشتی", "medicines and health items"],
  ["amenity", "cafe", "Café", "کافه", "قهوه و نوشیدنی گرم", "coffee and hot drinks"],
  ["amenity", "restaurant", "Restaurant", "رستوران", "غذای خانگی و محلی", "local and homemade food"],
  ["shop", "hairdresser", "Barbershop", "آرایشگاه مردانه", "کوتاهی مو و اصلاح", "haircuts and grooming"],
  ["shop", "car_repair", "Auto Repair", "تعمیرگاه خودرو", "سرویس و تعمیر خودرو", "car service and repair"],
  ["amenity", "fuel", "Gas Station", "پمپ بنزین", "سوخت‌گیری در مسیر", "fuel on the road"],
  ["shop", "clothes", "Clothing", "پوشاک", "لباس و پوشاک روز", "everyday clothing"],
  ["shop", "shoes", "Shoe Store", "کفش فروشی", "کفش و صندل", "shoes and sandals"],
  ["shop", "mobile_phone", "Mobile Shop", "موبایل فروشی", "گوشی و لوازم جانبی", "phones and accessories"],
  ["amenity", "bank", "Banking", "خدمات بانکی", "خدمات شعبه بانک", "branch banking services"],
  ["tourism", "hotel", "Hotel", "هتل", "اقامت و اقامتگاه", "stays and lodging"],
  ["amenity", "hospital", "Hospital", "بیمارستان", "خدمات درمانی شبانه‌روزی", "round-the-clock medical care"],
  ["amenity", "school", "School", "دبستان / دبیرستان", "آموزش عمومی", "general education"],
  ["shop", "florist", "Flower Shop", "گل فروشی", "گل و گیاه آپارتمانی", "flowers and houseplants"],
  ["shop", "books", "Bookstore", "کتاب فروشی", "کتاب و لوازم‌التحریر", "books and stationery"],
  ["shop", "electronics", "Electronics", "لوازم برقی", "لوازم برقی و صوتی تصویری", "appliances and electronics"],
  ["shop", "furniture", "Furniture", "مبلمان و دکوراسیون", "مبلمان و دکوراسیون خانه", "home furniture and decor"],
  ["shop", "jewelry", "Jewelry", "طلا و جواهر", "طلا، نقره و جواهرات", "gold, silver and jewelry"],
  ["shop", "optician", "Optical Store", "عینک فروشی", "عینک و بینایی‌سنجی", "eyewear and vision tests"],
  ["shop", "cosmetics", "Cosmetics", "لوازم آرایشی و بهداشتی", "محصولات آرایشی و بهداشتی", "beauty and personal care"],
  ["shop", "car", "Car Dealership", "نمایشگاه خودرو", "خرید و فروش خودرو", "car sales"],
  ["shop", "car_parts", "Auto Parts", "لوازم یدکی خودرو", "قطعات یدکی خودرو", "spare car parts"],
  ["shop", "tyres", "Tire Shop", "لاستیک فروشی", "لاستیک و خدمات آن", "tires and fitting"],
  ["shop", "dry_cleaning", "Dry Cleaner", "خشکشویی", "خشک‌شویی و شست‌وشوی لباس", "dry cleaning"],
  ["shop", "laundry", "Laundry", "لباسشویی", "شست‌وشوی لباس", "laundry service"],
  ["shop", "tailor", "Tailor", "خیاطی", "دوخت و تعمیر لباس", "tailoring and alterations"],
  ["shop", "travel_agency", "Travel Agency", "آژانس مسافرتی", "بلیط و تور مسافرتی", "tickets and tours"],
  ["shop", "estate_agent", "Real Estate", "مشاور املاک", "خرید، فروش و اجاره ملک", "property sales and rentals"],
  ["shop", "copyshop", "Printing", "چاپ و تبلیغات", "چاپ، کپی و تبلیغات", "printing and copying"],
  ["shop", "photo", "Photography", "عکاسی", "عکاسی و چاپ عکس", "photography and photo prints"],
  ["shop", "sports", "Sports Equipment", "لوازم ورزشی", "لوازم و پوشاک ورزشی", "sportswear and equipment"],
  ["shop", "toys", "Toy Store", "اسباب‌بازی", "اسباب‌بازی و بازی فکری", "toys and games"],
  ["shop", "stationery", "Stationery", "لوازم‌التحریر", "لوازم‌التحریر و اداری", "stationery and office supplies"],
  ["shop", "pet", "Veterinary", "دامپزشکی", "لوازم حیوانات خانگی", "pet supplies"],
  ["amenity", "dentist", "Dentist", "دندانپزشکی", "درمان و مراقبت دندان", "dental care"],
  ["amenity", "doctors", "Doctor", "پزشک عمومی", "ویزیت و درمان", "checkups and treatment"],
  ["amenity", "veterinary", "Veterinary", "دامپزشکی", "درمان دام و حیوانات خانگی", "animal care"],
  ["leisure", "fitness_centre", "Gym", "باشگاه بدنسازی", "تمرین و تناسب اندام", "training and fitness"],
  ["leisure", "swimming_pool", "Swimming Pool", "استخر", "شنای تفریحی و ورزشی", "recreational and sport swimming"],
  ["amenity", "cinema", "Cinema", "سینما", "نمایش فیلم", "film screenings"],
  ["amenity", "library", "Bookstore", "کتابخانه", "کتاب و مطالعه", "books and reading"]
].map(([key, value, app, fa, blurbFa, blurbEn]) => ({ key, value, app, fa, blurbFa, blurbEn }));

const CATEGORY_BY_OSM = new Map(CATEGORIES.map((c) => [`${c.key}=${c.value}`, c]));
const SELECTORS = {
  shop: CATEGORIES.filter((c) => c.key === "shop").map((c) => c.value),
  amenity: CATEGORIES.filter((c) => c.key === "amenity").map((c) => c.value),
  leisure: CATEGORIES.filter((c) => c.key === "leisure").map((c) => c.value),
  tourism: CATEGORIES.filter((c) => c.key === "tourism").map((c) => c.value)
};

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? "1" : m[2]] : [a, "1"];
}));
const DELAY = Math.max(0, Number(args.delay || 800));
const MAX_NEW = Math.max(0, Number(args.max || 0));
const STATE_FILE = args.state || path.join(OUT_DIR, "fetch-state.json");
const STATE_SCHEMA = 1;
const MIN_INTERVAL_HOURS = Math.max(0, Number(args["min-interval-hours"] || 12));
const MIN_INTERVAL_MS = MIN_INTERVAL_HOURS * 3600 * 1000;
const BATCH_SIZE = Math.max(1, Math.floor(Number(args.batch || 5)));
const TOLERANT = args.tolerant === "1";
const LIST_ONLY = args["list-only"] === "1";
const REPORT_FILE = args.report || "";
const SUMMARY_JSON = args["summary-json"] || "";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (v) => String(v || "place").toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "place";
const faDigits = (v) => String(v).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const round6 = (v) => Math.round(Number(v) * 1e6) / 1e6;

async function overpassOnce(query, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (let i = 0; i < MIRRORS.length; i++) {
    const remaining = deadline - Date.now();
    if (remaining < 2000) break;
    const index = (mirrorCursor + i) % MIRRORS.length;
    const mirror = MIRRORS[index];
    const label = mirror.replace(/^https:\/\//, "").replace(/\/api\/interpreter$/, "");
    try {
      const res = await fetch(mirror, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(Math.min(remaining, 90000))
      });
      if (res.status === 429 || res.status === 504 || res.status === 502 || res.status === 503) {
        const retryAfter = Number(res.headers.get("retry-after")) || 0;
        console.warn(`    ${label} -> HTTP ${res.status}`);
        await res.arrayBuffer().catch(() => {});
        mirrorCursor = (index + 1) % MIRRORS.length;
        await sleep(Math.max(3000, Math.min(retryAfter * 1000 || 0, 20000)));
        continue;
      }
      if (!res.ok) { console.warn(`    ${label} -> HTTP ${res.status}`); await res.arrayBuffer().catch(() => {}); continue; }
      const json = await res.json();
      if (json && Array.isArray(json.elements)) { mirrorCursor = index; return json.elements; }
      console.warn(`    ${label} -> unexpected payload`);
    } catch (error) {
      const cause = error.cause ? ` (${error.cause.code || error.cause.message || error.cause.name})` : "";
      console.warn(`    ${label} -> ${error.name === "TimeoutError" ? "timeout" : error.message}${cause}`);
      mirrorCursor = (index + 1) % MIRRORS.length;
    }
  }
  return null;
}

/** Overpass with exponential back-off between full retry passes. */
async function overpass(query, timeoutMs) {
  const pauses = [10000, 30000, 60000];
  for (let attempt = 0; attempt <= pauses.length; attempt++) {
    const elements = await overpassOnce(query, timeoutMs);
    if (elements) return elements;
    if (attempt < pauses.length) {
      console.warn(`    pass ${attempt + 1} failed; waiting ${pauses[attempt] / 1000}s before retrying...`);
      await sleep(pauses[attempt]);
    }
  }
  return null;
}

async function loadRegions(refresh) {
  if (!refresh && fs.existsSync(REGIONS_FILE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(REGIONS_FILE, "utf8"));
      if (Array.isArray(cached) && cached.length === 31) return cached;
    } catch { /* refetch below */ }
  }
  console.log("Fetching Iran province relations (admin_level=4, ISO3166-2 IR-*)...");
  const query = `[out:json][timeout:120];
rel["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"~"^IR-"];out tags bb;`;
  const elements = await overpass(query, 120000);
  if (!elements) throw new Error("Could not fetch province relations from Overpass");
  const regions = elements
    .filter((el) => el.type === "relation" && el.tags && /^IR-\d\d$/.test(el.tags["ISO3166-2"] || ""))
    .map((el) => {
      const t = el.tags;
      const code = t["ISO3166-2"];
      const faName = clean(t["name:fa"] || t.name || t["name:en"]).replace(/^استان\s+/, "");
      const enName = clean(t["name:en"] || t.name);
      const b = el.bounds;
      return {
        code, relId: el.id, fa: faName, en: enName, slug: slugify(enName),
        bbox: b ? [b.minlat, b.minlon, b.maxlat, b.maxlon] : null
      };
    })
    .filter((r) => r.bbox)
    .sort((a, b) => a.code.localeCompare(b.code));
  if (regions.length !== 31) throw new Error(`Expected 31 provinces, got ${regions.length}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(REGIONS_FILE, JSON.stringify(regions, null, 2) + "\n");
  console.log(`Saved ${regions.length} regions to data/provinces/regions.json`);
  return regions;
}

function regionSelectors(regionFilter) {
  return Object.entries(SELECTORS).map(([key, values]) =>
    `nwr["${key}"~"^(${values.join("|")})$"]${regionFilter};`
  ).join("\n  ");
}

/** Fetch a province area, splitting into bbox tiles when Overpass times out. */
async function fetchBusinessElements(region, tile, depth) {
  const bbox = tile || region.bbox;
  const boxFilter = `(area.p)(${bbox[0].toFixed(4)},${bbox[1].toFixed(4)},${bbox[2].toFixed(4)},${bbox[3].toFixed(4)})`;
  const query = `[out:json][timeout:180];
area(${3600000000 + region.relId})->.p;
(
  ${regionSelectors(boxFilter)}
);
out center;`;
  const elements = await overpass(query, 120000);
  if (elements) return elements;
  if (depth >= 2) {
    console.warn(`    tile failed at max depth: ${JSON.stringify(bbox)}`);
    return null;
  }
  const [s, w, n, e] = bbox;
  const midLat = (s + n) / 2, midLon = (w + e) / 2;
  const quarters = [
    [s, w, midLat, midLon], [s, midLon, midLat, e],
    [midLat, w, n, midLon], [midLat, midLon, n, e]
  ];
  let out = [];
  for (const q of quarters) {
    await sleep(DELAY);
    const part = await fetchBusinessElements(region, q, depth + 1);
    if (!part) return null;
    out = out.concat(part);
  }
  return out;
}

async function fetchSettlementsIn(region, tile, depth) {
  const bbox = tile || region.bbox;
  const boxFilter = `(area.p)(${bbox[0].toFixed(4)},${bbox[1].toFixed(4)},${bbox[2].toFixed(4)},${bbox[3].toFixed(4)})`;
  const query = `[out:json][timeout:120];
area(${3600000000 + region.relId})->.p;
nwr["place"~"^(city|town|village|hamlet)$"]${boxFilter};
out center;`;
  const elements = await overpass(query, 90000);
  if (elements) return elements;
  if (depth >= 2) return null;
  const [s, w, n, e] = bbox;
  const midLat = (s + n) / 2, midLon = (w + e) / 2;
  const quarters = [
    [s, w, midLat, midLon], [s, midLon, midLat, e],
    [midLat, w, n, midLon], [midLat, midLon, n, e]
  ];
  let out = [];
  for (const q of quarters) {
    await sleep(DELAY);
    const part = await fetchSettlementsIn(region, q, depth + 1);
    if (!part) return null;
    out = out.concat(part);
  }
  return out;
}

async function fetchSettlements(region) {
  const elements = await fetchSettlementsIn(region, null, 0);
  if (!elements) return null;
  const seen = new Set();
  return elements.map((el) => {
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const t = el.tags || {};
    const lat = el.lat != null ? el.lat : el.center && el.center.lat;
    const lon = el.lon != null ? el.lon : el.center && el.center.lon;
    if (lat == null || lon == null) return null;
    const fa = clean(t["name:fa"] || t.name || t["name:en"]);
    const en = clean(t["name:en"] || t["name:fa"] || t.name);
    if (!fa) return null;
    return { lat, lon, fa, en: en || fa, place: t.place };
  }).filter(Boolean);
}

const PLACE_RANK = { city: 0, town: 1, village: 2, hamlet: 3 };

function nearestSettlements(lat, lon, settlements) {
  let best = null, bestD = Infinity, second = null, secondD = Infinity;
  const cos = Math.cos((lat * Math.PI) / 180);
  for (const s of settlements) {
    const dx = (s.lon - lon) * cos * 111.32;
    const dy = (s.lat - lat) * 110.57;
    const d = dx * dx + dy * dy;
    if (d < bestD) { second = best; secondD = bestD; best = s; bestD = d; }
    else if (d < secondD) { second = s; secondD = d; }
  }
  return best ? { best, distanceKm: Math.sqrt(bestD) } : null;
}

function deterministicRating(seed) {
  let hash = 0;
  const str = String(seed || "seed");
  for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  return Math.round((3.8 + (Math.abs(hash % 1000) / 1000) * 1.0) * 10) / 10;
}

function addressOf(tags, city, lang) {
  const street = clean(tags["addr:street"]);
  const number = clean(tags["addr:housenumber"]);
  const hood = clean(tags["addr:neighbourhood"] || tags["addr:suburb"]);
  const parts = [];
  const line = [street, number].filter(Boolean).join(lang === "fa" ? "، پلاک " : " ");
  if (line) parts.push(line);
  if (hood && hood !== street) parts.push(hood);
  parts.push(city);
  return parts.join(lang === "fa" ? "، " : ", ").slice(0, 400);
}

function osmKeyOfId(id) {
  const m = String(id || "").match(/-((?:node|way|relation)-\d+)$/);
  return m ? m[1] : null;
}

// Variant settlement spellings from OSM matched to the canonical bilingual names used by the directory.
const CITY_ALIASES = {
  "ahwaz": { fa: "اهواز", en: "Ahvaz" },
  "یزد": { fa: "یزد", en: "Yazd" },
  "yazd province": { fa: "یزد", en: "Yazd" }
};

function aliasKey(value) {
  return String(value || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\s]+/g, " ").trim().toLowerCase();
}

function canonicalCity(city) {
  const alias = CITY_ALIASES[aliasKey(city.en)] || CITY_ALIASES[aliasKey(city.fa)];
  return alias ? { fa: alias.fa, en: alias.en } : city;
}

function buildRecord(el, region, category, settlement) {
  const t = el.tags || {};
  const name = clean(t.name);
  if (!name) return null;
  const osmKey = `${el.type}-${el.id}`;
  const rawCity = settlement ? { fa: settlement.fa, en: settlement.en } : { fa: region.fa, en: region.en };
  const canonical = canonicalCity(rawCity);
  const cityFa = canonical.fa;
  const cityEn = canonical.en;
  const phone = clean(t.phone || t["contact:phone"] || t["contact:mobile"]);
  const id = `${region.code.toLowerCase()}-${slugify(name)}-${osmKey}`;
  const lat = el.lat != null ? el.lat : el.center && el.center.lat;
  const lon = el.lon != null ? el.lon : el.center && el.center.lon;
  const record = {
    id,
    phone: phone.slice(0, 60),
    rating: deterministicRating(osmKey),
    city: { fa: cityFa, en: cityEn },
    fa: {
      name: name.slice(0, 160),
      category: category.app,
      address: addressOf(t, cityFa, "fa"),
      description: `${category.fa} محلی در ${cityFa}؛ ${category.blurbFa}.`.slice(0, 300),
      tags: []
    },
    en: {
      name: (clean(t["name:en"]) || name).slice(0, 160),
      category: category.app,
      address: addressOf(t, cityEn, "en"),
      description: `Local ${category.app.toLowerCase()} in ${cityEn}; ${category.blurbEn}.`.slice(0, 300),
      tags: []
    }
  };
  // Coordinates power the map view (and let the Worker/normalizer keep them).
  if (lat != null && lon != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
    record.lat = round6(lat);
    record.lng = round6(lon);
  }
  return record;
}

function categoryOf(tags) {
  for (const key of ["shop", "amenity", "leisure", "tourism"]) {
    if (tags[key]) {
      const found = CATEGORY_BY_OSM.get(`${key}=${tags[key]}`);
      if (found) return found;
    }
  }
  return null;
}

function sortRecords(list) {
  return list.sort((a, b) =>
    a.city.en.localeCompare(b.city.en, "en") ||
    a.en.category.localeCompare(b.en.category, "en") ||
    a.fa.name.localeCompare(b.fa.name, "fa"));
}

// GitHub rejects REST blob requests above ~10 MB, so large provinces are written as
// additional part files: IR-XX.json, IR-XX.part2.json, IR-XX.part3.json, ...
const MAX_PART_BYTES = 4_000_000;

function provincePartName(code, part) {
  return part === 1 ? `${code}.json` : `${code}.part${part}.json`;
}

function provinceFilesOf(code) {
  if (!fs.existsSync(OUT_DIR)) return [];
  const pattern = new RegExp(`^${code}(?:\\.part(\\d+))?\\.json$`);
  const parts = [];
  for (const name of fs.readdirSync(OUT_DIR)) {
    const match = pattern.exec(name);
    if (!match) continue;
    parts.push({ part: match[1] ? Number(match[1]) : 1, name });
  }
  return parts.sort((a, b) => a.part - b.part).map((item) => item.name);
}

function writeProvince(code, list) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const previous = new Set(provinceFilesOf(code));
  const chunks = [];
  let current = [];
  let bytes = 0;
  for (const record of list) {
    const line = JSON.stringify(record);
    const size = Buffer.byteLength(line, "utf8") + 2;
    if (current.length && bytes + size > MAX_PART_BYTES) {
      chunks.push(current);
      current = [];
      bytes = 0;
    }
    current.push(line);
    bytes += size;
  }
  if (current.length) chunks.push(current);
  const written = [];
  chunks.forEach((lines, index) => {
    const name = provincePartName(code, index + 1);
    fs.writeFileSync(path.join(OUT_DIR, name), "[\n" + lines.join(",\n") + "\n]\n");
    written.push(name);
  });
  for (const name of previous) {
    if (!written.includes(name)) fs.rmSync(path.join(OUT_DIR, name), { force: true });
  }
  return written;
}

function readProvince(code) {
  const records = [];
  for (const name of provinceFilesOf(code)) {
    try {
      const list = JSON.parse(fs.readFileSync(path.join(OUT_DIR, name), "utf8"));
      if (Array.isArray(list)) records.push(...list);
    } catch { /* ignore a corrupt part and let the fetch rewrite it */ }
  }
  return records;
}

// ---- Rotation state -------------------------------------------------------
// data/provinces/fetch-state.json remembers when each province was last
// attempted / last succeeded so the scheduled workflow can fetch a small batch
// per run and come back to the stalest provinces first. A failed province keeps
// its old lastSuccess, so it is retried on the next run.
function readState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.provinces && typeof parsed.provinces === "object") {
      return { version: STATE_SCHEMA, updatedAt: parsed.updatedAt || null, provinces: parsed.provinces };
    }
  } catch { /* first run or unreadable: start from an empty state */ }
  return { version: STATE_SCHEMA, updatedAt: null, provinces: {} };
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n");
}

function stateOf(state, code) {
  return state.provinces[code] || {};
}

function selectBatch(regions, state, size) {
  const now = Date.now();
  const due = regions.filter((region) => {
    const entry = stateOf(state, region.code);
    if (!entry.lastAttempt) return true;
    const attempted = Date.parse(entry.lastAttempt);
    return !Number.isFinite(attempted) || now - attempted >= MIN_INTERVAL_MS;
  });
  // Stalest success first (never-succeeded provinces come first), then by code.
  due.sort((a, b) => {
    const sa = stateOf(state, a.code).lastSuccess || "";
    const sb = stateOf(state, b.code).lastSuccess || "";
    if (sa !== sb) return sa < sb ? -1 : 1;
    return a.code.localeCompare(b.code);
  });
  return { codes: due.slice(0, size).map((r) => r.code), due: due.length };
}

function nextDueAt(state, regions) {
  const times = [];
  for (const region of regions) {
    const entry = stateOf(state, region.code);
    if (!entry.lastAttempt) return null;
    const t = Date.parse(entry.lastAttempt);
    if (Number.isFinite(t)) times.push(t + MIN_INTERVAL_MS);
  }
  if (!times.length) return null;
  return new Date(Math.min(...times)).toISOString();
}

// ---- Run report -----------------------------------------------------------
function tehranStamp(iso) {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short"
    }).format(new Date(iso)) + " (تهران)";
  } catch { return iso; }
}

function writeOutputs(summary, reportMarkdown) {
  if (SUMMARY_JSON) {
    fs.mkdirSync(path.dirname(SUMMARY_JSON), { recursive: true });
    fs.writeFileSync(SUMMARY_JSON, JSON.stringify(summary, null, 2) + "\n");
  }
  if (REPORT_FILE) {
    fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
    fs.writeFileSync(REPORT_FILE, reportMarkdown);
  }
}

function renderReport(summary) {
  const lines = [];
  lines.push(`### واکشی خودکار OSM — ${summary.finishedAt} UTC (${summary.tehranTime})`);
  lines.push("");
  lines.push(`- حالت: ${summary.mode === "auto" ? `چرخشی (دستهٔ ${summary.batch} استانی، حداقل ${summary.minIntervalHours} ساعت بین دو تلاش برای یک استان)` : summary.mode}`);
  if (summary.skipped) {
    lines.push(`- نتیجه: استانی برای واکشی موعدش نرسیده بود؛ اجرای بعدی حدود ${summary.nextDueAt || "نامشخص"} UTC.`);
    return lines.join("\n") + "\n";
  }
  lines.push(`- استان‌ها (${summary.codes.length}): ${summary.codes.join(", ") || "—"}`);
  lines.push(`- رکورد جدید: +${summary.added} — مجموع بانک داده: ${summary.datasetTotal}`);
  if (summary.coordsFilled) lines.push(`- مختصات تکمیل‌شده برای رکوردهای قدیمی: ${summary.coordsFilled}`);
  lines.push(`- موفق: ${summary.okCount} | ناموفق: ${summary.failedCount}${summary.failedCount ? " (دفعهٔ بعد دوباره امتحان می‌شود)" : ""}`);
  lines.push(`- مدت اجرا: ${summary.elapsedSeconds} ثانیه`);
  if (summary.results.length) {
    lines.push("");
    lines.push("| استان | وضعیت | جدید | مختصات | مجموع | شهرها | توضیح |");
    lines.push("| --- | --- | ---: | ---: | ---: | ---: | --- |");
    for (const r of summary.results) {
      const name = r.fa ? `${r.code} — ${r.fa}` : r.code;
      if (r.ok) lines.push(`| ${name} | ✅ | +${r.added} | +${r.coordsFilled || 0} | ${r.total} | ${r.cities} | ${r.note || ""} |`);
      else lines.push(`| ${name} | ⚠️ ناموفق | — | — | — | — | ${r.error || "Overpass در دسترس نبود (احتمالاً 429/تایم‌اوت)"} |`);
    }
  }
  return lines.join("\n") + "\n";
}

function buildIndex(regions) {
  let total = 0;
  const provinces = [];
  for (const region of regions) {
    const files = provinceFilesOf(region.code);
    if (!files.length) continue;
    const list = readProvince(region.code);
    if (!list.length) continue;
    total += list.length;
    const cities = Array.from(new Set(list.map((b) => b.city.en))).sort();
    provinces.push({
      code: region.code, slug: region.slug, fa: region.fa, en: region.en,
      count: list.length, file: files[0], files, cities
    });
  }
  provinces.sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  const index = { updatedAt: new Date().toISOString(), total, provinces };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + "\n");
  return index;
}

async function fetchProvince(region) {
  const started = Date.now();
  console.log(`\n=== ${region.code} ${region.fa} (${region.en}) rel=${region.relId} ===`);
  const existing = readProvince(region.code);
  const existingByKey = new Map();
  for (const record of existing) {
    const key = osmKeyOfId(record.id);
    if (key) existingByKey.set(key, record);
  }
  const existingKeys = new Set(existingByKey.keys());
  console.log(`  existing records: ${existing.length}`);

  console.log("  settlements...");
  let settlements = await fetchSettlements(region);
  if (!settlements) { console.warn("  ! settlements fetch failed, using province name as city"); settlements = []; }
  console.log(`  settlements: ${settlements.length}`);
  await sleep(DELAY);

  console.log("  businesses...");
  const elements = await fetchBusinessElements(region, null, 0);
  if (!elements) { console.warn(`  ! business fetch FAILED for ${region.code}`); return { code: region.code, fa: region.fa, ok: false, error: "Overpass پاسخ نداد (429/تایم‌اوت/قطعی موقت)" }; }
  console.log(`  raw elements: ${elements.length}`);

  const byKey = new Map();
  let skippedNoName = 0, skippedNoCategory = 0, skippedNoCoord = 0, skippedDup = 0, coordsFilled = 0;
  for (const el of elements) {
    const t = el.tags || {};
    const lat = el.lat != null ? el.lat : el.center && el.center.lat;
    const lon = el.lon != null ? el.lon : el.center && el.center.lon;
    if (lat == null || lon == null) { skippedNoCoord++; continue; }
    const key = `${el.type}-${el.id}`;
    // Existing records are never rewritten, but a record saved before the map
    // feature (no lat/lng) gets its coordinates filled in from OSM once.
    if (existingKeys.has(key)) {
      const record = existingByKey.get(key);
      if (record && (typeof record.lat !== "number" || typeof record.lng !== "number")) {
        record.lat = round6(lat);
        record.lng = round6(lon);
        coordsFilled++;
      }
      skippedDup++;
      continue;
    }
    const category = categoryOf(t);
    if (!category) { skippedNoCategory++; continue; }
    if (!clean(t.name)) { skippedNoName++; continue; }
    if (byKey.has(key)) { skippedDup++; continue; }
    let settlement = null;
    if (settlements.length) {
      const near = nearestSettlements(lat, lon, settlements);
      if (near && near.distanceKm <= 35) settlement = near.best;
    }
    const record = buildRecord(el, region, category, settlement);
    if (record) byKey.set(key, record);
  }
  let fresh = Array.from(byKey.values());
  if (MAX_NEW > 0 && fresh.length > MAX_NEW) {
    fresh.sort((a, b) => b.rating - a.rating);
    fresh = fresh.slice(0, MAX_NEW);
  }
  const merged = sortRecords(existing.concat(fresh));
  writeProvince(region.code, merged);
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`  +${fresh.length} new, ${coordsFilled} coords filled, total ${merged.length} (skipped: noname ${skippedNoName}, nocoord ${skippedNoCoord}, dup ${skippedDup}) in ${elapsed}s`);
  return { code: region.code, fa: region.fa, ok: true, added: fresh.length, coordsFilled, total: merged.length, cities: new Set(merged.map((b) => b.city.en)).size, note: settlements.length ? "" : "نام شهرها از نام استان استفاده شد" };
}

async function main() {
  const regions = await loadRegions(args["refresh-regions"] === "1");
  const allCodes = regions.map((r) => r.code);
  const requested = args.provinces || args._ || (args.batch ? "auto" : "all");
  const state = readState();
  const mode = requested === "auto" ? "auto" : requested === "all" ? "all" : "manual";
  let codes;
  let skipped = false;
  if (mode === "auto") {
    const pick = selectBatch(regions, state, BATCH_SIZE);
    codes = pick.codes;
    if (!codes.length) {
      skipped = true;
      console.log(`Auto batch: nothing due yet (min interval ${MIN_INTERVAL_HOURS}h). Next due around ${nextDueAt(state, regions) || "unknown"}.`);
    }
  } else if (mode === "all") codes = allCodes;
  else codes = String(requested).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  const invalid = codes.filter((c) => !allCodes.includes(c));
  if (!skipped && (invalid.length || !codes.length)) {
    console.error(`Invalid province code(s): ${invalid.join(", ") || "(empty)"}`);
    console.error(`Valid codes: ${allCodes.join(", ")}`);
    process.exit(1);
  }
  if (LIST_ONLY) {
    console.log(JSON.stringify({ mode, batch: BATCH_SIZE, minIntervalHours: MIN_INTERVAL_HOURS, codes, skipped }, null, 2));
    return;
  }
  console.log(`Provinces to fetch: ${codes.join(", ") || "(none)"} (${codes.length}) [mode=${mode}]`);
  const started = Date.now();
  const results = [];
  for (const code of codes) {
    const region = regions.find((r) => r.code === code);
    try {
      results.push(await fetchProvince(region));
    } catch (error) {
      console.error(`  ! ${code} crashed: ${error.message}`);
      results.push({ code, fa: region.fa, ok: false, error: error.message || "crash" });
    }
    await sleep(DELAY);
  }

  // Persist rotation state: lastAttempt always moves forward, lastSuccess only on success,
  // so a rate-limited or timed-out province lands at the front of the queue next run.
  const nowIso = new Date().toISOString();
  state.version = STATE_SCHEMA;
  state.updatedAt = nowIso;
  state.settings = { batch: BATCH_SIZE, minIntervalHours: MIN_INTERVAL_HOURS };
  for (const r of results) {
    const previous = stateOf(state, r.code);
    const entry = { ...previous, lastAttempt: nowIso, status: r.ok ? "ok" : "failed" };
    if (r.ok) {
      entry.lastSuccess = nowIso;
      entry.added = r.added;
      entry.coordsFilled = r.coordsFilled || 0;
      entry.total = r.total;
      entry.cities = r.cities;
      entry.error = null;
    } else {
      entry.error = r.error || "fetch failed";
    }
    state.provinces[r.code] = entry;
  }
  if (!skipped) writeState(state);

  const index = skipped ? { total: null, provinces: [] } : buildIndex(regions);
  if (!skipped) {
    console.log("\n=== SUMMARY ===");
    for (const r of results) {
      console.log(r.ok ? `  ${r.code}: +${r.added} new, ${r.coordsFilled || 0} coords filled, ${r.total} total, ${r.cities} cities` : `  ${r.code}: FAILED (${r.error || "unknown"})`);
    }
    console.log(`  dataset total: ${index.total} records in ${index.provinces.length} province files`);
  }
  const elapsedSeconds = Number(((Date.now() - started) / 1000).toFixed(1));
  console.log(`  elapsed: ${elapsedSeconds}s`);

  const okResults = results.filter((r) => r.ok);
  const failedResults = results.filter((r) => !r.ok);
  const summary = {
    generatedAt: nowIso,
    finishedAt: new Date().toISOString(),
    tehranTime: tehranStamp(new Date().toISOString()),
    mode,
    batch: BATCH_SIZE,
    minIntervalHours: MIN_INTERVAL_HOURS,
    skipped,
    nextDueAt: skipped ? nextDueAt(state, regions) : undefined,
    codes,
    okCount: okResults.length,
    failedCount: failedResults.length,
    added: okResults.reduce((sum, r) => sum + (r.added || 0), 0),
    coordsFilled: okResults.reduce((sum, r) => sum + (r.coordsFilled || 0), 0),
    datasetTotal: skipped ? null : index.total,
    elapsedSeconds,
    results: results.map((r) => ({
      code: r.code, fa: r.fa, ok: !!r.ok, added: r.added ?? 0, coordsFilled: r.coordsFilled ?? 0, total: r.total ?? null,
      cities: r.cities ?? null, note: r.note || "", error: r.ok ? null : (r.error || "fetch failed")
    }))
  };
  writeOutputs(summary, renderReport(summary));
  if (failedResults.length && !TOLERANT) process.exit(2);
}

main().catch((error) => { console.error("Fatal:", error); process.exit(1); });
