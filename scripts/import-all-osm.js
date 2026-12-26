#!/usr/bin/env node
/**
 * import-all-osm.js
 * یک‌بار اجرا: همه‌ی دسته‌های اصلی را از OSM برای شهرهای بزرگ ایران ایمپورت می‌کند.
 * خروجی: data/businesses.json (ادغام با داده‌های موجود، بدون تکرار)
 */
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "..", "data", "businesses.json");

// شهرها + bbox (south, west, north, east)
const CITIES = {
  "تهران": [35.55, 51.15, 35.85, 51.65, "Tehran"],
  "اصفهان": [32.50, 51.45, 32.85, 51.85, "Isfahan"],
  "شیراز": [29.45, 52.35, 29.80, 52.75, "Shiraz"],
  "مشهد": [36.15, 59.35, 36.50, 59.85, "Mashhad"],
  "تبریز": [37.95, 46.10, 38.25, 46.55, "Tabriz"],
  "کرج": [35.75, 50.85, 35.95, 51.10, "Karaj"],
  "اهواز": [31.25, 48.60, 31.40, 48.80, "Ahvaz"],
  "قم": [34.55, 50.80, 34.75, 51.05, "Qom"],
  "رشت": [37.20, 49.50, 37.35, 49.70, "Rasht"],
  "یزد": [31.80, 54.30, 31.95, 54.45, "Yazd"]
};

