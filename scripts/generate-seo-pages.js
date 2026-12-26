"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const config = JSON.parse(fs.readFileSync(path.join(root, "config.json"), "utf8"));
const samples = JSON.parse(fs.readFileSync(path.join(root, "data/businesses.json"), "utf8"));
const provincesDir = path.join(root, "data/provinces");

// One JSON file per province (data/provinces/IR-XX.json), split into part files when
// large (files: [...]) plus the manifest. Records outside the province files live in
// data/businesses.json (curated samples).
function loadProvinceEntries() {
  const indexPath = path.join(provincesDir, "index.json");
  if (!fs.existsSync(indexPath)) return [];
  const manifest = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  return manifest.provinces.map(function (province) {
    const files = Array.isArray(province.files) && province.files.length ? province.files : [province.file];
    const records = [];
    for (const file of files) {
      const part = JSON.parse(fs.readFileSync(path.join(provincesDir, file), "utf8"));
      if (!Array.isArray(part)) throw new Error(file + " must contain a list of businesses.");
      records.push.apply(records, part);
    }
    return Object.assign({}, province, {
      provinceSlug: String(province.slug || province.code).replace(/-province$/i, ""),
      records: records
    });
  });
}

const provinceEntries = loadProvinceEntries();
const businesses = samples.concat.apply(samples, provinceEntries.map(function (entry) { return entry.records; }));
const template = fs.readFileSync(path.join(root, "templates/city-category.html"), "utf8");
const provinceTemplate = fs.readFileSync(path.join(root, "templates/province.html"), "utf8");
const MAX_CARDS = 48;