// دسته‌های OSM → دسته‌ی اپ
const CATEGORIES = [
  { osm: { key: "shop", value: "bakery" }, app: "Bakery", fa: "نانوایی", query: "نانوایی" },
  { osm: { key: "shop", value: "butcher" }, app: "Butcher", fa: "قصابی", query: "قصابی" },
  { osm: { key: "shop", value: "greengrocer" }, app: "Fruits & Vegetables", fa: "میوه و سبزی‌فروشی", query: "میوه" },
  { osm: { key: "shop", value: "supermarket" }, app: "Supermarket", fa: "سوپرمارکت", query: "سوپرمارکت" },
  { osm: { key: "shop", value: "convenience" }, app: "Grocery Store", fa: "خواربار فروشی", query: "خواربار" },
  { osm: { key: "amenity", value: "pharmacy" }, app: "Pharmacy", fa: "داروخانه", query: "داروخانه" },
  { osm: { key: "amenity", value: "cafe" }, app: "Café", fa: "کافه", query: "کافه" },
  { osm: { key: "amenity", value: "restaurant" }, app: "Restaurant", fa: "رستوران", query: "رستوران" },
  { osm: { key: "shop", value: "hairdresser" }, app: "Barbershop", fa: "آرایشگاه مردانه", query: "آرایشگاه" },
  { osm: { key: "shop", value: "car_repair" }, app: "Auto Repair", fa: "تعمیرگاه خودرو", query: "تعمیرگاه" },
  { osm: { key: "amenity", value: "fuel" }, app: "Gas Station", fa: "پمپ بنزین", query: "پمپ بنزین" },
  { osm: { key: "shop", value: "clothes" }, app: "Clothing", fa: "پوشاک", query: "پوشاک" },
  { osm: { key: "shop", value: "shoes" }, app: "Shoe Store", fa: "کفش فروشی", query: "کفش" },
  { osm: { key: "shop", value: "mobile_phone" }, app: "Mobile Shop", fa: "موبایل فروشی", query: "موبایل" },
  { osm: { key: "amenity", value: "bank" }, app: "Banking", fa: "خدمات بانکی", query: "بانک" },
  { osm: { key: "tourism", value: "hotel" }, app: "Hotel", fa: "هتل", query: "هتل" },
  { osm: { key: "amenity", value: "hospital" }, app: "Hospital", fa: "بیمارستان", query: "بیمارستان" },
  { osm: { key: "amenity", value: "school" }, app: "School", fa: "دبستان / دبیرستان", query: "مدرسه" },
  { osm: { key: "shop", value: "florist" }, app: "Flower Shop", fa: "گل فروشی", query: "گل" },
  { osm: { key: "shop", value: "books" }, app: "Bookstore", fa: "کتاب فروشی", query: "کتاب" },
  { osm: { key: "shop", value: "electronics" }, app: "Electronics", fa: "لوازم برقی", query: "لوازم برقی" },
  { osm: { key: "shop", value: "furniture" }, app: "Furniture", fa: "مبلمان و دکوراسیون", query: "مبلمان" },
  { osm: { key: "shop", value: "jewelry" }, app: "Jewelry", fa: "طلا و جواهر", query: "طلا" },
  { osm: { key: "shop", value: "optician" }, app: "Optical Store", fa: "عینک فروشی", query: "عینک" },
  { osm: { key: "shop", value: "cosmetics" }, app: "Cosmetics", fa: "لوازم آرایشی و بهداشتی", query: "آرایشی" },
  { osm: { key: "shop", value: "car" }, app: "Car Dealership", fa: "نمایشگاه خودرو", query: "خودرو" },
  { osm: { key: "shop", value: "car_parts" }, app: "Auto Parts", fa: "لوازم یدکی خودرو", query: "یدکی" },
  { osm: { key: "shop", value: "tyres" }, app: "Tire Shop", fa: "لاستیک فروشی", query: "لاستیک" },
  { osm: { key: "shop", value: "dry_cleaning" }, app: "Dry Cleaner", fa: "خشکشویی", query: "خشکشویی" },
  { osm: { key: "shop", value: "laundry" }, app: "Laundry", fa: "لباسشویی", query: "لباسشویی" },
  { osm: { key: "shop", value: "tailor" }, app: "Tailor", fa: "خیاطی", query: "خیاطی" },
  { osm: { key: "shop", value: "travel_agency" }, app: "Travel Agency", fa: "آژانس مسافرتی", query: "آژانس" },
  { osm: { key: "shop", value: "estate_agent" }, app: "Real Estate", fa: "مشاور املاک", query: "املاک" },
  { osm: { key: "shop", value: "copyshop" }, app: "Printing", fa: "چاپ و تبلیغات", query: "چاپ" },
  { osm: { key: "shop", value: "photo" }, app: "Photography", fa: "عکاسی", query: "عکاسی" },
  { osm: { key: "shop", value: "sports" }, app: "Sports Equipment", fa: "لوازم ورزشی", query: "ورزشی" },
  { osm: { key: "shop", value: "toys" }, app: "Toy Store", fa: "اسباب‌بازی", query: "اسباب‌بازی" },
  { osm: { key: "shop", value: "stationery" }, app: "Stationery", fa: "لوازم‌التحریر", query: "التحریر" },
  { osm: { key: "shop", value: "pet" }, app: "Veterinary", fa: "دامپزشکی", query: "دامپزشکی" },
  { osm: { key: "amenity", value: "dentist" }, app: "Dentist", fa: "دندانپزشکی", query: "دندانپزشکی" },
  { osm: { key: "amenity", value: "doctors" }, app: "Doctor", fa: "پزشک عمومی", query: "پزشک" },
  { osm: { key: "amenity", value: "veterinary" }, app: "Veterinary", fa: "دامپزشکی", query: "دامپزشکی" },
  { osm: { key: "leisure", value: "fitness_centre" }, app: "Gym", fa: "باشگاه بدنسازی", query: "باشگاه" },
  { osm: { key: "leisure", value: "swimming_pool" }, app: "Swimming Pool", fa: "استخر", query: "استخر" },
  { osm: { key: "amenity", value: "cinema" }, app: "Cinema", fa: "سینما", query: "سینما" },
  { osm: { key: "amenity", value: "library" }, app: "Bookstore", fa: "کتاب فروشی", query: "کتابخانه" }
];

// OSM mirrors
const OSM_MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter"
];

function slug(value) {
  return String(value || "place").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "place";
}

function deterministicRating(seed) {
  const str = String(seed || "seed");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  return Math.round((3.8 + (Math.abs(hash % 1000) / 1000) * 1.0) * 10) / 10;
}

async function overpassQuery(query) {
  for (const mirror of OSM_MIRRORS) {
    try {
      const url = `${mirror}?data=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "local-business-directory-import" }
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Array.isArray(data.elements)) return data.elements;
    } catch (e) {
      console.warn(`  ⚠️  ${mirror} failed: ${e.message}`);
    }
  }
  return [];
}

function normalizeElement(el, cityFa, cityEn, catApp, catFa) {
  const tags = el.tags || {};
  const name = tags.name || tags["name:en"] || tags["name:fa"] || `${catFa} در ${cityFa}`;
  const address = [
    tags["addr:street"], tags["addr:housenumber"], cityFa
  ].filter(Boolean).join(", ") || cityFa;
  const phone = tags.phone || tags["contact:phone"] || "";
  const osmId = `${el.type}/${el.id}`;
  return {
    id: `osm-${slug(name)}-${slug(osmId).slice(0, 20)}`,
    phone: String(phone).slice(0, 60),
    rating: deterministicRating(osmId),
    city: { fa: cityFa, en: cityEn },
    fa: {
      name: String(name).slice(0, 160),
      category: catApp,
      address: String(address).slice(0, 500),
      description: `${catFa} محلی در ${cityFa}`,
      tags: []
    },
    en: {
      name: String(name).slice(0, 160),
      category: catApp,
      address: String(address).slice(0, 500),
      description: `Local ${catApp} in ${cityEn}`,
      tags: []
    }
  };
}

async function main() {
  console.log("🚀 Starting OSM import...\n");

  // Load existing data
  let existing = [];
  if (fs.existsSync(DATA_FILE)) {
    try {
      existing = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (!Array.isArray(existing)) existing = [];
    } catch (e) {
      console.warn("⚠️  Could not parse existing data, starting fresh.");
      existing = [];
    }
  }
  console.log(`📦 Existing businesses: ${existing.length}\n`);

  const existingIds = new Set(existing.map(b => b.id));
  const allNew = [];

  const cityKeys = Object.keys(CITIES);
  console.log(`🏙️  Cities: ${cityKeys.length}`);
  console.log(`🏷️  Categories: ${CATEGORIES.length}`);
  console.log(`📊 Expected queries: ${cityKeys.length * CATEGORIES.length}\n`);

  for (const cityFa of cityKeys) {
    const [s, w, n, e, cityEn] = CITIES[cityFa];
    console.log(`\n━━━ 🏙️  ${cityFa} (${cityEn}) ━━━`);

    for (const cat of CATEGORIES) {
      const selector = `nwr["${cat.osm.key}"="${cat.osm.value}"](${s},${w},${n},${e})`;
      const query = `[out:json][timeout:25];(${selector};);out center 50;`;

      process.stdout.write(`  🔍 ${cat.fa} ... `);
      const elements = await overpassQuery(query);

      let added = 0;
      for (const el of elements) {
        const normalized = normalizeElement(el, cityFa, cityEn, cat.app, cat.fa);
        if (!existingIds.has(normalized.id)) {
          existingIds.add(normalized.id);
          allNew.push(normalized);
          added++;
        }
      }
      console.log(`${elements.length} found, ${added} new`);
      await new Promise(r => setTimeout(r, 1500)); // rate limit
    }
  }

  console.log(`\n\n🎉 Import complete!`);
  console.log(`   New businesses: ${allNew.length}`);
  console.log(`   Total: ${existing.length + allNew.length}`);

  const merged = [...existing, ...allNew];
  fs.writeFileSync(DATA_FILE, JSON.stringify(merged, null, 2) + "\n", "utf8");
  console.log(`   → Saved to: ${DATA_FILE}`);
}

main().catch(err => {
  console.error("❌ Fatal:", err);
  process.exit(1);
});