function persianYear() {
  return String(config.guideYear).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

const categories = {
  "Auto Parts": { key: "Auto Parts", slug: "auto-parts", en: "Auto Parts Stores", fa: "لوازم یدکی خودرو", faSingular: "فروشگاه لوازم یدکی خودرو", icon: "🔧" },
  "Auto Repair": { key: "Auto Repair", slug: "auto-repair", en: "Auto Repair", fa: "تعمیرگاه‌های خودرو", faSingular: "تعمیرگاه خودرو", icon: "⚙" },
  "Bakery": { key: "Bakery", slug: "bakeries", en: "Bakeries", fa: "نانوایی‌ها", faSingular: "نانوایی", icon: "🥖" },
  "Banking": { key: "Banking", slug: "banking", en: "Banking Services", fa: "خدمات بانکی", faSingular: "خدمات بانکی", icon: "🏦" },
  "Barbershop": { key: "Barbershop", slug: "barbershops", en: "Barbershops", fa: "آرایشگاه‌ها", faSingular: "آرایشگاه", icon: "✂" },
  "Bookstore": { key: "Bookstore", slug: "bookstores", en: "Bookstores", fa: "کتاب‌فروشی‌ها", faSingular: "کتاب‌فروشی", icon: "📚" },
  "Butcher": { key: "Butcher", slug: "butchers", en: "Butchers", fa: "قصابی‌ها", faSingular: "قصابی", icon: "🥩" },
  "Café": { key: "Café", slug: "cafes", en: "Cafes", fa: "کافه‌ها", faSingular: "کافه", icon: "☕" },
  "Car Dealership": { key: "Car Dealership", slug: "car-dealerships", en: "Car Dealerships", fa: "نمایشگاه‌های خودرو", faSingular: "نمایشگاه خودرو", icon: "🚗" },
  "Cinema": { key: "Cinema", slug: "cinemas", en: "Cinemas", fa: "سینماها", faSingular: "سینما", icon: "🎬" },
  "Clothing": { key: "Clothing", slug: "clothing", en: "Clothing Stores", fa: "فروشگاه‌های پوشاک", faSingular: "فروشگاه پوشاک", icon: "👕" },
  "Cosmetics": { key: "Cosmetics", slug: "cosmetics", en: "Cosmetics Stores", fa: "فروشگاه‌های آرایشی‌بهداشتی", faSingular: "فروشگاه آرایشی‌بهداشتی", icon: "💄" },
  "Dentist": { key: "Dentist", slug: "dentists", en: "Dentists", fa: "دندان‌پزشکان", faSingular: "دندان‌پزشک", icon: "🦷" },
  "Doctor": { key: "Doctor", slug: "doctors", en: "Doctors", fa: "پزشکان", faSingular: "پزشک", icon: "🩺" },
  "Dry Cleaner": { key: "Dry Cleaner", slug: "dry-cleaners", en: "Dry Cleaners", fa: "خشک‌شویی‌ها", faSingular: "خشک‌شویی", icon: "🧼" },
  "Electronics": { key: "Electronics", slug: "electronics", en: "Electronics Stores", fa: "فروشگاه‌های لوازم برقی", faSingular: "فروشگاه لوازم برقی", icon: "📺" },
  "Flower Shop": { key: "Flower Shop", slug: "flower-shops", en: "Flower Shops", fa: "گل‌فروشی‌ها", faSingular: "گل‌فروشی", icon: "💐" },
  "Fruits & Vegetables": { key: "Fruits & Vegetables", slug: "fruit-vegetable-shops", en: "Fruit & Vegetable Shops", fa: "میوه و سبزی‌فروشی‌ها", faSingular: "میوه و سبزی‌فروشی", icon: "🍎" },
  "Furniture": { key: "Furniture", slug: "furniture", en: "Furniture Stores", fa: "فروشگاه‌های مبلمان", faSingular: "فروشگاه مبلمان", icon: "🛋" },
  "Gas Station": { key: "Gas Station", slug: "gas-stations", en: "Gas Stations", fa: "پمپ‌های بنزین", faSingular: "پمپ بنزین", icon: "⛽" },
  "Grocery Store": { key: "Grocery Store", slug: "grocery-stores", en: "Grocery Stores", fa: "خواربارفروشی‌ها", faSingular: "خواربارفروشی", icon: "🛍" },
  "Gym": { key: "Gym", slug: "gyms", en: "Gyms", fa: "باشگاه‌های بدنسازی", faSingular: "باشگاه بدنسازی", icon: "🏋" },
  "Hospital": { key: "Hospital", slug: "hospitals", en: "Hospitals", fa: "بیمارستان‌ها", faSingular: "بیمارستان", icon: "🏥" },
  "Hotel": { key: "Hotel", slug: "hotels", en: "Hotels", fa: "هتل‌ها", faSingular: "هتل", icon: "🏨" },
  "Jewelry": { key: "Jewelry", slug: "jewelry", en: "Jewelry Stores", fa: "طلافروشی‌ها", faSingular: "طلافروشی", icon: "💍" },
  "Laundry": { key: "Laundry", slug: "laundries", en: "Laundries", fa: "لباس‌شویی‌ها", faSingular: "لباس‌شویی", icon: "🧺" },
  "Mobile Shop": { key: "Mobile Shop", slug: "mobile-shops", en: "Mobile Phone Shops", fa: "فروشگاه‌های موبایل", faSingular: "فروشگاه موبایل", icon: "📱" },
  "Optical Store": { key: "Optical Store", slug: "optical-stores", en: "Optical Stores", fa: "عینک‌فروشی‌ها", faSingular: "عینک‌فروشی", icon: "👓" },
  "Pharmacy": { key: "Pharmacy", slug: "pharmacies", en: "Pharmacies", fa: "داروخانه‌ها", faSingular: "داروخانه", icon: "💊" },
  "Photography": { key: "Photography", slug: "photography", en: "Photography Studios", fa: "آتلیه‌های عکاسی", faSingular: "آتلیه عکاسی", icon: "📷" },
  "Printing": { key: "Printing", slug: "printing", en: "Print Shops", fa: "چاپخانه‌ها", faSingular: "چاپخانه", icon: "🖨" },
  "Real Estate": { key: "Real Estate", slug: "real-estate", en: "Real Estate Agencies", fa: "مشاوران املاک", faSingular: "مشاور املاک", icon: "🏠" },
  "Restaurant": { key: "Restaurant", slug: "restaurants", en: "Restaurants", fa: "رستوران‌ها", faSingular: "رستوران", icon: "🍽" },
  "School": { key: "School", slug: "schools", en: "Schools", fa: "مدرسه‌ها", faSingular: "مدرسه", icon: "🏫" },
  "Shoe Store": { key: "Shoe Store", slug: "shoe-stores", en: "Shoe Stores", fa: "فروشگاه‌های کفش", faSingular: "فروشگاه کفش", icon: "👟" },
  "Sports Equipment": { key: "Sports Equipment", slug: "sports-equipment", en: "Sports Equipment Stores", fa: "فروشگاه‌های لوازم ورزشی", faSingular: "فروشگاه لوازم ورزشی", icon: "⚽" },
  "Stationery": { key: "Stationery", slug: "stationery", en: "Stationery Shops", fa: "فروشگاه‌های لوازم‌التحریر", faSingular: "فروشگاه لوازم‌التحریر", icon: "✏" },
  "Supermarket": { key: "Supermarket", slug: "supermarkets", en: "Supermarkets", fa: "سوپرمارکت‌ها", faSingular: "سوپرمارکت", icon: "🛒" },
  "Swimming Pool": { key: "Swimming Pool", slug: "swimming-pools", en: "Swimming Pools", fa: "استخرها", faSingular: "استخر", icon: "🏊" },
  "Tailor": { key: "Tailor", slug: "tailors", en: "Tailors", fa: "خیاطی‌ها", faSingular: "خیاطی", icon: "🧵" },
  "Tire Shop": { key: "Tire Shop", slug: "tire-shops", en: "Tire Shops", fa: "لاستیک‌فروشی‌ها", faSingular: "لاستیک‌فروشی", icon: "🛞" },
  "Toy Store": { key: "Toy Store", slug: "toy-stores", en: "Toy Stores", fa: "اسباب‌بازی‌فروشی‌ها", faSingular: "اسباب‌بازی‌فروشی", icon: "🧸" },
  "Travel Agency": { key: "Travel Agency", slug: "travel-agencies", en: "Travel Agencies", fa: "آژانس‌های مسافرتی", faSingular: "آژانس مسافرتی", icon: "✈" },
  "Veterinary": { key: "Veterinary", slug: "veterinary", en: "Veterinary Clinics", fa: "دامپزشکی‌ها", faSingular: "دامپزشکی", icon: "🐾" }
};

const cityContent = {
  Tehran: {
    slug: "tehran", fa: "تهران",
    neighborhoods: ["Valiasr and Saei Park", "Tajrish", "Yousef Abad", "Vanak", "Pasdaran", "Abbas Abad"],
    neighborhoodsFa: ["ولیعصر و پارک ساعی", "تجریش", "یوسف‌آباد", "ونک", "پاسداران", "عباس‌آباد"]
  },
  Isfahan: {
    slug: "isfahan", fa: "اصفهان",
    neighborhoods: ["Jolfa", "Chaharbagh", "Abbas Abad", "Mardavij", "Khaju", "Bozorgmehr"],
    neighborhoodsFa: ["جلفا", "چهارباغ", "عباس‌آباد", "مرداویج", "خواجو", "بزرگمهر"]
  },
  Shiraz: {
    slug: "shiraz", fa: "شیراز",
    neighborhoods: ["Zand Boulevard", "Eram", "Qasr-e Dasht", "Maali Abad", "Anvari", "Vakil Bazaar"],
    neighborhoodsFa: ["بلوار زند", "ارم", "قصردشت", "معالی‌آباد", "انوری", "بازار وکیل"]
  },
  Mashhad: {
    slug: "mashhad", fa: "مشهد",
    neighborhoods: ["Imam Reza", "Ahmadabad", "Vakilabad", "Kouhsangi", "Sajjad", "Tarbiat"],
    neighborhoodsFa: ["امام رضا", "احمدآباد", "وکیل‌آباد", "کوهسنگی", "سجاد", "تربیت"]
  },
  Tabriz: {
    slug: "tabriz", fa: "تبریز",
    neighborhoods: ["Eel Goli", "Valiasr", "Imam Khomeini", "Bagh-e Gol", "Shahnaz", "Azerbaijan"],
    neighborhoodsFa: ["ائل‌گلی", "ولیعصر", "امام خمینی", "باغ گل", "شهناز", "آذربایجان"]
  },
  Karaj: {
    slug: "karaj", fa: "کرج",
    neighborhoods: ["Gohardasht", "Azimiyeh", "Fardis", "Mehrshahr", "Rajaei Shahr", "Kalak"],
    neighborhoodsFa: ["گوهردشت", "عظیمیه", "فردیس", "مهرشهر", "رجایی‌شهر", "کلاک"]
  },
  Ahvaz: {
    slug: "ahvaz", fa: "اهواز",
    neighborhoods: ["Kianpars", "Zeytoon", "Amanieh", "Naderi", "Karmandan", "Padadshahr"],
    neighborhoodsFa: ["کیانپارس", "زیتون", "امانیه", "نادری", "کارمندان", "پادادشهر"]
  },
  Qom: {
    slug: "qom", fa: "قم",
    neighborhoods: ["Haram", "Pardisan", "Safashahr", "Shahid Beheshti", "19 Dey", "Jomhouri"],
    neighborhoodsFa: ["حرم", "پردیسان", "صفاشهر", "شهید بهشتی", "۱۹ دی", "جمهوری"]
  },
  Rasht: {
    slug: "rasht", fa: "رشت",
    neighborhoods: ["Golsar", "Manzariyeh", "Pirsara", "Saqqarisazi", "Sabzeh Meydan", "Chamarsara"],
    neighborhoodsFa: ["گلسار", "منظریه", "پیرسرا", "ثقاری‌سازی", "سبزه‌میدان", "چمارسرا"]
  },
  Yazd: {
    slug: "yazd", fa: "یزد",
    neighborhoods: ["Amir Chakhmaq", "Safaieh", "Fahadan", "Azadshahr", "Kouhpayeh", "Mozafari"],
    neighborhoodsFa: ["امیرچقماق", "صفائیه", "فهادان", "آزادشهر", "کوهپایه", "مظفری"]
  }
};

const priceRanges = {
  Tehran: {
    Barbershop: ["250,000–700,000 toman per visit", "حدود ۲۵۰ تا ۷۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,500,000–8,000,000 toman for common service work", "حدود ۱٫۵ تا ۸ میلیون تومان برای خدمات متداول"],
    "Café": ["150,000–500,000 toman per person", "حدود ۱۵۰ تا 500 هزار تومان برای هر نفر"],
    Restaurant: ["300,000–1,200,000 toman per person", "حدود ۳۰۰ هزار تا ۱٫۲ میلیون تومان برای هر نفر"],
    Pharmacy: ["50,000–500,000 toman for common medicines", "حدود ۵۰ تا ۵۰۰ هزار تومان برای داروهای متداول"],
    Bakery: ["20,000–150,000 toman per purchase", "حدود ۲۰ تا ۱۵۰ هزار تومان برای هر خرید"],
    Supermarket: ["200,000–2,000,000 toman per basket", "حدود ۲۰۰ هزار تا ۲ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Isfahan: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–420,000 toman per person", "حدود ۱۲۰ تا ۴۲۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–950,000 toman per person", "حدود ۲۵۰ تا ۹۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Shiraz: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–450,000 toman per person", "حدود ۱۲۰ تا ۴۵۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–1,000,000 toman per person", "حدود ۲۵۰ هزار تا ۱ میلیون تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Mashhad: {
    Barbershop: ["200,000–600,000 toman per visit", "حدود ۲۰۰ تا ۶۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,200,000–7,000,000 toman for common service work", "حدود ۱٫۲ تا ۷ میلیون تومان برای خدمات متداول"],
    "Café": ["120,000–420,000 toman per person", "حدود ۱۲۰ تا ۴۲۰ هزار تومان برای هر نفر"],
    Restaurant: ["250,000–950,000 toman per person", "حدود ۲۵۰ تا ۹۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Tabriz: {
    Barbershop: ["180,000–550,000 toman per visit", "حدود ۱۸۰ تا ۵۵۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,100,000–6,500,000 toman for common service work", "حدود ۱٫۱ تا ۶٫۵ میلیون تومان برای خدمات متداول"],
    "Café": ["110,000–400,000 toman per person", "حدود ۱۱۰ تا ۴۰۰ هزار تومان برای هر نفر"],
    Restaurant: ["220,000–900,000 toman per person", "حدود ۲۲۰ تا ۹۰۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Karaj: {
    Barbershop: ["180,000–550,000 toman per visit", "حدود ۱۸۰ تا ۵۵۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,100,000–6,500,000 toman for common service work", "حدود ۱٫۱ تا ۶٫۵ میلیون تومان برای خدمات متداول"],
    "Café": ["110,000–400,000 toman per person", "حدود ۱۱۰ تا ۴۰۰ هزار تومان برای هر نفر"],
    Restaurant: ["220,000–900,000 toman per person", "حدود ۲۲۰ تا ۹۰۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
  Ahvaz: {
    Barbershop: ["150,000–500,000 toman per visit", "حدود ۱۵۰ تا ۵۰۰ هزار تومان برای هر نوبت"],
    "Auto Repair": ["1,000,000–6,000,000 toman for common service work", "حدود ۱ تا ۶ میلیون تومان برای خدمات متداول"],
    "Café": ["100,000–380,000 toman per person", "حدود ۱۰۰ تا ۳۸۰ هزار تومان برای هر نفر"],
    Restaurant: ["200,000–850,000 toman per person", "حدود ۲۰۰ تا ۸۵۰ هزار تومان برای هر نفر"],
    Pharmacy: ["40,000–450,000 toman for common medicines", "حدود ۴۰ تا ۴۵۰ هزار تومان برای داروهای متداول"],
    Bakery: ["15,000–130,000 toman per purchase", "حدود ۱۵ تا ۱۳۰ هزار تومان برای هر خرید"],
    Supermarket: ["180,000–1,800,000 toman per basket", "حدود ۱۸۰ هزار تا ۱٫۸ میلیون تومان برای هر سبد"],
    "Gas Station": ["Free – 1,000,000 toman for fuel top-up", "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری"]
  },
};


const cityCostFactors = {
  Tehran: 1.15, Isfahan: 0.95, Shiraz: 0.95, Mashhad: 0.92, Tabriz: 0.9,
  Karaj: 0.95, Ahvaz: 0.9, Qom: 0.9, Rasht: 0.9, Yazd: 0.88
};

// Illustrative national base ranges; each city scales them with its cost factor.
// Categories for cities listed in priceRanges above use those explicit overrides.
const categoryPriceBases = {
  "Auto Parts": { min: 300000, max: 6000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Auto Repair": { min: 1200000, max: 7000000, unitEn: "for common service work", unitFa: "برای خدمات متداول" },
  "Bakery": { min: 15000, max: 130000, unitEn: "per purchase", unitFa: "برای هر خرید" },
  "Banking": { min: 50000, max: 400000, unitEn: "per service", unitFa: "برای هر خدمات" },
  "Barbershop": { min: 200000, max: 600000, unitEn: "per visit", unitFa: "برای هر نوبت" },
  "Bookstore": { min: 80000, max: 1200000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Butcher": { min: 300000, max: 2500000, unitEn: "per purchase", unitFa: "برای هر خرید" },
  "Café": { min: 120000, max: 450000, unitEn: "per person", unitFa: "برای هر نفر" },
  "Car Dealership": { min: 500000000, max: 4000000000, unitEn: "per vehicle", unitFa: "برای هر خودرو" },
  "Cinema": { min: 80000, max: 300000, unitEn: "per ticket", unitFa: "برای هر بلیت" },
  "Clothing": { min: 500000, max: 5000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Cosmetics": { min: 200000, max: 3000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Dentist": { min: 800000, max: 15000000, unitEn: "per service", unitFa: "برای هر خدمات" },
  "Doctor": { min: 300000, max: 1200000, unitEn: "per visit", unitFa: "برای هر ویزیت" },
  "Dry Cleaner": { min: 100000, max: 600000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Electronics": { min: 1000000, max: 40000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Flower Shop": { min: 300000, max: 3000000, unitEn: "per order", unitFa: "برای هر سفارش" },
  "Fruits & Vegetables": { min: 100000, max: 900000, unitEn: "per basket", unitFa: "برای هر سبد خرید" },
  "Furniture": { min: 2000000, max: 40000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Grocery Store": { min: 150000, max: 1500000, unitEn: "per basket", unitFa: "برای هر سبد خرید" },
  "Gym": { min: 800000, max: 3000000, unitEn: "per month", unitFa: "برای هر ماه" },
  "Hospital": { min: 1000000, max: 30000000, unitEn: "for common services", unitFa: "برای خدمات متداول" },
  "Hotel": { min: 1500000, max: 12000000, unitEn: "per night", unitFa: "برای هر شب" },
  "Jewelry": { min: 3000000, max: 60000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Laundry": { min: 80000, max: 500000, unitEn: "per load", unitFa: "برای هر بسته" },
  "Mobile Shop": { min: 2000000, max: 40000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Optical Store": { min: 800000, max: 6000000, unitEn: "per pair", unitFa: "برای هر عینک" },
  "Pharmacy": { min: 40000, max: 450000, unitEn: "for common medicines", unitFa: "برای داروهای متداول" },
  "Photography": { min: 500000, max: 8000000, unitEn: "per session", unitFa: "برای هر جلسه" },
  "Printing": { min: 50000, max: 800000, unitEn: "per order", unitFa: "برای هر سفارش" },
  "Real Estate": { min: 1000000, max: 10000000, unitEn: "per deal", unitFa: "برای هر معامله" },
  "Restaurant": { min: 250000, max: 1000000, unitEn: "per person", unitFa: "برای هر نفر" },
  "School": { min: 15000000, max: 120000000, unitEn: "per school year", unitFa: "برای هر سال تحصیلی" },
  "Shoe Store": { min: 700000, max: 4000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Sports Equipment": { min: 500000, max: 8000000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Stationery": { min: 50000, max: 600000, unitEn: "per purchase", unitFa: "برای هر خرید" },
  "Supermarket": { min: 180000, max: 1800000, unitEn: "per basket", unitFa: "برای هر سبد خرید" },
  "Swimming Pool": { min: 150000, max: 500000, unitEn: "per session", unitFa: "برای هر جلسه" },
  "Tailor": { min: 300000, max: 3500000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Tire Shop": { min: 1500000, max: 9000000, unitEn: "per tire", unitFa: "برای هر حلقه لاستیک" },
  "Toy Store": { min: 200000, max: 2500000, unitEn: "per item", unitFa: "برای هر قلم" },
  "Travel Agency": { min: 5000000, max: 80000000, unitEn: "per booking", unitFa: "برای هر رزرو" },
  "Veterinary": { min: 300000, max: 2500000, unitEn: "per visit", unitFa: "برای هر مراجعه" },
  "Gas Station": { freeEn: "Free – 1,000,000 toman for fuel top-up", freeFa: "رایگان تا حدود ۱ میلیون تومان برای سوخت‌گیری" }
};

function persianDigits(text) {
  return String(text).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function trimDecimal(value) {
  return String(Number(value.toFixed(1))).replace(/\.0$/, "");
}

function formatPersianAmount(value) {
  if (value >= 1e9) return persianDigits(trimDecimal(value / 1e9)) + " میلیارد";
  if (value >= 1e6) return persianDigits(trimDecimal(value / 1e6)) + " میلیون";
  if (value >= 1e3) return persianDigits(trimDecimal(value / 1e3)) + " هزار";
  return persianDigits(String(value));
}

function roundAmount(value) {
  const step = value >= 1e9 ? 5e7 : value >= 1e8 ? 5e6 : value >= 1e6 ? 1e5 : value >= 1e5 ? 1e4 : 1e3;
  return Math.round(value / step) * step;
}

function hasPriceGuide(cityEn, categoryKey) {
  if (priceRanges[cityEn] && priceRanges[cityEn][categoryKey]) return true;
  return Boolean(categoryPriceBases[categoryKey]);
}

function getPriceRange(cityEn, categoryKey, language) {
  const explicit = priceRanges[cityEn] && priceRanges[cityEn][categoryKey];
  if (explicit) return explicit[language === "en" ? 0 : 1];
  const base = categoryPriceBases[categoryKey];
  if (!base) throw new Error("Add a price guide for " + categoryKey + " to the generator.");
  if (base.freeEn) return language === "en" ? base.freeEn : base.freeFa;
  const factor = cityCostFactors[cityEn] || 1;
  const min = roundAmount(base.min * factor);
  const max = roundAmount(base.max * factor);
  if (language === "en") {
    return min.toLocaleString("en-US") + "–" + max.toLocaleString("en-US") + " toman " + base.unitEn;
  }
  return "حدود " + formatPersianAmount(min) + " تا " + formatPersianAmount(max) + " تومان " + base.unitFa;
}


function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function setMetaContent(html, property, content) {
  const pattern = new RegExp('<meta\\b(?=[^>]*\\bproperty="' + property + '")[^>]*>', "i");
  const match = html.match(pattern);
  if (!match) throw new Error("Missing meta property " + property + ".");
  const tag = match[0].replace(/\bcontent="[^"]*"/i, 'content="' + escapeHtml(content) + '"');
  return html.replace(pattern, tag);
}

function applyConfiguredMetadata(relativePath, html) {
  const origin = config.siteUrl.replace(/\/+$/, "");
  const pagePath = relativePath === "index.html" ? "/" : "/" + relativePath;
  const canonicalUrl = origin + pagePath;
  const englishName = escapeHtml(config.siteName.en);
  const persianName = escapeHtml(config.siteName.fa);
  const applyConfiguredName = (value) => value
    .split("Tehran Local").join(englishName)
    .split("تهران محلی").join(persianName);
  html = html.replace(/<meta\b[^>]*>/gi, applyConfiguredName);
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, applyConfiguredName);
  html = setMetaContent(html, "og:site_name", config.siteName.en);
  html = setMetaContent(html, "og:url", canonicalUrl);

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonicalUrl) + '">';
  const canonicalPattern = /<link\b(?=[^>]*\brel="canonical")[^>]*>/i;
  if (canonicalPattern.test(html)) {
    return html.replace(canonicalPattern, canonicalTag);
  }
  if (!/<\/head>/i.test(html)) {
    throw new Error("Could not add canonical metadata to " + relativePath + ".");
  }
  return html.replace(/<\/head>/i, "  " + canonicalTag + "\n</head>");
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function getPageUrl(slug) {
  return config.siteUrl.replace(/\/+$/, "") + "/" + slug + ".html";
}

function getIntro(city, category, language) {
  const places = language === "en"
    ? city.neighborhoods.join(", ")
    : city.neighborhoodsFa.join("، ");
  const range = getPriceRange(city.en, category.key, language);
  if (language === "en") {
    return "Choosing the right " + category.en.toLowerCase() + " in " + city.en +
      " starts with comparing location, service details, and availability instead of relying on one headline rating. Around " +
      places + ", visitors will find different mixes of appointment-based shops, destination venues, and convenient neighborhood stops, so a short change of route can affect both time and cost. This " + config.guideYear + " guide groups sample local options to make that first comparison easier. Use the indicative range of " +
      range + " only as an example for planning: it is an editorial estimate, not a current quote, a survey, or a promise from any business. Before setting out, confirm opening hours, exact location, services, and whether advance booking is needed. Ask providers to explain what the quoted price includes, including parts, ingredients, taxes, or minimum charges when relevant. Compare the total value, travel time, and payment terms rather than choosing on price alone. Contact a shortlist directly, check recent details, and make your final choice based on your needs and budget.";
  }
  return "برای انتخاب " + category.fa + " در " + city.fa +
    " بهتر است موقعیت، جزئیات خدمات و زمان دسترسی را کنار هم بسنجید. در محدوده‌های " +
    places + " ترکیبی از کسب‌وکارهای نوبتی، مقصدهای شناخته‌شده و گزینه‌های روزمره محله دیده می‌شود. این راهنمای " + persianYear() + " نمونه‌هایی محلی را کنار هم می‌گذارد تا مقایسه اولیه آسان‌تر شود. بازه تقریبی " +
    range + " را فقط نمونه‌ای برای برنامه‌ریزی در نظر بگیرید: این عدد برآورد توضیحی است، نه قیمت روز، پیمایش بازار یا تعهد هیچ کسب‌وکاری. پیش از حرکت، ساعت کاری، نشانی دقیق، نوع خدمات و نیاز به رزرو را مستقیم بررسی کنید. از ارائه‌دهنده بخواهید اجزای قیمت، از جمله قطعات، مواد اولیه، مالیات یا حداقل هزینه را توضیح دهد. ارزش کلی، زمان رفت‌وآمد و شرایط پرداخت را هم بسنجید و تنها بر اساس ارزان‌ترین گزینه تصمیم نگیرید. چند گزینه را انتخاب کنید، اطلاعات تازه را تلفنی تأیید کنید و در نهایت بر پایه نیاز و بودجه خود تصمیم بگیرید.";
}

function countWords(text) {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

function makeFaq(city, category, language) {
  const range = getPriceRange(city.en, category.key, language);
  if (language === "en") {
    return [
      {
        question: "How can I compare " + category.en.toLowerCase() + " in " + city.en + "?",
        answer: "Compare the service details, neighborhood, availability, and full price. Contact each provider directly because these sample listings are not verified."
      },
      {
        question: "What should I budget for a visit?",
        answer: "This guide shows an illustrative " + config.guideYear + " planning range of " + range + ". It is not a live quote; ask the business for current prices and what is included."
      },
      {
        question: "Are the businesses and ratings verified?",
        answer: "No. The directory entries and ratings are editorial examples prepared for this static demonstration. Verify identity, address, services, and recent customer information independently."
      },
      {
        question: "Should I make an appointment before visiting?",
        answer: "Ask the business about opening hours, appointment requirements, wait times, payment methods, and cancellation terms before you travel."
      }
    ];
  }
  return [
    {
      question: "چطور " + category.fa + " در " + city.fa + " را مقایسه کنم؟",
      answer: "جزئیات خدمات، محله، زمان دسترسی و هزینه کامل را با هم بسنجید. چون این فهرست نمونه و تأییدنشده است، اطلاعات را مستقیم از هر کسب‌وکار بپرسید."
    },
    {
      question: "برای مراجعه چه بودجه‌ای در نظر بگیرم؟",
      answer: "این راهنما بازه نمونه و تقریبی " + persianYear() + " را " + range + " نشان می‌دهد. این رقم قیمت روز نیست؛ هزینه فعلی و موارد شامل‌شده را از کسب‌وکار بپرسید."
    },
    {
      question: "آیا کسب‌وکارها و امتیازها تأیید شده‌اند؟",
      answer: "خیر. اطلاعات و امتیازهای این فهرست نمونه‌های تحریریه برای نمایش ایستا هستند. هویت، نشانی، خدمات و اطلاعات تازه مشتریان را جداگانه بررسی کنید."
    },
    {
      question: "پیش از مراجعه باید نوبت بگیرم؟",
      answer: "پیش از حرکت، ساعت کاری، نیاز به رزرو، زمان انتظار، روش پرداخت و شرایط لغو را از خود کسب‌وکار بپرسید."
    }
  ];
}

function renderFaq(items) {
  return items.map((item) =>
    '<details><summary>' + escapeHtml(item.question) + '</summary><p>' +
    escapeHtml(item.answer) + '</p></details>'
  ).join("\n");
}

function renderCard(business, language, category) {
  const content = business[language];
  const cityName = business.city[language];
  const tags = content.tags.slice(0, 2).map((tag) => '<span class="tag">' + escapeHtml(tag) + '</span>').join("");
  return '<article class="business-card">' +
    '<div class="card-art" aria-hidden="true"><span>' + category.icon + '</span><span class="card-art-city">' + escapeHtml(cityName) + '</span></div>' +
    '<div class="card-content"><div class="card-meta"><span class="category-pill">' + escapeHtml(language === "fa" ? category.fa : category.en) + '</span><span class="rating"><span aria-hidden="true">★</span> ' + Number(business.rating).toFixed(1) + '</span></div>' +
    '<h3><a href="business.html?id=' + encodeURIComponent(business.id) + '">' + escapeHtml(content.name) + '</a></h3>' +
    '<p class="card-description">' + escapeHtml(content.description) + '</p><p class="card-address"><span aria-hidden="true">⌖</span> ' + escapeHtml(content.address) + '</p>' +
    '<div class="tag-list">' + tags + '</div><a class="card-link" href="business.html?id=' + encodeURIComponent(business.id) + '">' +
    (language === "fa" ? "مشاهده جزئیات" : "View details") + '<span aria-hidden="true"> →</span></a></div></article>';
}

function renderBusinessCards(group, category) {
  return ['fa', 'en'].map((language) =>
    '<div class="business-grid" data-lang-content="' + language + '"' + (language === "fa" ? " hidden" : "") + '>' +
    group.map((business) => renderCard(business, language, category)).join("\n") + '</div>'
  ).join("\n");
}

function renderBrowseLinks(language, availablePages) {
  const lang = language;
  const cityGroups = Object.entries(cityContent).map(([cityEn, city]) => {
    const cityName = lang === "fa" ? city.fa : cityEn;
    const catEntries = Object.entries(categories).filter(([, category]) => {
      return availablePages.has(city.slug + "-" + category.slug);
    });
    const cats = catEntries.map(([, category]) => {
      const slug = city.slug + "-" + category.slug;
      const label = lang === "fa" ? category.fa : category.en;
      return '<a href="' + slug + '.html">' + escapeHtml(label) + '</a>';
    }).join("");
    if (!cats) return "";
    const open = city.slug === config.defaultCity ? " open" : "";
    return '<details class="seo-browse-city"' + open + '><summary>' + escapeHtml(cityName) +
      ' <span>(' + catEntries.length + ')</span></summary><div class="seo-browse-links">' + cats + '</div></details>';
  }).filter(Boolean).join("");
  const provinceLinks = provinceEntries.slice().sort(function (a, b) {
    return (b.count || b.records.length) - (a.count || a.records.length) || a.en.localeCompare(b.en, "en");
  }).map(function (province) {
    const label = lang === "fa" ? province.fa : String(province.en).replace(/\s+Province$/i, "");
    return '<a href="' + province.provinceSlug + '-province.html">' + escapeHtml(label) + '</a>';
  }).join("");
  const provincesBlock = provinceLinks
    ? '<details class="seo-browse-province"' + (lang === "fa" ? " open" : "") + '><summary>' +
      (lang === "fa" ? "مرور بر اساس استان" : "Browse by province") + ' <span>(' + provinceEntries.length + ')</span></summary>' +
      '<div class="seo-browse-links">' + provinceLinks + '</div></details>'
    : "";
  return '<section class="seo-browse" data-generated-city-category-links><h2>' +
    (lang === "fa" ? "راهنما بر اساس استان، شهر و دسته‌بندی" : "Browse by province, city and category") +
    '</h2>' + provincesBlock + cityGroups + '</section>';
}

function renderRelatedLinks(city, category, availablePages) {
  const sameCity = Object.entries(categories).filter(([, entry]) =>
    entry.key !== category.key && availablePages.has(city.slug + "-" + entry.slug)
  ).map(([, entry]) =>
    '<a href="' + city.slug + "-" + entry.slug + '.html">' +
    escapeHtml(entry.en) + '</a>'
  ).join("");
  const sameCategory = Object.entries(cityContent).filter(([name, entry]) =>
    name !== city.en && availablePages.has(entry.slug + "-" + category.slug)
  ).map(([, entry]) =>
    '<a href="' + entry.slug + "-" + category.slug + '.html">' +
    escapeHtml(entry.en) + '</a>'
  ).join("");
  const sameCityFa = Object.entries(categories).filter(([, entry]) =>
    entry.key !== category.key && availablePages.has(city.slug + "-" + entry.slug)
  ).map(([, entry]) =>
    '<a href="' + city.slug + "-" + entry.slug + '.html">' + escapeHtml(entry.fa) + '</a>'
  ).join("");
  const sameCategoryFa = Object.entries(cityContent).filter(([name, entry]) =>
    name !== city.en && availablePages.has(entry.slug + "-" + category.slug)
  ).map(([, entry]) =>
    '<a href="' + entry.slug + "-" + category.slug + '.html">' + escapeHtml(entry.fa) + '</a>'
  ).join("");
  return '<div class="seo-links" data-lang-content="en">' + sameCity + sameCategory + '</div>' +
    '<div class="seo-links" data-lang-content="fa" hidden>' + sameCityFa + sameCategoryFa + '</div>';
}

function makeStructuredData(slug, city, category, group, faFaq, enFaq) {
  const pageUrl = getPageUrl(slug);
  const cityDirectoryUrl = config.siteUrl.replace(/\/+$/, "") + "/businesses.html?city=" + encodeURIComponent(city.en);
  const itemList = group.map((business, index) => ({
    "@type": "ListItem",
    "position": index + 1,
    "name": business.en.name,
    "url": config.siteUrl.replace(/\/+$/, "") + "/business.html?id=" + encodeURIComponent(business.id)
  }));
  const makeFaqNode = (language, items) => ({
    "@type": "FAQPage",
    "@id": pageUrl + "#faq-" + language,
    "inLanguage": language,
    "mainEntity": items.map((item) => ({
      "@type": "Question",
      "name": item.question,
      "acceptedAnswer": { "@type": "Answer", "text": item.answer }
    }))
  });
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": pageUrl + "#collection",
        "url": pageUrl,
        "name": category.en + " in " + city.en + " — " + config.guideYear + " Guide",
        "description": category.en + " in " + city.en + ": sample listings, indicative price guidance, FAQs, and local tips for " + config.guideYear + ".",
        "inLanguage": ["fa", "en"],
        "mainEntity": { "@id": pageUrl + "#item-list" }
      },
      {
        "@type": "ItemList",
        "@id": pageUrl + "#item-list",
        "itemListOrder": "https://schema.org/ItemListUnordered",
        "numberOfItems": group.length,
        "itemListElement": itemList
      },
      makeFaqNode("fa", faFaq),
      makeFaqNode("en", enFaq),
      {
        "@type": "BreadcrumbList",
        "@id": pageUrl + "#breadcrumb",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": config.siteUrl.replace(/\/+$/, "") + "/index.html" },
          { "@type": "ListItem", "position": 2, "name": city.en, "item": cityDirectoryUrl },
          { "@type": "ListItem", "position": 3, "name": category.en, "item": pageUrl }
        ]
      }
    ]
  };
}

function renderMoreNote(shownCount, total, city, category) {
  if (total <= shownCount) return "";
  const href = "businesses.html?city=" + encodeURIComponent(city.en) + "&category=" + encodeURIComponent(category.key);
  return '\n<p class="seo-disclaimer" data-lang-content="en">Showing the top ' + shownCount + ' of ' + total +
    ' listings. <a href="' + escapeHtml(href) + '">See all ' + total + ' in the directory</a>.</p>' +
    '\n<p class="seo-disclaimer" data-lang-content="fa" hidden>نمایش ' + faDigits(shownCount) + ' مورد برتر از ' +
    faDigits(total) + ' رکورد. <a href="' + escapeHtml(href) + '">همهٔ ' + faDigits(total) + ' مورد را در فهرست ببینید</a>.</p>';
}

function buildPage(cityEn, categoryEn, group, availablePages, totalCount) {
  const city = { en: cityEn, ...cityContent[cityEn] };
  const category = categories[categoryEn];
  const slug = city.slug + "-" + category.slug;
  const pageUrl = getPageUrl(slug);
  const titleEn = "Best " + category.en + " in " + city.en + " — " + config.guideYear + " Guide";
  const titleFa = "بهترین " + category.faSingular + " در " + city.fa + " — راهنمای " + persianYear();
  const descriptionEn = "Compare sample " + category.en.toLowerCase() + " in " + city.en +
    " with neighborhood notes, illustrative " + config.guideYear + " price ranges, local tips, and FAQs.";
  const descriptionFa = "راهنمای نمونه " + category.fa + " در " + city.fa +
    " همراه با نکات محله‌ای، بازه تقریبی قیمت " + persianYear() + " و پاسخ پرسش‌های متداول.";
  const introEn = getIntro(city, category, "en");
  const introFa = getIntro(city, category, "fa");
  for (const [language, intro] of [["en", introEn], ["fa", introFa]]) {
    const count = countWords(intro);
    if (count < 120 || count > 180) {
      throw new Error(slug + " " + language + " intro has " + count + " words; expected 120–180.");
    }
  }
  const faFaq = makeFaq(city, category, "fa");
  const enFaq = makeFaq(city, category, "en");
  const breadcrumb = ['en', 'fa'].map((language) => {
    const cityName = language === "fa" ? city.fa : city.en;
    const categoryName = language === "fa" ? category.fa : category.en;
    return '<ol class="seo-links" data-lang-content="' + language + '"' + (language === "fa" ? " hidden" : "") + '>' +
      '<li><a href="index.html">' + (language === "fa" ? "خانه" : "Home") + '</a></li>' +
      '<li><a href="businesses.html?city=' + encodeURIComponent(city.en) + '">' + escapeHtml(cityName) + '</a></li>' +
      '<li aria-current="page">' + escapeHtml(categoryName) + '</li></ol>';
  }).join("");
  const hreflangTags = [
    '<link rel="alternate" hreflang="fa" href="' + escapeHtml(pageUrl + "?lang=fa") + '">',
    '<link rel="alternate" hreflang="en" href="' + escapeHtml(pageUrl + "?lang=en") + '">',
    '<link rel="alternate" hreflang="x-default" href="' + escapeHtml(pageUrl) + '">'
  ].join("\n  ");
  const data = {
    META_DESCRIPTION: escapeHtml(descriptionEn),
    META_TITLE: escapeHtml(titleEn),
    GUIDE_YEAR: String(config.guideYear),
    GUIDE_YEAR_FA: persianYear(),
    SITE_NAME_EN: escapeHtml(config.siteName.en),
    SITE_NAME_FA: escapeHtml(config.siteName.fa),
    CANONICAL_URL: escapeHtml(pageUrl),
    HREFLANG_TAGS: hreflangTags,
    EYEBROW: escapeHtml(city.en.toUpperCase() + " · " + category.en.toUpperCase()),
    H1_EN: escapeHtml(titleEn),
    H1_FA: escapeHtml(titleFa),
    INTRO_EN: escapeHtml(introEn),
    INTRO_FA: escapeHtml(introFa),
    CITY_EN: escapeHtml(city.en),
    CITY_FA: escapeHtml(city.fa),
    CATEGORY_FA: escapeHtml(category.fa),
    BREADCRUMB_HTML: breadcrumb,
    BUSINESS_CARDS: renderBusinessCards(group, category) + renderMoreNote(group.length, totalCount || group.length, city, category),
    FAQ_EN: renderFaq(enFaq),
    FAQ_FA: renderFaq(faFaq),
    RELATED_LINKS: renderRelatedLinks(city, category, availablePages),
    LANGUAGE_DATA: safeJson({
      en: { title: titleEn, description: descriptionEn },
      fa: { title: titleFa, description: descriptionFa }
    }),
    STRUCTURED_DATA: safeJson(makeStructuredData(slug, city, category, group, faFaq, enFaq))
  };
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    if (!(key in data)) throw new Error("Missing template value: " + key);
    return data[key];
  });
}

function injectBrowseLinks(filePath, anchor, availablePages, languages = ["fa", "en"]) {
  const file = path.join(root, filePath);
  let html = fs.readFileSync(file, "utf8");
  const block = '<!-- CITY_CATEGORY_LINKS_START -->\n' +
    languages.map((language) =>
      '<div data-lang-content="' + language + '"' + (language === "fa" ? "" : " hidden") + '>' +
      renderBrowseLinks(language, availablePages) + '</div>'
    ).join("") + '\n<!-- CITY_CATEGORY_LINKS_END -->';
  const markers = /<!-- CITY_CATEGORY_LINKS_START -->[\s\S]*?<!-- CITY_CATEGORY_LINKS_END -->/;
  if (markers.test(html)) {
    html = html.replace(markers, block);
  } else if (html.includes(anchor)) {
    html = html.replace(anchor, block + "\n    " + anchor);
  } else {
    throw new Error("Could not find insertion point in " + filePath);
  }
  return html;
}

function faDigits(value) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function topRated(list, limit = MAX_CARDS) {
  return list.slice().sort(function (a, b) {
    return (Number(b.rating) || 0) - (Number(a.rating) || 0) ||
      String(a.en.name).localeCompare(String(b.en.name), "en");
  }).slice(0, limit);
}

function renderProvinceCards(group) {
  return ["fa", "en"].map(function (language) {
    return '<div class="business-grid" data-lang-content="' + language + '"' + (language === "fa" ? " hidden" : "") + '>' +
      group.map(function (business) {
        const category = categories[business.en.category] || {
          key: business.en.category, slug: "business", en: business.en.category,
          fa: business.fa.category, faSingular: business.fa.category, icon: "📍"
        };
        return renderCard(business, language, category);
      }).join("\n") + '</div>';
  }).join("\n");
}

function provinceDirectoryUrl(code, params) {
  const query = ["province=" + encodeURIComponent(code)];
  for (const [key, value] of Object.entries(params || {})) {
    query.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
  }
  return "businesses.html?" + query.join("&");
}

function provinceFaq(province, language) {
  if (language === "fa") {
    return [
      { question: "چه کسب‌وکارهایی در استان " + province.fa + " فهرست شده‌اند؟",
        answer: "رکوردهای این صفحه از OpenStreetMap گرفته شده‌اند و در دسته‌بندی‌های محلی مانند نانوایی، داروخانه، کافه و تعمیرگاه خودرو قرار می‌گیرند؛ برای دیدن همهٔ آن‌ها فیلترهای فهرست را بر همین استان بگذارید." },
      { question: "چطور فقط کسب‌وکارهای یک شهر یا دسته‌بندی را ببینم؟",
        answer: "از پیوندهای شهرها و دسته‌بندی‌های همین صفحه استفاده کنید؛ هر پیوند فهرست را با همان استان، شهر یا دسته‌بندی باز می‌کند." }
    ];
  }
  return [
    { question: "Which businesses are listed in " + province.en + "?",
      answer: "Listings come from OpenStreetMap and fall into local categories such as bakeries, pharmacies, cafes and auto repair shops; set the directory filters to this province to see every record." },
    { question: "How do I see only one city or category?",
      answer: "Use the city and category links on this page; each link opens the directory scoped to this province together with that city or category." }
  ];
}

function buildProvincePage(entry) {
  const records = entry.records;
  const code = entry.code;
  const slug = entry.provinceSlug + "-province";
  const pageUrl = getPageUrl(slug);
  const origin = config.siteUrl.replace(/\/+$/, "");
  const total = records.length;
  const yearFa = persianYear();

  const cityStats = new Map();
  const categoryStats = new Map();
  for (const business of records) {
    const cityKey = business.city.en;
    if (!cityStats.has(cityKey)) cityStats.set(cityKey, { city: business.city, count: 0 });
    cityStats.get(cityKey).count += 1;
    const category = business.en.category;
    if (categories[category]) categoryStats.set(category, (categoryStats.get(category) || 0) + 1);
  }
  const topCities = Array.from(cityStats.values()).sort(function (a, b) {
    return b.count - a.count || a.city.en.localeCompare(b.city.en, "en");
  }).slice(0, 18);
  const topCategories = Array.from(categoryStats.entries()).sort(function (a, b) {
    return b[1] - a[1] || a[0].localeCompare(b[0], "en");
  }).slice(0, 16);
  const group = topRated(records);

  const cityLinks = function (language) {
    return topCities.map(function (item) {
      const name = language === "fa" ? (item.city.fa || item.city.en) : item.city.en;
      const count = language === "fa" ? faDigits(item.count) : String(item.count);
      return '<a href="' + escapeHtml(provinceDirectoryUrl(code, { city: item.city.en })) + '">' +
        escapeHtml(name) + ' (' + count + ')</a>';
    }).join("");
  };
  const categoryLinks = function (language) {
    return topCategories.map(function ([name, count]) {
      const label = language === "fa" ? categories[name].fa : categories[name].en;
      const shown = language === "fa" ? faDigits(count) : String(count);
      return '<a href="' + escapeHtml(provinceDirectoryUrl(code, { category: name })) + '">' +
        escapeHtml(label) + ' (' + shown + ')</a>';
    }).join("");
  };

  const cityEnNames = topCities.slice(0, 3).map(function (item) { return item.city.en; });
  const cityFaNames = topCities.slice(0, 3).map(function (item) { return item.city.fa || item.city.en; });
  const catEnNames = topCategories.slice(0, 3).map(function ([name]) { return categories[name].en.toLowerCase(); });
  const catFaNames = topCategories.slice(0, 3).map(function ([name]) { return categories[name].fa; });

  const titleEn = "Local Businesses in " + entry.en + " — Directory Guide " + config.guideYear;
  const titleFa = "کسب‌وکارهای محلی استان " + entry.fa + " — راهنمای فهرست " + yearFa;
  const descriptionEn = "Browse " + total + " local businesses across " + entry.en + ", from " + cityEnNames.join(", ") +
    " to smaller towns, grouped by city and category.";
  const descriptionFa = "مرور " + faDigits(total) + " کسب‌وکار محلی در استان " + entry.fa + "؛ از " +
    cityFaNames.join("، ") + " تا شهرها و روستاهای کوچک‌تر، به‌تفکیک شهر و دسته‌بندی.";
  const introEn = "The directory lists " + total + " businesses across " + entry.en + ", from " + cityEnNames[0] +
    " and " + cityEnNames[1] + " to smaller towns and villages. Every listing belongs to one of " +
    categoryStats.size + " local categories, including " + catEnNames.join(", ") +
    ". The city and category links on this page open the same directory filtered to that area, while the cards below highlight a few of the highest-rated examples. Details come from OpenStreetMap and generated descriptions; ratings are illustrative, so confirm hours and services directly with each business before you visit.";
  const introFa = "این فهرست " + faDigits(total) + " کسب‌وکار را در استان " + entry.fa + " گرد آورده است؛ از " +
    cityFaNames[0] + " و " + cityFaNames[1] + " تا شهرها و روستاهای کوچک‌تر. هر مورد در یکی از " +
    faDigits(categoryStats.size) + " دسته‌بندی محلی جای می‌گیرد؛ از جمله " + catFaNames.join("، ") +
    ". پیوندهای شهر و دسته‌بندی در همین صفحه فهرست را با همان استان و شهر یا دسته‌بندی باز می‌کنند و کارت‌های پایین چند نمونهٔ برتر را نشان می‌دهند. اطلاعات از OpenStreetMap و توضیح‌های تولیدشده آمده و امتیازها نمونه‌اند؛ پیش از مراجعه، ساعت کاری و خدمات را مستقیم از کسب‌وکار بپرسید.";

  const breadcrumb = ["en", "fa"].map(function (language) {
    const isFa = language === "fa";
    return '<ol class="seo-links" data-lang-content="' + language + '"' + (isFa ? " hidden" : "") + '>' +
      '<li><a href="index.html">' + (isFa ? "خانه" : "Home") + '</a></li>' +
      '<li><a href="' + escapeHtml(provinceDirectoryUrl(code)) + '">' + (isFa ? "فهرست کسب‌وکارها" : "Directory") + '</a></li>' +
      '<li aria-current="page">' + escapeHtml(isFa ? entry.fa : entry.en) + '</li></ol>';
  }).join("");

  const hreflangTags = [
    '<link rel="alternate" hreflang="fa" href="' + escapeHtml(pageUrl + "?lang=fa") + '">',
    '<link rel="alternate" hreflang="en" href="' + escapeHtml(pageUrl + "?lang=en") + '">',
    '<link rel="alternate" hreflang="x-default" href="' + escapeHtml(pageUrl) + '">'
  ].join("\n  ");

  const faFaq = provinceFaq(entry, "fa");
  const enFaq = provinceFaq(entry, "en");
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": pageUrl, "url": pageUrl, "name": titleEn, "description": descriptionEn },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": origin + "/" },
          { "@type": "ListItem", "position": 2, "name": entry.en, "item": origin + "/" + slug + ".html" }
        ]
      },
      {
        "@type": "ItemList",
        "itemListElement": group.map(function (business, index) {
          return {
            "@type": "ListItem", "position": index + 1, "name": business.en.name,
            "url": origin + "/business.html?id=" + encodeURIComponent(business.id)
          };
        })
      }
    ]
  };

  const data = {
    META_DESCRIPTION: escapeHtml(descriptionEn),
    META_TITLE: escapeHtml(titleEn),
    SITE_NAME_EN: escapeHtml(config.siteName.en),
    SITE_NAME_FA: escapeHtml(config.siteName.fa),
    CANONICAL_URL: escapeHtml(pageUrl),
    HREFLANG_TAGS: hreflangTags,
    EYEBROW: escapeHtml(String(entry.en).toUpperCase()),
    H1_EN: escapeHtml(titleEn),
    H1_FA: escapeHtml(titleFa),
    INTRO_EN: escapeHtml(introEn),
    INTRO_FA: escapeHtml(introFa),
    PROVINCE_EN: escapeHtml(entry.en),
    PROVINCE_FA: escapeHtml(entry.fa),
    GUIDE_YEAR: String(config.guideYear),
    GUIDE_YEAR_FA: yearFa,
    CITY_LINKS_EN: cityLinks("en"),
    CITY_LINKS_FA: cityLinks("fa"),
    CATEGORY_LINKS_EN: categoryLinks("en"),
    CATEGORY_LINKS_FA: categoryLinks("fa"),
    CITY_COUNT_EN: String(cityStats.size),
    CITY_COUNT_FA: faDigits(cityStats.size),
    CATEGORY_COUNT_EN: String(categoryStats.size),
    CATEGORY_COUNT_FA: faDigits(categoryStats.size),
    TOTAL_COUNT_EN: String(total),
    TOTAL_COUNT_FA: faDigits(total),
    BUSINESS_CARDS: renderProvinceCards(group),
    FAQ_EN: renderFaq(enFaq),
    FAQ_FA: renderFaq(faFaq),
    BREADCRUMB_HTML: breadcrumb,
    LANGUAGE_DATA: safeJson({
      en: { title: titleEn, description: descriptionEn },
      fa: { title: titleFa, description: descriptionFa }
    }),
    STRUCTURED_DATA: safeJson(structuredData)
  };
  return provinceTemplate.replace(/\{\{([A-Z0-9_]+)\}\}/g, function (_, key) {
    if (!(key in data)) throw new Error("Missing template value: " + key + " in templates/province.html");
    return data[key];
  });
}

// The compact cross-province search index is split into part files so each stays under
// GitHub's request-size limit for large provinces; data/search-index.json is the manifest.
const SEARCH_INDEX_PART_BYTES = 3_500_000;

function buildSearchIndex() {
  const provinces = provinceEntries.map((entry) => entry.code);
  const parts = [];
  let current = [];
  let bytes = 2; // []
  const flush = function () {
    if (!current.length) return;
    parts.push(current);
    current = [];
    bytes = 2;
  };
  provinceEntries.forEach(function (entry, provinceIndex) {
    entry.records.forEach(function (business, recordIndex) {
      // Kept compact on purpose: every province record is listed here, so only
      // names, city, category and tags make it into the global search blob.
      const searchable = [
        business.en.name, business.fa.name, business.en.category, business.fa.category,
        (business.en.tags || []).join(" "), (business.fa.tags || []).join(" "),
        business.city.en, business.city.fa
      ].join(" ");
      const item = [provinceIndex, recordIndex, searchable.toLocaleLowerCase().trim(), business.en.category];
      const size = Buffer.byteLength(JSON.stringify(item), "utf8") + 1;
      if (current.length && bytes + size > SEARCH_INDEX_PART_BYTES) flush();
      current.push(item);
      bytes += size;
    });
  });
  flush();
  const outputs = new Map();
  const names = parts.map(function (_items, index) {
    const name = "data/search-index-" + (index + 1) + ".json";
    outputs.set(name, JSON.stringify(parts[index]));
    return name;
  });
  outputs.set("data/search-index.json", JSON.stringify({
    provinces: provinces,
    parts: names,
    total: parts.reduce(function (sum, list) { return sum + list.length; }, 0)
  }));
  return outputs;
}

const SITEMAP_BUSINESS_CHUNK = 40000;

function buildSitemaps(pageSlugs) {
  const origin = config.siteUrl.replace(/\/+$/, "");
  const outputs = new Map();
  const pagePaths = [
    "/", "/businesses.html", "/business.html", "/advertise.html", "/about.html", "/contact.html"
  ];
  const plainEntries = Array.from(new Set(pagePaths)).map((entry) =>
    "  <url><loc>" + escapeXml(origin + entry) + "</loc></url>"
  );
  const generatedSlugs = [
    ...provinceEntries.map((province) => province.provinceSlug + "-province"),
    ...pageSlugs
  ];
  const generatedEntries = generatedSlugs.map((slug) => {
    const url = getPageUrl(slug);
    return [
      "  <url>",
      "    <loc>" + escapeXml(url) + "</loc>",
      '    <xhtml:link rel="alternate" hreflang="fa" href="' + escapeXml(url + "?lang=fa") + '"/>',
      '    <xhtml:link rel="alternate" hreflang="en" href="' + escapeXml(url + "?lang=en") + '"/>',
      '    <xhtml:link rel="alternate" hreflang="x-default" href="' + escapeXml(url) + '"/>',
      "  </url>"
    ].join("\n");
  });
  const header = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n';
  outputs.set("sitemap-pages.xml", header + plainEntries.concat(generatedEntries).join("\n") + "\n</urlset>\n");

  const businessIds = [];
  for (const business of samples) businessIds.push(business.id);
  for (const province of provinceEntries) {
    for (const business of province.records) businessIds.push(business.id);
  }
  const uniqueBusinessIds = Array.from(new Set(businessIds));
  const childSitemaps = ["sitemap-pages.xml"];
  for (let start = 0; start < uniqueBusinessIds.length; start += SITEMAP_BUSINESS_CHUNK) {
    const chunk = uniqueBusinessIds.slice(start, start + SITEMAP_BUSINESS_CHUNK);
    const name = "sitemap-businesses-" + (start / SITEMAP_BUSINESS_CHUNK + 1) + ".xml";
    childSitemaps.push(name);
    outputs.set(name, header + chunk.map((id) =>
      "  <url><loc>" + escapeXml(origin + "/business.html?id=" + encodeURIComponent(id)) + "</loc></url>"
    ).join("\n") + "\n</urlset>\n");
  }
  outputs.set("sitemap.xml",
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    childSitemaps.map((name) =>
      "  <sitemap><loc>" + escapeXml(origin + "/" + name) + "</loc></sitemap>"
    ).join("\n") + "\n</sitemapindex>\n");
  return outputs;
}

function escapeXml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function main() {
  if (!config || typeof config.siteUrl !== "string" || !config.siteUrl.trim()) {
    throw new Error("config.json must define a siteUrl.");
  }
  if (!Number.isInteger(config.guideYear) || config.guideYear < 2000) {
    throw new Error("config.json must define a valid guideYear.");
  }
  if (!Array.isArray(businesses) || businesses.length < 12) {
    throw new Error("Directory data must contain at least 12 businesses.");
  }
  const ids = new Set();
  const groups = new Map();
  const skippedCategories = new Map();
  let skippedForCity = 0;
  let skippedForPriceGuide = 0;
  let eligibleCount = 0;
  for (const business of businesses) {
    if (!business.id || !business.city || !business.city.en || !business.city.fa) {
      throw new Error("Each business must include a valid id and bilingual city.");
    }
    if (ids.has(business.id)) throw new Error("Duplicate business ID: " + business.id);
    ids.add(business.id);
    const cityName = business.city.en;
    const categoryName = business.en && business.en.category;
    if (!cityContent[cityName]) {
      skippedForCity += 1;
      continue;
    }
    if (!categoryName || !categories[categoryName]) {
      const label = categoryName || "(missing category)";
      skippedCategories.set(label, (skippedCategories.get(label) || 0) + 1);
      continue;
    }
    if (!hasPriceGuide(cityName, categoryName)) {
      skippedForPriceGuide += 1;
      continue;
    }
    if (typeof business.phone !== "string" || !Number.isFinite(Number(business.rating)) ||
        !business.en || !business.fa) {
      throw new Error("Each business must include the bilingual listing schema and a supported category.");
    }
    for (const language of ["fa", "en"]) {
      const content = business[language];
      if (!content.name || !content.category || !content.address || !content.description || !Array.isArray(content.tags)) {
        throw new Error("Business " + business.id + " is missing required " + language + " fields.");
      }
    }
    eligibleCount += 1;
    const key = cityName + "\n" + categoryName;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(business);
  }
  const groupKeys = Array.from(groups.keys());
  const cities = Array.from(new Set(groupKeys.map((key) => key.split("\n")[0])));
  const categoryNames = Array.from(new Set(groupKeys.map((key) => key.split("\n")[1])));
  if (cities.length < 3) throw new Error("Directory data must cover at least three cities.");
  if (categoryNames.length < 4) throw new Error("Directory data must cover at least four categories.");

  const pageSlugs = [];
  for (const city of cities) {
    if (!cityContent[city]) throw new Error("Add city labels and neighborhoods for " + city + " to the generator.");
    for (const category of categoryNames) {
      const group = groups.get(city + "\n" + category);
      if (!group || !group.length) continue;
      const slug = cityContent[city].slug + "-" + categories[category].slug;
      pageSlugs.push(slug);
    }
  }

  const availablePages = new Set(pageSlugs);
  const outputs = new Map();
  for (const city of cities) {
    for (const category of categoryNames) {
      const group = groups.get(city + "\n" + category);
      if (!group || !group.length) continue;
      const slug = cityContent[city].slug + "-" + categories[category].slug;
      outputs.set(slug + ".html", buildPage(city, category, topRated(group), availablePages, group.length));
    }
  }
  for (const province of provinceEntries) {
    outputs.set(province.provinceSlug + "-province.html", buildProvincePage(province));
  }

  // The homepage keeps only the Persian browse block; the English block duplicated the same
  // links and both language blocks were rendered on every page load.
  outputs.set("index.html", injectBrowseLinks("index.html", '<section class="cta-band">', availablePages, ["fa"]));
  outputs.set("businesses.html", injectBrowseLinks("businesses.html", '<form class="filter-bar" id="directory-filters" role="search">', availablePages));
  buildSearchIndex().forEach((content, relativePath) => outputs.set(relativePath, content));
  buildSitemaps(pageSlugs).forEach((content, relativePath) => outputs.set(relativePath, content));

  const generatedMarker = "<!-- Generated by scripts/generate-seo-pages.js";
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
    if (outputs.has(entry.name)) {
      outputs.set(entry.name, applyConfiguredMetadata(entry.name, outputs.get(entry.name)));
      continue;
    }
    const diskHtml = fs.readFileSync(path.join(root, entry.name), "utf8");
    // Orphaned pages from earlier runs (city×category pages no longer produced) are removed.
    if (diskHtml.includes(generatedMarker)) continue;
    outputs.set(entry.name, applyConfiguredMetadata(entry.name, diskHtml));
  }
  const orphanPages = fs.readdirSync(root).filter((name) => {
    if (!name.endsWith(".html") || outputs.has(name)) return false;
    return fs.readFileSync(path.join(root, name), "utf8").includes(generatedMarker);
  });
  const orphanChunks = fs.readdirSync(root).filter((name) =>
    /^sitemap-businesses-\d+\.xml$/.test(name) && !outputs.has(name)
  ).concat(fs.existsSync(path.join(root, "sitemap-pages.xml")) && !outputs.has("sitemap-pages.xml") ? ["sitemap-pages.xml"] : []);
  const orphanSearchParts = fs.readdirSync(path.join(root, "data")).filter((name) =>
    /^search-index-\d+\.json$/.test(name) && !outputs.has("data/" + name)
  ).map((name) => "data/" + name);
  orphanChunks.push.apply(orphanChunks, orphanSearchParts);
  const unknownArguments = process.argv.slice(2).filter((argument) => argument !== "--check");
  if (unknownArguments.length) {
    throw new Error("Unsupported option: " + unknownArguments.join(" "));
  }
  if (process.argv.includes("--check")) {
    const stale = Array.from(outputs.entries()).filter(([relativePath, expected]) => {
      const file = path.join(root, relativePath);
      return !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== expected;
    }).map(([relativePath]) => relativePath);
    if (stale.length) {
      throw new Error("Generated files are out of date: " + stale.join(", ") + ". Run node scripts/generate-seo-pages.js.");
    }
    const orphans = orphanPages.concat(orphanChunks);
    if (orphans.length) {
      throw new Error("Obsolete generated files are still present: " + orphans.join(", ") + ". Run node scripts/generate-seo-pages.js.");
    }
    console.log("Verified " + outputs.size + " generated outputs are up to date without writing files.");
    return;
  }

  orphanPages.concat(orphanChunks).forEach((name) => fs.rmSync(path.join(root, name), { force: true }));
  outputs.forEach((content, relativePath) => {
    fs.writeFileSync(path.join(root, relativePath), content);
  });
  const skippedCategoryList = Array.from(skippedCategories.entries()).sort((a, b) => b[1] - a[1]);
  const skippedTotal = skippedForCity + skippedForPriceGuide +
    skippedCategoryList.reduce((sum, entry) => sum + entry[1], 0);
  console.log("Generated " + pageSlugs.length + " city×category pages and " + provinceEntries.length +
    " province pages from " +
    eligibleCount + " of " + businesses.length + " businesses across " + cities.length + " cities and " +
    categoryNames.length + " categories with guide support.");
  if (skippedTotal) {
    console.log("Skipped " + skippedTotal + " businesses without guide support: " +
      skippedCategoryList.reduce((sum, entry) => sum + entry[1], 0) + " in " +
      skippedCategoryList.length + " unsupported categories (" +
      skippedCategoryList.slice(0, 15).map(([name, count]) => name + ": " + count).join(", ") +
      (skippedCategoryList.length > 15 ? ", …" : "") + "), " +
      skippedForCity + " in cities without guide content, " +
      skippedForPriceGuide + " without a price guide for their city and category.");
  }
  console.log(pageSlugs.map((slug) => slug + ".html").join("\n"));
}

main();
