const ALLOWED_ORIGIN = "https://zeitounli.github.io";
const DATA_PATH = "data/businesses.json";
const PENDING_PATH = "data/pending-submissions.json";
// Contact-form messages live in a separate PRIVATE GitHub repository (CONTACT_REPO),
// never in this public site repository. Path inside that dedicated repository:
const CONTACT_MAILBOX_PATH = "contact-messages.json";
const MAX_BODY_BYTES = 65536;

class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");

  if (env.ALLOW_ALL === "1") {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400"
    };
  }

  if (!origin) {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400"
    };
  }

  if (origin !== ALLOWED_ORIGIN) return null;

  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validTags(tags) {
  return tags === undefined || (Array.isArray(tags) && tags.every((tag) => typeof tag === "string"));
}

function deterministicRating(seed) {
  const str = String(seed || "seed");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  const normalized = Math.abs(hash % 1000) / 1000;
  return Math.round((3.8 + normalized * 1.0) * 10) / 10;
}

function normalizePostalCode(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new Error("Postal code must be a string of 10 digits.");
  const normalized = value.trim()
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\s-]/g, "");
  if (!normalized) return undefined;
  if (!/^\d{10}$/.test(normalized)) throw new Error("Postal code must be exactly 10 digits.");
  return normalized;
}

function normalizeCoordinates(lat, lng) {
  const hasLat = lat !== undefined && lat !== null && lat !== "";
  const hasLng = lng !== undefined && lng !== null && lng !== "";
  if (!hasLat && !hasLng) return null;
  if (!hasLat || !hasLng) throw new Error("Latitude and longitude must be provided together.");
  if (typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error("Latitude must be a number between -90 and 90.");
  }
  if (typeof lng !== "number" || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error("Longitude must be a number between -180 and 180.");
  }
  return { lat, lng };
}

function normalizeBusiness(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid business data.");
  for (const language of ["fa", "en"]) {
    const content = input[language];
    if (!content || typeof content !== "object" || Array.isArray(content) ||
        !text(content.name) || !text(content.category) || !text(content.address) ||
        (content.description !== undefined && typeof content.description !== "string") ||
        !validTags(content.tags)) {
      throw new Error("Each language must include a name, category, and address.");
    }
  }
  let city;
  if (typeof input.city === "string" && input.city.trim()) {
    city = { fa: input.city.trim(), en: input.city.trim() };
  } else if (input.city && typeof input.city === "object" &&
      input.city.fa && input.city.en) {
    city = { fa: String(input.city.fa).trim(), en: String(input.city.en).trim() };
  } else {
    throw new Error("City must be a name or include Persian and English names.");
  }
  const tags = input.tags === undefined ? undefined : input.tags;
  if (!validTags(tags)) throw new Error("Tags must be an array of short strings.");
  if (input.phone !== undefined && typeof input.phone !== "string") {
    throw new Error("Phone must be a string.");
  }
  if (input.rating !== undefined &&
      (typeof input.rating !== "number" || !Number.isFinite(input.rating) || input.rating < 0 || input.rating > 5)) {
    throw new Error("Rating must be a number between 0 and 5.");
  }
  const postalCode = normalizePostalCode(input.postal_code);
  const coordinates = normalizeCoordinates(input.lat, input.lng);
  const id = input.id === undefined ? crypto.randomUUID() : input.id;
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error("ID must contain lowercase letters, numbers, and hyphens.");
  }
  const normalized = {
    id,
    phone: typeof input.phone === "string" ? input.phone.trim() : "",
    rating: input.rating === undefined ? 0 : input.rating,
    city
  };
  if (coordinates) {
    normalized.lat = coordinates.lat;
    normalized.lng = coordinates.lng;
  }
  if (postalCode) normalized.postal_code = postalCode;
  for (const language of ["fa", "en"]) {
    normalized[language] = {
      name: String(input[language].name).trim(),
      category: String(input[language].category).trim(),
      address: String(input[language].address).trim(),
      description: (input[language].description || "").trim(),
      tags: input[language].tags || tags || []
    };
  }
  return normalized;
}

function githubConfig(env) {
  const repo = env.GITHUB_REPO || "zeitounli/local-business-directory";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Invalid GitHub repository configuration.");
  return { repo, branch: env.GITHUB_BRANCH || "main" };
}

function githubHeaders(env, json = false) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "local-business-directory-worker"
  };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

// خواندن businesses.json: content برای فایل‌های کوچک، Git Data API blob برای فایل‌های بزرگ
function decodeBase64Text(value) {
  const binary = atob(String(value).replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder().decode(bytes);
}

async function readGitHubBusinesses(env) {
  const { repo, branch } = githubConfig(env);
  const url = `https://api.github.com/repos/${repo}/contents/${DATA_PATH}?ref=${encodeURIComponent(branch)}`;
  const response = await fetch(url, { headers: githubHeaders(env) });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`GitHub read failed: HTTP ${response.status} — ${errText.slice(0, 300)}`);
  }
  const file = await response.json();

  // ۱) فایل‌های کوچک: content به‌صورت base64 در همان پاسخ Contents API می‌آید.
  let contentText = null;
  if (file.encoding === "base64" && typeof file.content === "string" && file.content.length > 0) {
    contentText = decodeBase64Text(file.content);
  }

  // ۲) فایل‌های بزرگ (بیش از ۱ مگابایت): Contents API محتوا را خالی برمی‌گرداند.
  //    به‌جای download_url (که می‌تواند تا چند دقیقه نسخهٔ کش‌شدهٔ قدیمی را بدهد)
  //    همان blob را با SHA تغییرناپذیرش از Git Data API می‌خوانیم.
  if (!contentText) {
    if (!file.sha) throw new Error("GitHub did not return a blob SHA for businesses.json.");
    const blobRes = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${file.sha}`, {
      headers: githubHeaders(env)
    });
    if (!blobRes.ok) {
      const errText = await blobRes.text().catch(() => "");
      throw new Error(`GitHub blob read failed: HTTP ${blobRes.status} — ${errText.slice(0, 300)}`);
    }
    const blob = await blobRes.json();
    if (blob.encoding !== "base64" || typeof blob.content !== "string" || !blob.content) {
      throw new Error("GitHub returned an unsupported business file format.");
    }
    contentText = decodeBase64Text(blob.content);
  }

  let businesses;
  try {
    businesses = JSON.parse(contentText);
  } catch (err) {
    throw new Error(`businesses.json is not valid JSON: ${err.message}`);
  }
  if (!Array.isArray(businesses)) throw new Error("The business directory must be a JSON array.");
  return { businesses, sha: file.sha, repo, branch };
}

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

const DIRECTORY_CITY_FA = {
  tehran: "تهران",
  isfahan: "اصفهان",
  shiraz: "شیراز",
  mashhad: "مشهد",
  tabriz: "تبریز",
  karaj: "کرج",
  ahvaz: "اهواز",
  qom: "قم",
  rasht: "رشت",
  yazd: "یزد"
};
const PERSIAN_CITY_PATTERN = /^[\u0600-\u06FF\u200c\s-]+$/;
const MAX_ADD_ATTEMPTS = 3;

function normalizePersian(value) {
  return String(value || "").replace(/[يكى]/g, (character) => ({ "ي": "ی", "ك": "ک", "ى": "ی" }[character])).replace(/\u200c/g, "").replace(/\s+/g, " ").trim();
}

// نگهبان اسکیمای ژنراتور: رکورد باید شرح فارسی/انگلیسی غیرخالی و نام فارسی شهر داشته باشد،
// وگرنه صفحات SEO ساخته نمی‌شوند و ورک‌فلوهای Validate/Regenerate شکست می‌خورند.
function validateDirectoryBusiness(business) {
  for (const language of ["fa", "en"]) {
    if (!text(business[language].description)) {
      throw new Error(language === "fa"
        ? "Persian description (fa.description) is required."
        : "English description (en.description) is required.");
    }
  }
  const cityFa = business.city.fa;
  if (!text(cityFa) || !PERSIAN_CITY_PATTERN.test(cityFa)) {
    throw new Error("Persian city name (city.fa) must be written in Persian letters, for example تهران.");
  }
  const expectedCityFa = DIRECTORY_CITY_FA[business.city.en.toLowerCase()];
  if (expectedCityFa && normalizePersian(cityFa) !== normalizePersian(expectedCityFa)) {
    throw new Error(`city.fa must be the Persian name for ${business.city.en}: ${expectedCityFa}.`);
  }
}

async function addBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: "Business submissions are not configured." }, 503);
  const input = await readJson(request);
  let business;
  try {
    business = normalizeBusiness(input);
    validateDirectoryBusiness(business);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }
  for (let attempt = 1; attempt <= MAX_ADD_ATTEMPTS; attempt += 1) {
    const current = await readGitHubBusinesses(env);
    if (current.businesses.some((entry) => entry.id === business.id)) {
      return jsonResponse({ error: "A business with this ID already exists." }, 409);
    }
    const updated = [...current.businesses, business];
    const response = await fetch(
      `https://api.github.com/repos/${current.repo}/contents/${DATA_PATH}`,
      {
        method: "PUT",
        headers: githubHeaders(env, true),
        body: JSON.stringify({
          message: `Add business listing ${business.id}`,
          content: encodeBase64(`${JSON.stringify(updated, null, 2)}\n`),
          sha: current.sha,
          branch: current.branch
        })
      }
    );
    if (response.ok) {
      return jsonResponse({ ok: true, id: business.id }, 201);
    }
    if (response.status === 409 || response.status === 422) {
      if (attempt < MAX_ADD_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
        continue;
      }
      return jsonResponse({ error: "The directory changed while saving. Please retry." }, 409);
    }
    const errText = await response.text().catch(() => "");
    return jsonResponse({ error: `GitHub could not save: HTTP ${response.status} — ${errText.slice(0, 300)}` }, 502);
  }
  return jsonResponse({ error: "The directory changed while saving. Please retry." }, 409);
}

// ---- Direct publishing of website submissions -------------------------------
// A submission from advertise.html is validated, sanitized and appended straight
// to the matching data/provinces/IR-XX.json part (plus data/provinces/index.json)
// in ONE atomic Git Data API commit on the default branch, so the new business
// shows up in the city/province lists, search and map without manual approval.
// The worker also asks GitHub to run the "Regenerate SEO pages" workflow
// (search index, city pages, sitemap, Pages build), because commits made with
// GITHUB_TOKEN never trigger push workflows on their own.
const PROVINCES_DIR = "data/provinces";
const PROVINCES_INDEX_PATH = "data/provinces/index.json";
const SUBMISSIONS_LOG_PATH = "business-submissions-log.json";
const REGENERATE_WORKFLOW = "regenerate-seo.yml";
const SITE_PUBLIC_URL = "https://zeitounli.github.io/local-business-directory";

const SUBMIT_RATE_WINDOW_MS = 10 * 60 * 1000;
const SUBMIT_DEFAULT_RATE_LIMIT = 3;
const SUBMIT_MAX_ATTEMPTS = 3;
const SUBMIT_LIMITS = {
  name: 120, address: 300, description: 1500, phone: 40, city: 60, tag: 40, tags: 8
};
// Rough bounding box of Iran; a submitted pin outside of it is rejected.
const IRAN_BOUNDS = { minLat: 25, maxLat: 40, minLng: 43.5, maxLng: 63.5 };
const LATIN_CITY_PATTERN = /^[A-Za-z][A-Za-z\s.'’-]{1,60}$/;
const UNSAFE_TEXT_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const submitRateBuckets = new Map();

const ALLOWED_CATEGORIES = new Set([
  "Auto Parts", "Auto Repair", "Bakery", "Banking",
  "Barbershop", "Bookstore", "Butcher", "Café",
  "Car Dealership", "Cinema", "Clothing", "Cosmetics",
  "Dentist", "Doctor", "Dry Cleaner", "Electronics",
  "Flower Shop", "Fruits & Vegetables", "Furniture", "Gas Station",
  "Grocery Store", "Gym", "Hospital", "Hotel",
  "Jewelry", "Laundry", "Mobile Shop", "Optical Store",
  "Pharmacy", "Photography", "Printing", "Real Estate",
  "Restaurant", "School", "Shoe Store", "Sports Equipment",
  "Stationery", "Supermarket", "Swimming Pool", "Tailor",
  "Tire Shop", "Toy Store", "Travel Agency", "Veterinary",
]);

// Persian label shown by the site for every canonical category (matches js/i18n.js).
const CATEGORY_FA = {
  "Auto Parts": "لوازم یدکی خودرو",
  "Auto Repair": "تعمیرگاه خودرو",
  "Bakery": "نانوایی",
  "Banking": "خدمات بانکی",
  "Barbershop": "آرایشگاه",
  "Bookstore": "کتاب‌فروشی",
  "Butcher": "قصابی",
  "Café": "کافه",
  "Car Dealership": "نمایشگاه خودرو",
  "Cinema": "سینما",
  "Clothing": "پوشاک",
  "Cosmetics": "آرایشی‌بهداشتی",
  "Dentist": "دندان‌پزشک",
  "Doctor": "پزشک",
  "Dry Cleaner": "خشک‌شویی",
  "Electronics": "لوازم برقی",
  "Flower Shop": "گل‌فروشی",
  "Fruits & Vegetables": "میوه و سبزی‌فروشی",
  "Furniture": "مبلمان",
  "Gas Station": "پمپ بنزین",
  "Grocery Store": "خواربارفروشی",
  "Gym": "باشگاه بدنسازی",
  "Hospital": "بیمارستان",
  "Hotel": "هتل",
  "Jewelry": "طلافروشی",
  "Laundry": "لباس‌شویی",
  "Mobile Shop": "فروشگاه موبایل",
  "Optical Store": "عینک‌فروشی",
  "Pharmacy": "داروخانه",
  "Photography": "آتلیه عکاسی",
  "Printing": "چاپخانه",
  "Real Estate": "مشاور املاک",
  "Restaurant": "رستوران",
  "School": "مدرسه",
  "Shoe Store": "فروشگاه کفش",
  "Sports Equipment": "لوازم ورزشی",
  "Stationery": "لوازم‌التحریر",
  "Supermarket": "سوپرمارکت",
  "Swimming Pool": "استخر",
  "Tailor": "خیاطی",
  "Tire Shop": "لاستیک‌فروشی",
  "Toy Store": "اسباب‌بازی‌فروشی",
  "Travel Agency": "آژانس مسافرتی",
  "Veterinary": "دامپزشکی",
};

// Legacy form values (the old 160-option list) mapped onto the canonical 44 categories.
const CATEGORY_ALIASES = {
  "Fast Food": "Restaurant",
  "Coffee Shop": "Café",
  "Tea House": "Café",
  "Juice & Ice Cream": "Café",
  "Pastry Shop": "Bakery",
  "Kebab House": "Restaurant",
  "Pizza Shop": "Restaurant",
  "Sandwich Shop": "Restaurant",
  "Rice Store": "Grocery Store",
  "Poultry & Fish": "Butcher",
  "Dairy Shop": "Grocery Store",
  "Herbal Shop": "Pharmacy",
  "Spice Shop": "Grocery Store",
  "Nuts & Dried Fruits": "Grocery Store",
  "Beverage Store": "Grocery Store",
  "Bag Store": "Clothing",
  "Sportswear": "Clothing",
  "Bridal Shop": "Clothing",
  "Fabric Store": "Clothing",
  "Watch Shop": "Jewelry",
  "Perfume Shop": "Cosmetics",
  "Home Appliances": "Electronics",
  "Kitchenware": "Furniture",
  "Carpet Store": "Furniture",
  "Curtains": "Furniture",
  "Computer Store": "Electronics",
  "Gift Shop": "Stationery",
  "Bicycle Shop": "Sports Equipment",
  "Beauty Salon": "Barbershop",
  "Tattoo Studio": "Barbershop",
  "Massage": "Barbershop",
  "Bathhouse / Spa": "Gym",
  "Motorcycle Repair": "Auto Repair",
  "Appliance Repair": "Electronics",
  "Phone Repair": "Mobile Shop",
  "Computer Repair": "Electronics",
  "Watch Repair": "Jewelry",
  "Locksmith": "Auto Repair",
  "Shoe Repair": "Tailor",
  "Typing & Translation": "Printing",
  "Accounting": "Banking",
  "Lawyer": "Real Estate",
  "Engineering": "Real Estate",
  "Insurance": "Banking",
  "Exchange": "Banking",
  "Postal": "Banking",
  "Home Cleaning": "Laundry",
  "Cardiologist": "Doctor",
  "Pediatrician": "Doctor",
  "Dermatologist": "Doctor",
  "Gynecologist": "Doctor",
  "Ophthalmologist": "Doctor",
  "Physiotherapy": "Doctor",
  "Laboratory": "Hospital",
  "Radiology": "Hospital",
  "Sonography": "Hospital",
  "Clinic": "Hospital",
  "Psychology": "Doctor",
  "Family Counseling": "Doctor",
  "Traditional Medicine": "Doctor",
  "Midwifery": "Doctor",
  "Kindergarten": "School",
  "Language School": "School",
  "Driving School": "School",
  "Music School": "School",
  "Art School": "School",
  "Computer School": "School",
  "Test Prep": "School",
  "Vocational School": "School",
  "Private Tutor": "School",
  "Educational Consulting": "School",
  "Sports Club": "Gym",
  "Football Field": "Gym",
  "Sports Hall": "Gym",
  "Martial Arts": "Gym",
  "Yoga Studio": "Gym",
  "Pilates Studio": "Gym",
  "Amusement Park": "Cinema",
  "Playground": "Cinema",
  "Theater": "Cinema",
  "Museum": "Cinema",
  "Art Gallery": "Cinema",
  "Car Wash": "Auto Repair",
  "Parking": "Auto Repair",
  "Taxi Service": "Travel Agency",
  "Car Rental": "Travel Agency",
  "Motorcycle Shop": "Car Dealership",
  "Moving Company": "Travel Agency",
  "Hotel Apartment": "Hotel",
  "Guest House": "Hotel",
  "Inn": "Hotel",
  "Eco-lodge": "Hotel",
  "Tour Operator": "Travel Agency",
  "Company Office": "Real Estate",
  "Technical Office": "Real Estate",
  "Architecture Office": "Real Estate",
  "Engineering Office": "Real Estate",
  "Accounting Office": "Banking",
  "Law Office": "Real Estate",
  "Insurance Office": "Banking",
  "Employment Agency": "Real Estate",
  "Printing House": "Printing",
  "Publisher": "Printing",
  "News Agency": "Printing",
  "Workshop": "Tailor",
  "Wood Workshop": "Tailor",
  "Metal Workshop": "Tailor",
  "Sewing Workshop": "Tailor",
  "Shoe Workshop": "Tailor",
  "Gold Workshop": "Jewelry",
  "Pottery Workshop": "Furniture",
  "Glass Workshop": "Tailor",
  "Electrical Workshop": "Auto Repair",
  "Plumbing Workshop": "Auto Repair",
  "Welding Workshop": "Auto Repair",
  "Printing Workshop": "Printing",
  "Carpet Weaving": "Tailor",
};

// Old Persian option labels (legacy cached pages) mapped onto the canonical categories.
const CATEGORY_FA_ALIASES = {
  "رستوران": "Restaurant",
  "فست فود": "Restaurant",
  "کافه": "Café",
  "قهوه فروشی": "Café",
  "چای خانه": "Café",
  "آبمیوه و بستنی": "Café",
  "قنادی": "Bakery",
  "نانوایی": "Bakery",
  "کبابی": "Restaurant",
  "پیتزا فروشی": "Restaurant",
  "ساندویچ فروشی": "Restaurant",
  "برنج فروشی": "Grocery Store",
  "خواربار فروشی": "Grocery Store",
  "سوپرمارکت": "Supermarket",
  "میوه و سبزی فروشی": "Fruits & Vegetables",
  "قصابی": "Butcher",
  "مرغ و ماهی فروشی": "Butcher",
  "لبنیات فروشی": "Grocery Store",
  "عطاری": "Pharmacy",
  "ادویه فروشی": "Grocery Store",
  "خشکبار فروشی": "Grocery Store",
  "نوشیدنی فروشی": "Grocery Store",
  "پوشاک": "Clothing",
  "کفش فروشی": "Shoe Store",
  "کیف فروشی": "Clothing",
  "پوشاک ورزشی": "Clothing",
  "لباس عروس": "Clothing",
  "پارچه فروشی": "Clothing",
  "خیاطی": "Tailor",
  "طلا و جواهر": "Jewelry",
  "ساعت فروشی": "Jewelry",
  "عینک فروشی": "Optical Store",
  "لوازم آرایشی و بهداشتی": "Cosmetics",
  "عطر و ادکلن": "Cosmetics",
  "لوازم خانگی": "Electronics",
  "لوازم آشپزخانه": "Furniture",
  "مبلمان و دکوراسیون": "Furniture",
  "فرش و موکت": "Furniture",
  "پرده و پارچه": "Furniture",
  "لوازم برقی": "Electronics",
  "موبایل فروشی": "Mobile Shop",
  "کامپیوتر و لپ تاپ": "Electronics",
  "کتاب فروشی": "Bookstore",
  "لوازم التحریر": "Stationery",
  "اسباب بازی": "Toy Store",
  "گل فروشی": "Flower Shop",
  "هدیه فروشی": "Stationery",
  "لوازم ورزشی": "Sports Equipment",
  "دوچرخه فروشی": "Sports Equipment",
  "آرایشگاه مردانه": "Barbershop",
  "سالن زیبایی": "Barbershop",
  "خالکوبی": "Barbershop",
  "ماساژ": "Barbershop",
  "حمام و سونا": "Gym",
  "خشکشویی": "Dry Cleaner",
  "لباسشویی": "Laundry",
  "تعمیرگاه خودرو": "Auto Repair",
  "تعمیرگاه موتورسیکلت": "Auto Repair",
  "لوازم یدکی خودرو": "Auto Parts",
  "لاستیک فروشی": "Tire Shop",
  "تعمیر لوازم خانگی": "Electronics",
  "تعمیر موبایل": "Mobile Shop",
  "تعمیر کامپیوتر": "Electronics",
  "تعمیر ساعت": "Jewelry",
  "کلید سازی": "Auto Repair",
  "تعمیر کفش": "Tailor",
  "عکاسی": "Photography",
  "چاپ و تبلیغات": "Printing",
  "تایپ و ترجمه": "Printing",
  "حسابداری": "Banking",
  "وکالت": "Real Estate",
  "مهندسی و معماری": "Real Estate",
  "مشاور املاک": "Real Estate",
  "بیمه": "Banking",
  "صرافی": "Banking",
  "خدمات بانکی": "Banking",
  "خدمات پستی": "Banking",
  "نظافت منزل": "Laundry",
  "داروخانه": "Pharmacy",
  "پزشک عمومی": "Doctor",
  "دندانپزشکی": "Dentist",
  "متخصص قلب": "Doctor",
  "متخصص اطفال": "Doctor",
  "متخصص پوست": "Doctor",
  "متخصص زنان": "Doctor",
  "متخصص چشم": "Doctor",
  "فیزیوتراپی": "Doctor",
  "آزمایشگاه": "Hospital",
  "رادیولوژی": "Hospital",
  "سونوگرافی": "Hospital",
  "کلینیک": "Hospital",
  "بیمارستان": "Hospital",
  "دامپزشکی": "Veterinary",
  "روانشناسی": "Doctor",
  "مشاوره خانواده": "Doctor",
  "طب سنتی": "Doctor",
  "مامایی": "Doctor",
  "مهدکودک": "School",
  "دبستان / دبیرستان": "School",
  "آموزشگاه زبان": "School",
  "آموزشگاه رانندگی": "School",
  "آموزشگاه موسیقی": "School",
  "آموزشگاه هنر": "School",
  "آموزشگاه کامپیوتر": "School",
  "آموزشگاه کنکور": "School",
  "آموزشگاه فنی وحرفه ای": "School",
  "مربی خصوصی": "School",
  "مشاوره تحصیلی": "School",
  "باشگاه بدنسازی": "Gym",
  "استخر": "Swimming Pool",
  "باشگاه ورزشی": "Gym",
  "زمین فوتبال": "Gym",
  "سالن ورزشی": "Gym",
  "باشگاه رزمی": "Gym",
  "باشگاه یوگا": "Gym",
  "باشگاه پیلاتس": "Gym",
  "شهربازی": "Cinema",
  "پارک بازی": "Cinema",
  "سینما": "Cinema",
  "تئاتر": "Cinema",
  "موزه": "Cinema",
  "گالری هنری": "Cinema",
  "نمایشگاه خودرو": "Car Dealership",
  "کارواش": "Auto Repair",
  "پارکینگ": "Auto Repair",
  "تاکسی سرویس": "Travel Agency",
  "اجاره خودرو": "Travel Agency",
  "موتورسیکلت فروشی": "Car Dealership",
  "باربری": "Travel Agency",
  "هتل": "Hotel",
  "هتل آپارتمان": "Hotel",
  "مهمان پذیر": "Hotel",
  "مسافرخانه": "Hotel",
  "اقامتگاه بوم گردی": "Hotel",
  "آژانس مسافرتی": "Travel Agency",
  "تور گردشگری": "Travel Agency",
  "دفتر شرکت": "Real Estate",
  "دفتر فنی": "Real Estate",
  "دفتر معماری": "Real Estate",
  "دفتر مهندسی": "Real Estate",
  "دفتر حسابداری": "Banking",
  "دفتر وکالت": "Real Estate",
  "دفتر بیمه": "Banking",
  "دفتر استخدام": "Real Estate",
  "چاپخانه": "Printing",
  "انتشارات": "Printing",
  "خبرگزاری": "Printing",
  "کارگاه تولیدی": "Tailor",
  "کارگاه چوب": "Tailor",
  "کارگاه فلز": "Tailor",
  "کارگاه خیاطی": "Tailor",
  "کارگاه کفش": "Tailor",
  "کارگاه طلا": "Jewelry",
  "کارگاه سفال": "Furniture",
  "کارگاه شیشه": "Tailor",
  "کارگاه برق": "Auto Repair",
  "کارگاه لوله کشی": "Auto Repair",
  "کارگاه جوشکاری": "Auto Repair",
  "کارگاه چاپ": "Printing",
  "کارگاه قالی بافی": "Tailor",
  "آرایشگاه": "Barbershop",
  "کتاب‌فروشی": "Bookstore",
  "آرایشی‌بهداشتی": "Cosmetics",
  "دندان‌پزشک": "Dentist",
  "پزشک": "Doctor",
  "خشک‌شویی": "Dry Cleaner",
  "گل‌فروشی": "Flower Shop",
  "میوه و سبزی‌فروشی": "Fruits & Vegetables",
  "مبلمان": "Furniture",
  "پمپ بنزین": "Gas Station",
  "خواربارفروشی": "Grocery Store",
  "طلافروشی": "Jewelry",
  "لباس‌شویی": "Laundry",
  "فروشگاه موبایل": "Mobile Shop",
  "عینک‌فروشی": "Optical Store",
  "آتلیه عکاسی": "Photography",
  "مدرسه": "School",
  "فروشگاه کفش": "Shoe Store",
  "لوازم‌التحریر": "Stationery",
  "لاستیک‌فروشی": "Tire Shop",
  "اسباب‌بازی‌فروشی": "Toy Store",
};


class PublicSubmitError extends Error {
  constructor(field, message, status = 400, extra = {}) {
    super(message);
    this.field = field;
    this.status = status;
    this.extra = extra;
  }
}

function submitRateLimit(env) {
  const value = Number(env.SUBMIT_RATE_LIMIT);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : SUBMIT_DEFAULT_RATE_LIMIT;
}

// Best-effort per-isolate throttle keyed by Cloudflare's client IP header.
function submitRateLimited(request, env) {
  const limit = submitRateLimit(env);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const bucket = submitRateBuckets.get(ip);
  if (!bucket || now - bucket.start >= SUBMIT_RATE_WINDOW_MS) {
    submitRateBuckets.set(ip, { start: now, count: 1 });
    if (submitRateBuckets.size > 5000) {
      for (const [key, entry] of submitRateBuckets) {
        if (now - entry.start >= SUBMIT_RATE_WINDOW_MS) submitRateBuckets.delete(key);
      }
    }
    return false;
  }
  if (bucket.count >= limit) return true;
  bucket.count += 1;
  return false;
}

function normalizeDigitsText(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

// Strips control characters and bidi overrides, collapses whitespace.
function cleanUserText(value) {
  return String(value ?? "").replace(UNSAFE_TEXT_PATTERN, " ").replace(/\s+/g, " ").trim();
}

// Comparison key for business names in Persian or English: unifies Arabic/Persian
// letter variants and ZWNJ, drops punctuation and case.
function nameKey(value) {
  return cleanUserText(value)
    .replace(/[يىئ]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ۀة]/g, "ه")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[\u200c\u200d\u0640]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

// Same as nameKey but also ignores word spacing, for city names such as
// "Bandar-e Abbas" / "Bandar Abbas" or "گنبد کاووس" / "گنبدکاووس".
function looseCityKey(value) {
  return nameKey(value).replace(/ /g, "");
}

function canonicalPersianCity(value) {
  return cleanUserText(value).replace(/[يى]/g, "ی").replace(/ك/g, "ک");
}

function phoneTailDigits(value) {
  const digits = normalizeDigitsText(value).replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function randomSuffix() {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function resolveCategory(raw) {
  const value = cleanUserText(raw);
  if (!value) return null;
  if (ALLOWED_CATEGORIES.has(value)) return value;
  if (CATEGORY_ALIASES[value]) return CATEGORY_ALIASES[value];
  const lower = value.toLowerCase();
  for (const category of ALLOWED_CATEGORIES) {
    if (category.toLowerCase() === lower) return category;
  }
  const faLabel = value.replace(/\u200c/g, " ").replace(/\s+/g, " ");
  if (CATEGORY_FA_ALIASES[value]) return CATEGORY_FA_ALIASES[value];
  if (CATEGORY_FA_ALIASES[faLabel]) return CATEGORY_FA_ALIASES[faLabel];
  return null;
}

// Validates and sanitizes the public form payload. Throws PublicSubmitError with
// a user-facing Persian message; never touches GitHub.
function preparePublicSubmission(input) {
  const fail = (field, message) => { throw new PublicSubmitError(field, message); };
  const str = (value) => (typeof value === "string" ? value : "");
  const fa = input.fa && typeof input.fa === "object" && !Array.isArray(input.fa) ? input.fa : {};
  const en = input.en && typeof input.en === "object" && !Array.isArray(input.en) ? input.en : {};
  const blankish = (value) => !value || /^[-—–_.,،\s]+$/.test(value);

  const category = resolveCategory(str(en.category)) || resolveCategory(str(fa.category));
  if (!category) {
    fail("category", "دسته‌بندی انتخابی معتبر نیست؛ یکی از دسته‌های فهرست را انتخاب کنید.");
  }

  const province = cleanUserText(str(input.province));
  if (!province) fail("province", "استان را انتخاب کنید.");

  const cityInput = typeof input.city === "string"
    ? { fa: input.city, en: input.city }
    : (input.city && typeof input.city === "object" && !Array.isArray(input.city) ? input.city : {});
  const cityFa = canonicalPersianCity(str(cityInput.fa));
  if (!cityFa || cityFa.length > SUBMIT_LIMITS.city || !PERSIAN_CITY_PATTERN.test(cityFa)) {
    fail("city_fa", "شهر را به فارسی انتخاب کنید.");
  }
  const cityEn = cleanUserText(str(cityInput.en));
  if (!cityEn || !LATIN_CITY_PATTERN.test(cityEn)) {
    fail("city_en", "نام انگلیسی شهر را با حروف انگلیسی وارد کنید (مثلاً Gonbad-e Qabus).");
  }

  const nameFa = cleanUserText(str(fa.name)) || CATEGORY_FA[category];
  const nameEn = cleanUserText(str(en.name)) || category;
  if (nameFa.length < 2 || nameFa.length > SUBMIT_LIMITS.name) {
    fail("name_fa", `نام فارسی کسب‌وکار باید بین ۲ تا ${SUBMIT_LIMITS.name} نویسه باشد.`);
  }
  if (nameEn.length < 2 || nameEn.length > SUBMIT_LIMITS.name) {
    fail("name_en", `نام انگلیسی کسب‌وکار باید بین ۲ تا ${SUBMIT_LIMITS.name} نویسه باشد.`);
  }

  let addressFa = cleanUserText(str(fa.address));
  let addressEn = cleanUserText(str(en.address));
  if (blankish(addressFa)) addressFa = cityFa;
  if (blankish(addressEn)) addressEn = cityEn;
  if (addressFa.length > SUBMIT_LIMITS.address) {
    fail("address_fa", `آدرس فارسی طولانی است (حداکثر ${SUBMIT_LIMITS.address} نویسه).`);
  }
  if (addressEn.length > SUBMIT_LIMITS.address) {
    fail("address_en", `آدرس انگلیسی طولانی است (حداکثر ${SUBMIT_LIMITS.address} نویسه).`);
  }

  let descriptionFa = cleanUserText(str(fa.description));
  let descriptionEn = cleanUserText(str(en.description));
  if (!descriptionFa) {
    descriptionFa = `${nameFa} در ${cityFa}${addressFa !== cityFa ? `، ${addressFa}` : ""}.`;
  }
  if (!descriptionEn) {
    descriptionEn = `${nameEn} in ${cityEn}${addressEn !== cityEn ? `, ${addressEn}` : ""}.`;
  }
  if (descriptionFa.length > SUBMIT_LIMITS.description) {
    fail("description_fa", `توضیحات فارسی طولانی است (حداکثر ${SUBMIT_LIMITS.description} نویسه).`);
  }
  if (descriptionEn.length > SUBMIT_LIMITS.description) {
    fail("description_en", `توضیحات انگلیسی طولانی است (حداکثر ${SUBMIT_LIMITS.description} نویسه).`);
  }

  let phone = normalizeDigitsText(cleanUserText(str(input.phone)));
  if (phone) {
    if (phone.length > SUBMIT_LIMITS.phone || !/^\+?[0-9][0-9\s\-()]{6,29}$/.test(phone)) {
      fail("phone", "شماره تماس معتبر نیست؛ مثلاً ۰۹۳۷۰۹۰۶۹۴۲.");
    }
    phone = phone.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
  }

  let postalCode;
  try {
    postalCode = normalizePostalCode(typeof input.postal_code === "number" ? String(input.postal_code) : input.postal_code);
  } catch (error) {
    fail("postal_code", "کد پستی باید دقیقاً ۱۰ رقم باشد.");
  }

  let coords = null;
  const hasLat = input.lat !== undefined && input.lat !== null && input.lat !== "";
  const hasLng = input.lng !== undefined && input.lng !== null && input.lng !== "";
  if (hasLat || hasLng) {
    if (!hasLat || !hasLng) {
      fail("lat", "موقعیت روی نقشه کامل نیست؛ هر دو مختصات lat و lng لازم است.");
    }
    const lat = Number(input.lat);
    const lng = Number(input.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      fail("lat", "مختصات موقعیت باید عدد باشد.");
    }
    if (lat < IRAN_BOUNDS.minLat || lat > IRAN_BOUNDS.maxLat ||
        lng < IRAN_BOUNDS.minLng || lng > IRAN_BOUNDS.maxLng) {
      fail("lat", "موقعیت انتخاب‌شده باید داخل ایران باشد.");
    }
    coords = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  }

  if (input.tags !== undefined && input.tags !== null && !Array.isArray(input.tags)) {
    fail("tags", "تگ‌ها باید فهرستی از واژه‌ها باشند.");
  }
  // ✏️ تغییر ۱: هر زبان لیست تگ خودش را دارد (manage.html دو لیست جدا می‌فرستد).
  // فرم‌های قدیمی فقط یک لیست tags سراسری می‌فرستادند — همان برای هر دو زبان استفاده می‌شود.
  const cleanTags = (list) => {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const tag of list) {
      if (typeof tag !== "string") continue;
      const clean = cleanUserText(tag).slice(0, SUBMIT_LIMITS.tag).trim();
      if (clean && !out.includes(clean)) out.push(clean);
      if (out.length >= SUBMIT_LIMITS.tags) break;
    }
    return out;
  };
  const legacyTags = Array.isArray(input.tags) ? input.tags : null;
  const faTags = cleanTags(Array.isArray(fa.tags) ? fa.tags : (legacyTags || []));
  const enTags = cleanTags(Array.isArray(en.tags) ? en.tags : (legacyTags || faTags));

  return {
    province, category, nameFa, nameEn, city: { fa: cityFa, en: cityEn },
    addressFa, addressEn, descriptionFa, descriptionEn, phone, postalCode, coords,
    faTags, enTags
  };
}

// ---- GitHub Git Data API helpers (one atomic commit per submission) ---------
async function readGitBlobText(env, repo, sha) {
  const response = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${sha}`, {
    headers: githubHeaders(env)
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`GitHub blob read failed: HTTP ${response.status} — ${errText.slice(0, 200)}`);
  }
  const blob = await response.json();
  if (blob.encoding !== "base64" || typeof blob.content !== "string" || !blob.content) {
    throw new Error("GitHub returned an unsupported blob format.");
  }
  return decodeBase64Text(blob.content);
}

async function readPublishSnapshot(env, repo, refPath) {
  const refRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${refPath}`, {
    headers: githubHeaders(env)
  });
  if (!refRes.ok) {
    const errText = await refRes.text().catch(() => "");
    throw new Error(`GitHub branch read failed: HTTP ${refRes.status} — ${errText.slice(0, 200)}`);
  }
  const ref = await refRes.json();
  const headSha = ref.object && ref.object.sha;
  if (!headSha) throw new Error("GitHub did not return the branch head commit.");

  const commitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits/${headSha}`, {
    headers: githubHeaders(env)
  });
  if (!commitRes.ok) {
    throw new Error(`GitHub commit read failed: HTTP ${commitRes.status}`);
  }
  const commit = await commitRes.json();
  const treeSha = commit.tree && commit.tree.sha;
  if (!treeSha) throw new Error("GitHub did not return the head tree.");

  const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees/${treeSha}?recursive=1`, {
    headers: githubHeaders(env)
  });
  if (!treeRes.ok) {
    throw new Error(`GitHub tree read failed: HTTP ${treeRes.status}`);
  }
  const tree = await treeRes.json();
  if (tree.truncated) throw new Error("GitHub returned a truncated repository tree.");
  const files = new Map();
  for (const entry of tree.tree || []) {
    if (entry.type === "blob") files.set(entry.path, entry.sha);
  }
  return { headSha, treeSha, files };
}

async function createGitBlob(env, repo, textContent) {
  const response = await fetch(`https://api.github.com/repos/${repo}/git/blobs`, {
    method: "POST",
    headers: githubHeaders(env, true),
    body: JSON.stringify({ content: encodeBase64(textContent), encoding: "base64" })
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`GitHub blob create failed: HTTP ${response.status} — ${errText.slice(0, 200)}`);
  }
  const blob = await response.json();
  if (!blob.sha) throw new Error("GitHub did not return the new blob SHA.");
  return blob.sha;
}

function pickCity(cityStats, cityFa, cityEn) {
  const faKey = looseCityKey(cityFa);
  const enKey = looseCityKey(cityEn);
  let best = null;
  let bestScore = -1;
  for (const stat of cityStats.values()) {
    const faMatch = looseCityKey(stat.fa) === faKey;
    const enMatch = looseCityKey(stat.en) === enKey;
    if (!faMatch && !enMatch) continue;
    // Exact pair match first, then the most frequent spelling in this province.
    const score = (faMatch && enMatch ? 100000 : 0) + stat.count * 2 + (faMatch ? 1 : 0) + (enMatch ? 1 : 0);
    if (score > bestScore) {
      best = stat;
      bestScore = score;
    }
  }
  return best;
}

// Appends the record to the province's last data part and updates the manifest
// in a single commit. Retries against fresh data when the branch moved.
async function publishDirectSubmission(prepared, env, owner = null) {
  const { repo, branch } = githubConfig(env);
  const refPath = branch.split("/").map(encodeURIComponent).join("/");
  for (let attempt = 1; attempt <= SUBMIT_MAX_ATTEMPTS; attempt += 1) {
    const snapshot = await readPublishSnapshot(env, repo, refPath);

    const indexSha = snapshot.files.get(PROVINCES_INDEX_PATH);
    if (!indexSha) throw new Error("The province manifest is missing from the repository.");
    let index;
    try {
      index = JSON.parse(await readGitBlobText(env, repo, indexSha));
    } catch (error) {
      throw new Error(`data/provinces/index.json is not valid JSON: ${error.message}`);
    }
    const provinces = Array.isArray(index.provinces) ? index.provinces : [];
    const wanted = nameKey(prepared.province);
    const province = provinces.find((item) => {
      if (!item) return false;
      return nameKey(item.fa) === wanted ||
        String(item.slug || "").toLowerCase() === prepared.province.toLowerCase() ||
        String(item.code || "").toLowerCase() === prepared.province.toLowerCase() ||
        looseCityKey(item.en) === looseCityKey(prepared.province);
    });
    if (!province) {
      throw new PublicSubmitError("province", "استان انتخاب‌شده در فهرست سایت پیدا نشد.");
    }

    const files = Array.isArray(province.files) && province.files.length
      ? province.files
      : [province.file];
    const lastFile = files[files.length - 1];
    const lastPath = `${PROVINCES_DIR}/${lastFile}`;

    // Walk every part: the last one is kept for the append, the earlier ones are
    // only scanned for duplicate detection and city spellings, then dropped.
    const cityStats = new Map();
    const ids = new Set();
    const names = new Map();
    const phones = new Map();
    const postals = new Map();
    let lastRecords = null;
    for (const file of files) {
      const path = `${PROVINCES_DIR}/${file}`;
      const sha = snapshot.files.get(path);
      if (!sha) throw new Error(`${path} is listed in the manifest but missing from the repository.`);
      const parsed = JSON.parse(await readGitBlobText(env, repo, sha));
      if (!Array.isArray(parsed)) throw new Error(`${path} is not a JSON array.`);
      for (const record of parsed) {
        if (!record || typeof record !== "object") continue;
        if (record.id) ids.add(record.id);
        const city = record.city && typeof record.city === "object" ? record.city : {};
        if (typeof city.fa === "string" && typeof city.en === "string") {
          const statKey = `${city.fa}\u0000${city.en}`;
          const stat = cityStats.get(statKey);
          if (stat) stat.count += 1;
          else cityStats.set(statKey, { fa: city.fa, en: city.en, count: 1 });
        }
        const entry = { id: record.id, name: record.fa && record.fa.name, cityEn: city.en };
        for (const language of ["fa", "en"]) {
          const key = nameKey(record[language] && record[language].name);
          if (!key) continue;
          const list = names.get(key);
          if (list) list.push(entry);
          else names.set(key, [entry]);
        }
        const phoneKeyValue = phoneTailDigits(record.phone);
        if (phoneKeyValue && !phones.has(phoneKeyValue)) phones.set(phoneKeyValue, entry);
        if (typeof record.postal_code === "string" && record.postal_code && !postals.has(record.postal_code)) {
          postals.set(record.postal_code, entry);
        }
      }
      if (file === lastFile) lastRecords = parsed;
    }
    if (!lastRecords) lastRecords = [];

    const existingCity = pickCity(cityStats, prepared.city.fa, prepared.city.en);
    const city = existingCity
      ? { fa: existingCity.fa, en: existingCity.en }
      : { fa: prepared.city.fa, en: prepared.city.en };

    const nameFaKey = nameKey(prepared.nameFa);
    const nameEnKey = nameKey(prepared.nameEn);
    const phoneKey = phoneTailDigits(prepared.phone);
    const postal = prepared.postalCode || "";
    const duplicate =
      [...(names.get(nameFaKey) || []), ...(names.get(nameEnKey) || [])].find((entry) => entry.cityEn === city.en) ||
      (phoneKey ? phones.get(phoneKey) : null) ||
      (postal ? postals.get(postal) : null);
    if (duplicate) {
      throw new PublicSubmitError(
        "duplicate",
        `این کسب‌وکار قبلاً در فهرست ثبت شده است: «${duplicate.name || prepared.nameFa}»`,
        409,
        { existingId: duplicate.id || null }
      );
    }

    const nowIso = new Date().toISOString();
    const codeSuffix = String(province.code || "IR-00").slice(3).toLowerCase();
    const slugBase = slug(prepared.nameEn).slice(0, 40).replace(/-+$/g, "") || "place";
    let id;
    do {
      id = `ir-${codeSuffix}-manual-${slugBase}-${randomSuffix()}`;
    } while (ids.has(id));

    const record = { id, phone: prepared.phone, rating: deterministicRating(id), city };
    if (prepared.coords) {
      record.lat = prepared.coords.lat;
      record.lng = prepared.coords.lng;
    }
    if (postal) record.postal_code = postal;
    // ✏️ تغییر ۲: هر زبان لیست تگ خودش را می‌گیرد
    record.fa = {
      name: prepared.nameFa,
      category: prepared.category,
      address: prepared.addressFa,
      description: prepared.descriptionFa,
      tags: prepared.faTags.slice()
    };
    record.en = {
      name: prepared.nameEn,
      category: prepared.category,
      address: prepared.addressEn,
      description: prepared.descriptionEn,
      tags: prepared.enTags.slice()
    };
    record.source = "website-form";
    record.submittedAt = nowIso;
    // Only the SHA-256 of the owner token is stored in the public record; the
    // raw token is returned once in the management link (manage.html).
    if (owner && owner.tokenHash) record.ownerHash = owner.tokenHash;

    // Record order inside a part is not significant (validate-site.py only checks
    // ids and counts), so the record is simply appended to the last
    part.
    lastRecords.push(record);
    province.count = (Number(province.count) || 0) + 1;
    index.total = (Number(index.total) || 0) + 1;
    index.updatedAt = nowIso;
    if (!existingCity) {
      const cities = new Set(Array.isArray(province.cities) ? province.cities : []);
      cities.add(city.en);
      province.cities = Array.from(cities).sort();
    }

    const partText = `[\n${lastRecords.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`;
    const indexText = `${JSON.stringify(index, null, 2)}\n`;
    const partBlobSha = await createGitBlob(env, repo, partText);
    const indexBlobSha = await createGitBlob(env, repo, indexText);

    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees`, {
      method: "POST",
      headers: githubHeaders(env, true),
      body: JSON.stringify({
        base_tree: snapshot.treeSha,
        tree: [
          { path: lastPath, mode: "100644", type: "blob", sha: partBlobSha },
          { path: PROVINCES_INDEX_PATH, mode: "100644", type: "blob", sha: indexBlobSha }
        ]
      })
    });
    if (!treeRes.ok) {
      const errText = await treeRes.text().catch(() => "");
      throw new Error(`GitHub tree create failed: HTTP ${treeRes.status} — ${errText.slice(0, 200)}`);
    }
    const newTree = await treeRes.json();
    if (!newTree.sha) throw new Error("GitHub did not return the new tree SHA.");

    const commitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits`, {
      method: "POST",
      headers: githubHeaders(env, true),
      body: JSON.stringify({
        message: `feat(directory): publish website submission "${prepared.nameFa}" (${province.code}, ${city.en})`,
        tree: newTree.sha,
        parents: [snapshot.headSha]
      })
    });
    if (!commitRes.ok) {
      const errText = await commitRes.text().catch(() => "");
      throw new Error(`GitHub commit create failed: HTTP ${commitRes.status} — ${errText.slice(0, 200)}`);
    }
    const newCommit = await commitRes.json();
    if (!newCommit.sha) throw new Error("GitHub did not return the new commit SHA.");

    const patchRes = await fetch(`https://api.github.com/repos/${repo}/git/refs/heads/${refPath}`, {
      method: "PATCH",
      headers: githubHeaders(env, true),
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    });
    if (patchRes.ok) {
      return { record, province: { code: province.code, fa: province.fa, en: province.en }, repo, commit: newCommit.sha };
    }
    if (patchRes.status === 409 || patchRes.status === 422) {
      if (attempt < SUBMIT_MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
        continue;
      }
      throw new PublicSubmitError("conflict", "فهرست همین لحظه در حال به‌روزرسانی بود؛ لطفاً چند لحظه بعد دوباره ارسال کنید.", 409);
    }
    const errText = await patchRes.text().catch(() => "");
    throw new Error(`GitHub ref update failed: HTTP ${patchRes.status} — ${errText.slice(0, 200)}`);
  }
  throw new PublicSubmitError("conflict", "فهرست همین لحظه در حال به‌روزرسانی بود؛ لطفاً چند لحظه بعد دوباره ارسال کنید.", 409);
}

// Asks GitHub to run the SEO regeneration workflow (search index, city pages,
// sitemap, Pages build). Best effort: a missing Actions permission must never
// undo a published submission.
async function dispatchRegeneration(env, repo) {
  const branch = env.GITHUB_BRANCH || "main";
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${REGENERATE_WORKFLOW}/dispatches`,
      { method: "POST", headers: githubHeaders(env, true), body: JSON.stringify({ ref: branch }) }
    );
    if (!response.ok && response.status !== 204) {
      const errText = await response.text().catch(() => "");
      console.error(`[Direct publish] Could not dispatch ${REGENERATE_WORKFLOW}: HTTP ${response.status} — ${errText.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[Direct publish] Could not dispatch ${REGENERATE_WORKFLOW}: ${error && error.message ? error.message : error}`);
    return false;
  }
}

// Private audit log (rollback trail) in the CONTACT_REPO private repository.
async function appendSubmissionLog(env, entry) {
  const mailbox = contactMailboxConfig(env);
  if (!mailbox.ok) return { ok: false, error: mailbox.reason };
  return saveContactMessage(
    mailbox,
    entry,
    SUBMISSIONS_LOG_PATH,
    `Log published business submission ${entry.id}`
  );
}

async function submitBusiness(request, env) {
  if (!env.GITHUB_TOKEN) {
    return jsonResponse({ error: "ثبت مستقیم هنوز روی سرور فعال نشده است." }, 503);
  }
  const input = await readJson(request);
  // Honeypot: bots that fill the hidden "website" field get a fake success and
  // nothing is written to the directory.
  if (typeof input.website === "string" && input.website.trim()) {
    return jsonResponse({ ok: true }, 201);
  }
  if (submitRateLimited(request, env)) {
    return jsonResponse(
      { error: "تعداد ثبت‌ها زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." },
      429,
      { "Retry-After": String(Math.ceil(SUBMIT_RATE_WINDOW_MS / 1000)) }
    );
  }
  let prepared;
  try {
    prepared = preparePublicSubmission(input);
  } catch (error) {
    if (error instanceof PublicSubmitError) {
      return jsonResponse({ error: error.message, field: error.field, ...error.extra }, error.status);
    }
    throw error;
  }

  const ownerToken = generateOwnerToken();
  const ownerHash = await sha256Hex(ownerToken);

  let published;
  try {
    published = await publishDirectSubmission(prepared, env, { tokenHash: ownerHash });
  } catch (error) {
    if (error instanceof PublicSubmitError) {
      return jsonResponse({ error: error.message, field: error.field, ...error.extra }, error.status);
    }
    throw error;
  }

  let logged = false;
  try {
    const logResult = await appendSubmissionLog(env, {
      id: published.record.id,
      at: published.record.submittedAt,
      action: "published",
      commit: published.commit,
      province: published.province.code,
      record: published.record,
      ip: request.headers.get("CF-Connecting-IP") || "",
      userAgent: String(request.headers.get("User-Agent") || "").slice(0, 200)
    });
    logged = Boolean(logResult && logResult.ok);
    if (!logged) {
      console.error(`[Direct publish] Audit log entry for ${published.record.id} was not stored: ${logResult && logResult.error}`);
    }
  } catch (error) {
    console.error(`[Direct publish] Audit log entry for ${published.record.id} failed: ${error && error.message ? error.message : error}`);
  }

  const regenerating = await dispatchRegeneration(env, published.repo);

  return jsonResponse({
    ok: true,
    id: published.record.id,
    name: published.record.fa.name,
    city: published.record.city,
    province: { code: published.province.code, fa: published.province.fa },
    url: `${SITE_PUBLIC_URL}/business.html?id=${encodeURIComponent(published.record.id)}`,
    manage: {
      url: `${SITE_PUBLIC_URL}/manage.html?id=${encodeURIComponent(published.record.id)}&token=${ownerToken}`,
      token: ownerToken
    },
    commit: published.commit,
    logged,
    regenerating
  }, 201);
}

// ---- Business self-service: owner edit/delete and verified change requests ----
// A published record only carries a SHA-256 hash of its owner token (ownerHash).
// The raw token exists only in the management link returned once at submit
// time, so reading data/provinces never leaks a way to edit a listing. Listings
// imported from OpenStreetMap have no token; their owners confirm an email
// address with a 6-digit code and the request is logged + emailed to the admin.
const OWNER_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const OWNER_HASH_PATTERN = /^[0-9a-f]{64}$/;
const BUSINESS_ID_PATTERN = /^ir-\d\d-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DELETE_CONFIRM_PHRASE = "DELETE";
const MANAGE_RATE_WINDOW_MS = 10 * 60 * 1000;
const MANAGE_DEFAULT_WRITE_LIMIT = 10;
const MANAGE_DEFAULT_LOOKUP_LIMIT = 60;
const MANAGE_DEFAULT_CODE_LIMIT = 5;
const MANAGE_DEFAULT_CODE_EMAIL_LIMIT = 3;
const VERIFY_CODE_WINDOW_MS = 10 * 60 * 1000;
const VERIFY_CODE_TTL_MINUTES = 20;
const MANAGE_NOT_READY = "سرویس مدیریت کسب‌وکار هنوز روی سرور فعال نشده است؛ لطفاً بعداً دوباره تلاش کنید.";
const manageWriteBuckets = new Map();
const manageLookupBuckets = new Map();
const manageCodeBuckets = new Map();
const manageCodeEmailBuckets = new Map();

function envLimit(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function throttleBuckets(store, key, limit, windowMs) {
  const now = Date.now();
  const bucket = store.get(key);
  if (!bucket || now - bucket.start >= windowMs) {
    store.set(key, { start: now, count: 1 });
    if (store.size > 5000) {
      for (const [entryKey, entry] of store) {
        if (now - entry.start >= windowMs) store.delete(entryKey);
      }
    }
    return false;
  }
  if (bucket.count >= limit) return true;
  bucket.count += 1;
  return false;
}

function clientKey(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function bytesToHex(bytes) {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return bytesToHex(new Uint8Array(digest));
}

async function hmacSha256Hex(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(value)));
  return bytesToHex(new Uint8Array(signature));
}

// 32 random bytes encoded as base64url without padding (43 characters).
function generateOwnerToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function safeEqualText(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

function normalizeBusinessId(value) {
  const id = typeof value === "string" ? value.trim().toLowerCase() : "";
  return id.length <= 120 && BUSINESS_ID_PATTERN.test(id) ? id : "";
}

function provinceCodeFromBusinessId(id) {
  const match = /^ir-(\d\d)-/.exec(String(id || ""));
  return match ? `IR-${match[1]}` : "";
}

function normalizeEmailAddress(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= CONTACT_LIMITS.email && EMAIL_PATTERN.test(email) && !/[\r\n]/.test(email) ? email : "";
}

function normalizeVerificationCode(value) {
  const code = normalizeDigitsText(String(value ?? "")).replace(/\s+/g, "");
  return /^\d{6}$/.test(code) ? code : "";
}

function ownerHashOf(record) {
  const hash = record && typeof record.ownerHash === "string" ? record.ownerHash.toLowerCase() : "";
  return OWNER_HASH_PATTERN.test(hash) ? hash : "";
}

function locateRecordInParts(parts, businessId) {
  for (const part of parts) {
    const position = part.records.findIndex((item) => item && item.id === businessId);
    if (position >= 0) return { part, position, record: part.records[position] };
  }
  return null;
}

function cleanStringList(value, limit) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string").slice(0, limit);
}

function publicBusinessView(record, province) {
  const fa = record.fa && typeof record.fa === "object" ? record.fa : {};
  const en = record.en && typeof record.en === "object" ? record.en : {};
  const city = record.city && typeof record.city === "object" ? record.city : {};
  const lat = typeof record.lat === "number" && Number.isFinite(record.lat) ? record.lat : null;
  const lng = typeof record.lng === "number" && Number.isFinite(record.lng) ? record.lng : null;
  return {
    id: record.id,
    fa: {
      name: typeof fa.name === "string" ? fa.name : "",
      category: typeof fa.category === "string" ? fa.category : "",
      address: typeof fa.address === "string" ? fa.address : "",
      description: typeof fa.description === "string" ? fa.description : "",
      tags: cleanStringList(fa.tags, SUBMIT_LIMITS.tags)
    },
    en: {
      name: typeof en.name === "string" ? en.name : "",
      category: typeof en.category === "string" ? en.category : "",
      address: typeof en.address === "string" ? en.address : "",
      description: typeof en.description === "string" ? en.description : "",
      tags: cleanStringList(en.tags, SUBMIT_LIMITS.tags)
    },
    phone: typeof record.phone === "string" ? record.phone : "",
    postal_code: typeof record.postal_code === "string" ? record.postal_code : "",
    city: { fa: typeof city.fa === "string" ? city.fa : "", en: typeof city.en === "string" ? city.en : "" },
    province: {
      code: typeof province.code === "string" ? province.code : "",
      fa: typeof province.fa === "string" ? province.fa : "",
      en: typeof province.en === "string" ? province.en : ""
    },
    lat,
    lng,
    url: `${SITE_PUBLIC_URL}/business.html?id=${encodeURIComponent(record.id)}`
  };
}

// Reads the manifest and every part of one province (read-only).
async function readProvinceData(env, provinceCode) {
  const { repo, branch } = githubConfig(env);
  const refPath = branch.split("/").map(encodeURIComponent).join("/");
  const snapshot = await readPublishSnapshot(env, repo, refPath);
  const indexSha = snapshot.files.get(PROVINCES_INDEX_PATH);
  if (!indexSha) throw new Error("The province manifest is missing from the repository.");
  let index;
  try {
    index = JSON.parse(await readGitBlobText(env, repo, indexSha));
  } catch (error) {
    throw new Error(`data/provinces/index.json is not valid JSON: ${error.message}`);
  }
  const provinces = Array.isArray(index.provinces) ? index.provinces : [];
  const province = provinces.find((item) => item && String(item.code || "").toUpperCase() === String(provinceCode).toUpperCase());
  if (!province) return null;
  const files = Array.isArray(province.files) && province.files.length ? province.files : [province.file];
  const parts = [];
  for (const file of files) {
    const path = `${PROVINCES_DIR}/${file}`;
    const sha = snapshot.files.get(path);
    if (!sha) throw new Error(`${path} is listed in the manifest but missing from the repository.`);
    const records = JSON.parse(await readGitBlobText(env, repo, sha));
    if (!Array.isArray(records)) throw new Error(`${path} is not a JSON array.`);
    parts.push({ path, file, records, changed: false });
  }
  return { repo, refPath, snapshot, index, provinces, province, parts };
}

async function findBusinessForManagement(env, businessId) {
  const code = provinceCodeFromBusinessId(businessId);
  if (!code) return null;
  const data = await readProvinceData(env, code);
  if (!data) return null;
  const located = locateRecordInParts(data.parts, businessId);
  if (!located) return null;
  return { province: data.province, record: located.record, provinceCode: code };
}

// Shared atomic mutation: read snapshot → mutate parts in memory → one commit
// (changed part files + manifest) → move the branch. Retries on 409/422 when
// another commit landed in between, exactly like publishDirectSubmission.
async function applyProvinceMutation(env, provinceCode, mutate) {
  const { repo, branch } = githubConfig(env);
  const refPath = branch.split("/").map(encodeURIComponent).join("/");
  for (let attempt = 1; attempt <= SUBMIT_MAX_ATTEMPTS; attempt += 1) {
    const snapshot = await readPublishSnapshot(env, repo, refPath);
    const indexSha = snapshot.files.get(PROVINCES_INDEX_PATH);
    if (!indexSha) throw new Error("The province manifest is missing from the repository.");
    let index;
    try {
      index = JSON.parse(await readGitBlobText(env, repo, indexSha));
    } catch (error) {
      throw new Error(`data/provinces/index.json is not valid JSON: ${error.message}`);
    }
    const provinces = Array.isArray(index.provinces) ? index.provinces : [];
    const province = provinces.find((item) => item && String(item.code || "").toUpperCase() === String(provinceCode).toUpperCase());
    if (!province) throw new PublicSubmitError("id", "این کسب‌وکار در فهرست پیدا نشد.", 404);
    const files = Array.isArray(province.files) && province.files.length ? province.files : [province.file];
    const parts = [];
    for (const file of files) {
      const path = `${PROVINCES_DIR}/${file}`;
      const sha = snapshot.files.get(path);
      if (!sha) throw new Error(`${path} is listed in the manifest but missing from the repository.`);
      const records = JSON.parse(await readGitBlobText(env, repo, sha));
      if (!Array.isArray(records)) throw new Error(`${path} is not a JSON array.`);
      parts.push({ path, file, records, changed: false });
    }
    const nowIso = new Date().toISOString();
    const outcome = mutate({ parts, province, index, provinces, nowIso });
    if (!outcome || outcome.notFound) {
      throw new PublicSubmitError("id", "این کسب‌وکار پیدا نشد؛ ممکن است قبلاً حذف شده باشد.", 404);
    }
    if (outcome.denied) return { denied: true };
    if (outcome.conflict) return { conflict: true };
    const provinceInfo = { code: province.code, fa: province.fa, en: province.en };
    if (outcome.unchanged) return { ...outcome.result, unchanged: true, province: provinceInfo, repo };
    const changedParts = parts.filter((part) => part.changed);
    if (!changedParts.length) throw new Error("The requested change did not modify any province data.");
    index.updatedAt = nowIso;
    const changes = changedParts.map((part) => [part.path, `[\n${part.records.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`]);
    changes.push([PROVINCES_INDEX_PATH, `${JSON.stringify(index, null, 2)}\n`]);
    const tree = [];
    for (const [path, content] of changes) {
      tree.push({ path, mode: "100644", type: "blob", sha: await createGitBlob(env, repo, content) });
    }
    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees`, {
      method: "POST",
      headers: githubHeaders(env, true),
      body: JSON.stringify({ base_tree: snapshot.treeSha, tree })
    });
    if (!treeRes.ok) {
      const errText = await treeRes.text().catch(() => "");
      throw new Error(`GitHub tree create failed: HTTP ${treeRes.status} — ${errText.slice(0, 200)}`);
    }
    const newTree = await treeRes.json();
    if (!newTree.sha) throw new Error("GitHub did not return the new tree SHA.");
    const commitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits`, {
      method: "POST",
      headers: githubHeaders(env, true),
      body: JSON.stringify({ message: outcome.message, tree: newTree.sha, parents: [snapshot.headSha] })
    });
    if (!commitRes.ok) {
      const errText = await commitRes.text().catch(() => "");
      throw new Error(`GitHub commit create failed: HTTP ${commitRes.status} — ${errText.slice(0, 200)}`);
    }
    const newCommit = await commitRes.json();
    if (!newCommit.sha) throw new Error("GitHub did not return the new commit SHA.");
    const patchRes = await fetch(`https://api.github.com/repos/${repo}/git/refs/heads/${refPath}`, {
      method: "PATCH",
      headers: githubHeaders(env, true),
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    });
    if (patchRes.ok) {
      return { ...outcome.result, unchanged: false, province: provinceInfo, repo, commit: newCommit.sha };
    }
    if (patchRes.status === 409 || patchRes.status === 422) {
      if (attempt < SUBMIT_MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
        continue;
      }
      throw new PublicSubmitError("conflict", "فهرست همین لحظه در حال به‌روزرسانی بود؛ لطفاً چند لحظه بعد دوباره تلاش کنید.", 409);
    }
    const errText = await patchRes.text().catch(() => "");
    throw new Error(`GitHub ref update failed: HTTP ${patchRes.status} — ${errText.slice(0, 200)}`);
  }
  throw new PublicSubmitError("conflict", "فهرست همین لحظه در حال به‌روزرسانی بود؛ لطفاً چند لحظه بعد دوباره تلاش کنید.", 409);
}

// Validates only the fields the owner may edit. City, province, id, source,
// rating and ownerHash never change here; fields the owner did not touch are
// kept exactly as stored so legacy OpenStreetMap records (1-letter names,
// unusual phone formats, …) stay editable without re-failing submit rules.
// The edit form sends contact and location fields next to the two language
// blocks; accept them either at the top level or inside `business`.
function mergeEditableFields(input) {
  const submitted = input.business;
  if (!submitted || typeof submitted !== "object" || Array.isArray(submitted)) return submitted;
  const editable = { ...submitted };
  for (const field of ["phone", "postal_code", "lat", "lng", "tags"]) {
    if (editable[field] === undefined && input[field] !== undefined) editable[field] = input[field];
  }
  return editable;
}

function prepareBusinessEdit(submitted, existing) {
  const fail = (field, message) => { throw new PublicSubmitError(field, message); };
  const str = (value) => (typeof value === "string" ? value : "");
  if (!submitted || typeof submitted !== "object" || Array.isArray(submitted)) {
    fail("business", "اطلاعات ویرایش‌شده ارسال نشده است.");
  }
  if (submitted.id !== undefined && submitted.id !== existing.id) {
    fail("id", "شناسهٔ کسب‌وکار قابل تغییر نیست.");
  }
  if (submitted.city !== undefined) {
    const current = existing.city && typeof existing.city === "object" ? existing.city : {};
    const next = submitted.city;
    const same = typeof next === "string"
      ? (next === current.fa || next === current.en)
      : Boolean(next) && typeof next === "object" && str(next.fa) === str(current.fa) && str(next.en) === str(current.en);
    if (!same) fail("city", "شهر از این فرم قابل تغییر نیست؛ برای جابه‌جایی با مدیر سایت تماس بگیرید.");
  }
  if (submitted.province !== undefined) {
    fail("province", "استان از این فرم قابل تغییر نیست؛ برای جابه‌جایی با مدیر سایت تماس بگیرید.");
  }
  if (submitted.source !== undefined || submitted.ownerHash !== undefined || submitted.rating !== undefined || submitted.submittedAt !== undefined) {
    fail("business", "این اطلاعات قابل تغییر نیست.");
  }

  const existingFa = existing.fa && typeof existing.fa === "object" ? existing.fa : {};
  const existingEn = existing.en && typeof existing.en === "object" ? existing.en : {};
  const submittedFa = submitted.fa && typeof submitted.fa === "object" && !Array.isArray(submitted.fa) ? submitted.fa : {};
  const submittedEn = submitted.en && typeof submitted.en === "object" && !Array.isArray(submitted.en) ? submitted.en : {};
  const sameText = (value, current) => str(value).trim() === str(current).trim();

  const currentCategory = str(existingEn.category) || str(existingFa.category);
  let category = currentCategory;
  const rawCategory = submitted.category !== undefined
    ? submitted.category
    : (submittedEn.category !== undefined ? submittedEn.category : submittedFa.category);
  if (rawCategory !== undefined) {
    const wanted = cleanUserText(str(rawCategory));
    if (!wanted) fail("category", "دسته‌بندی را انتخاب کنید.");
    if (wanted !== currentCategory) {
      const resolved = resolveCategory(wanted);
      if (!resolved) fail("category", "دسته‌بندی انتخابی معتبر نیست؛ یکی از دسته‌های فهرست را انتخاب کنید.");
      category = resolved;
    }
  }

  const editName = (value, current, field, label) => {
    if (value === undefined || sameText(value, current)) return str(current);
    const cleaned = cleanUserText(str(value));
    if (cleaned.length < 2 || cleaned.length > SUBMIT_LIMITS.name) {
      fail(field, `${label} باید بین ۲ تا ${SUBMIT_LIMITS.name} نویسه باشد.`);
    }
    return cleaned;
  };
  const nameFa = editName(submittedFa.name, existingFa.name, "name_fa", "نام فارسی کسب‌وکار");
  const nameEn = editName(submittedEn.name, existingEn.name, "name_en", "نام انگلیسی کسب‌وکار");

  const cityFa = str(existing.city && existing.city.fa);
  const cityEn = str(existing.city && existing.city.en);
  const editAddress = (value, current, field, fallback) => {
    if (value === undefined || sameText(value, current)) return str(current);
    let cleaned = cleanUserText(str(value));
    if (!cleaned || /^[-—–_.,،\s]+$/.test(cleaned)) cleaned = fallback;
    if (cleaned.length > SUBMIT_LIMITS.address) {
      fail(field, `آدرس طولانی است (حداکثر ${SUBMIT_LIMITS.address} نویسه).`);
    }
    return cleaned;
  };
  const addressFa = editAddress(submittedFa.address, existingFa.address, "address_fa", cityFa || nameFa);
  const addressEn = editAddress(submittedEn.address, existingEn.address, "address_en", cityEn || nameEn);
  const editDescription = (value, current, field, fallback) => {
    if (value === undefined || sameText(value, current)) return str(current);
    let cleaned = cleanUserText(str(value));
    if (!cleaned) cleaned = fallback;
    if (cleaned.length > SUBMIT_LIMITS.description) {
      fail(field, `توضیحات طولانی است (حداکثر ${SUBMIT_LIMITS.description} نویسه).`);
    }
    return cleaned;
  };
  const descriptionFa = editDescription(submittedFa.description, existingFa.description, "description_fa", `${nameFa} در ${cityFa || addressFa}.`);
  const descriptionEn = editDescription(submittedEn.description, existingEn.description, "description_en", `${nameEn} in ${cityEn || addressEn}.`);

  let phone = str(existing.phone);
  if (submitted.phone !== undefined && !sameText(submitted.phone, phone)) {
    const normalized = normalizeDigitsText(cleanUserText(str(submitted.phone)));
    if (normalized) {
      if (normalized.length > SUBMIT_LIMITS.phone || !/^\+?[0-9][0-9\s\-()]{6,29}$/.test(normalized)) {
        fail("phone", "شماره تماس معتبر نیست؛ مثلاً ۰۹۳۷۰۹۰۶۹۴۲.");
      }
      phone = normalized.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
    } else {
      phone = "";
    }
  }

  let postalCode = str(existing.postal_code);
  let postalChanged = false;
  if (submitted.postal_code !== undefined && !sameText(submitted.postal_code, postalCode)) {
    postalChanged = true;
    const rawPostal = str(submitted.postal_code).trim();
    if (!rawPostal) {
      postalCode = "";
    } else {
      let normalized = "";
      try {
        normalized = normalizePostalCode(rawPostal) || "";
      } catch (error) {
        fail("postal_code", "کد پستی باید دقیقاً ۱۰ رقم باشد.");
      }
      if (!/^\d{10}$/.test(normalized)) fail("postal_code", "کد پستی باید دقیقاً ۱۰ رقم باشد.");
      postalCode = normalized;
    }
  }

  const hadCoords = existing.lat !== undefined && existing.lat !== null && existing.lat !== ""
    && existing.lng !== undefined && existing.lng !== null && existing.lng !== "";
  let coords;
  if (submitted.lat !== undefined || submitted.lng !== undefined) {
    const hasLat = submitted.lat !== undefined && submitted.lat !== null && submitted.lat !== "";
    const hasLng = submitted.lng !== undefined && submitted.lng !== null && submitted.lng !== "";
    if (!hasLat && !hasLng) {
      coords = null;
    } else if (!hasLat || !hasLng) {
      fail("lat", "موقعیت روی نقشه کامل نیست؛ هر دو مختصات lat و lng لازم است.");
    } else {
      const lat = Number(submitted.lat);
      const lng = Number(submitted.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        fail("lat", "مختصات موقعیت باید عدد باشد.");
      }
      if (lat < IRAN_BOUNDS.minLat || lat > IRAN_BOUNDS.maxLat || lng < IRAN_BOUNDS.minLng || lng > IRAN_BOUNDS.maxLng) {
        fail("lat", "موقعیت انتخاب‌شده باید داخل ایران باشد.");
      }
      if (hadCoords && Number(existing.lat) === lat && Number(existing.lng) === lng) {
        coords = undefined;
      } else {
        coords = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
      }
    }
  }

  // ✏️ تغییر ۱: هر زبان لیست تگ خودش را دارد
  let faTags;
  let enTags;
  const cleanEditTags = (rawTags) => {
    if (typeof rawTags === "string") rawTags = rawTags.split(/[,،]/);
    if (!Array.isArray(rawTags)) fail("tags", "تگ‌ها باید فهرستی از واژه‌ها باشند.");
    const next = [];
    for (const tag of rawTags) {
      if (typeof tag !== "string") continue;
      const clean = cleanUserText(tag).slice(0, SUBMIT_LIMITS.tag).trim();
      if (clean && !next.includes(clean)) next.push(clean);
      if (next.length >= SUBMIT_LIMITS.tags) break;
    }
    return next;
  };
  const submittedTagsFa = submittedFa.tags !== undefined ? submittedFa.tags : submitted.tags;
  const submittedTagsEn = submittedEn.tags !== undefined ? submittedEn.tags : submitted.tags;
  if (submittedTagsFa !== undefined) {
    const next = cleanEditTags(submittedTagsFa);
    const currentFa = cleanStringList(existingFa.tags, 100);
    const same = next.length === currentFa.length && next.every((tag, index) => tag === currentFa[index]);
    if (!same) faTags = next;
  }
  if (submittedTagsEn !== undefined) {
    const next = cleanEditTags(submittedTagsEn);
    const currentEn = cleanStringList(existingEn.tags, 100);
    const same = next.length === currentEn.length && next.every((tag, index) => tag === currentEn[index]);
    if (!same) enTags = next;
  }

  const record = { ...existing };
  record.phone = phone;
  if (postalChanged) {
    if (postalCode) record.postal_code = postalCode;
    else delete record.postal_code;
  }
  if (coords === null) {
    delete record.lat;
    delete record.lng;
  } else if (coords) {
    record.lat = coords.lat;
    record.lng = coords.lng;
  }
  // ✏️ تغییر ۲: هر زبان لیست تگ خودش را می‌گیرد
  record.fa = {
    ...existingFa,
    name: nameFa,
    category,
    address: addressFa,
    description: descriptionFa,
    tags: faTags || (Array.isArray(existingFa.tags) ? existingFa.tags : [])
  };
  record.en = {
    ...existingEn,
    name: nameEn,
    category,
    address: addressEn,
    description: descriptionEn,
    tags: enTags || (Array.isArray(existingEn.tags) ? existingEn.tags : [])
  };
  return { record };
}

async function appendManageLog(env, entry, message) {
  const mailbox = contactMailboxConfig(env);
  if (!mailbox.ok) return false;
  try {
    const result = await saveContactMessage(mailbox, entry, SUBMISSIONS_LOG_PATH, message);
    const ok = Boolean(result && result.ok);
    if (!ok) console.error(`[Business manage] Audit log entry for ${entry.id} was not stored: ${result && result.error}`);
    return ok;
  } catch (error) {
    console.error(`[Business manage] Audit log entry for ${entry.id} failed: ${error && error.message ? error.message : error}`);
    return false;
  }
}

// The verification code is an HMAC of (action, listing id, email, 10-minute
// slot) keyed with a server secret (VERIFY_SECRET, falling back to ADMIN_TOKEN),
// so the Worker stays stateless and a code only confirms the exact request it
// was issued for. The previous slot is accepted too, giving ~10–20 minutes.
function verificationSecret(env) {
  for (const candidate of [env.VERIFY_SECRET, env.ADMIN_TOKEN]) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return "";
}

async function verificationCodeFor(env, action, businessId, email, slot) {
  const secret = verificationSecret(env);
  if (!secret) return "";
  const digest = await hmacSha256Hex(secret, `lbd-manage-v1|${action}|${businessId}|${email}|${slot}`);
  return String(parseInt(digest.slice(0, 12), 16) % 1000000).padStart(6, "0");
}

async function verificationCodeValid(env, action, businessId, email, code) {
  const slot = Math.floor(Date.now() / VERIFY_CODE_WINDOW_MS);
  for (const candidate of [slot, slot - 1]) {
    const expected = await verificationCodeFor(env, action, businessId, email, candidate);
    if (expected && safeEqualText(expected, code)) return true;
  }
  return false;
}

function buildVerificationEmail(env, { action, businessId, email, code, businessName }) {
  const from = contactAddress(env.CONTACT_FROM_EMAIL || env.RESEND_FROM, CONTACT_DEFAULT_SENDER);
  const actionFa = action === "delete" ? "حذف" : "ویرایش";
  const name = singleLine(businessName || businessId).slice(0, 120);
  const subject = `کد تأیید ${actionFa} کسب‌وکار — ${code}`;
  const html =
    `<!doctype html><html lang="fa" dir="rtl"><body style="margin:0;padding:16px;background:#f6f7f9;font-family:Tahoma,'Segoe UI',sans-serif;color:#1f2328">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e6ea;border-radius:10px;padding:20px">` +
    `<h1 style="margin:0 0 12px;font-size:18px">کد تأیید درخواست ${escapeHtml(actionFa)} کسب‌وکار</h1>` +
    `<p style="margin:0 0 10px;font-size:14px;line-height:1.9">برای «${escapeHtml(name)}» با شناسه <span dir="ltr">${escapeHtml(businessId)}</span> درخواست ${escapeHtml(actionFa)} ثبت شده است. اگر این درخواست از طرف شماست، این کد را در صفحهٔ مدیریت وارد کنید:</p>` +
    `<div dir="ltr" style="margin:0 0 12px;padding:12px;border-radius:8px;background:#f6f8fa;font-size:26px;font-weight:700;letter-spacing:6px;text-align:center">${escapeHtml(code)}</div>` +
    `<p style="margin:0;font-size:13px;color:#57606a;line-height:1.9">این کد تا حدود ${VERIFY_CODE_TTL_MINUTES} دقیقه معتبر است. اگر شما این درخواست را نداده‌اید، این ایمیل را نادیده بگیرید؛ هیچ تغییری در فهرست ایجاد نمی‌شود.</p>` +
    `</div></body></html>`;
  const text = [
    `کد تأیید درخواست ${actionFa} کسب‌وکار`,
    "",
    `کسب‌وکار: ${name} (${businessId})`,
    `کد تأیید: ${code}`,
    "",
    `این کد تا حدود ${VERIFY_CODE_TTL_MINUTES} دقیقه معتبر است. اگر این درخواست از طرف شما نیست، این ایمیل را نادیده بگیرید.`,
    ""
  ].join("\n");
  return { from, to: [email], subject, html, text };
}

function buildChangeRequestEmail(env, info) {
  const from = contactAddress(env.CONTACT_FROM_EMAIL || env.RESEND_FROM, CONTACT_DEFAULT_SENDER);
  const to = contactAddress(env.CONTACT_TO_EMAIL || env.RESEND_TO, CONTACT_DEFAULT_RECIPIENT);
  const actionFa = info.wants === "delete" ? "حذف" : "ویرایش";
  const name = singleLine(info.businessName || info.businessId).slice(0, 120);
  const subject = info.applied
    ? `تغییر اعمال‌شد با کد ایمیل («${actionFa}») — ${name} (${info.businessId})`
    : `درخواست ${actionFa} کسب‌وکار — ${name} (${info.businessId})`;
  const rows = [
    ["نوع", info.applied ? `اعمال شد (${actionFa})` : `درخواست ${actionFa}`],
    ["شناسه کسب‌وکار", info.businessId],
    ["نام", name],
    ["شهر / استان", `${info.city || ""} / ${info.province || ""}`],
    ["ایمیل تأییدشده", info.email],
    ["توضیح درخواست‌کننده", info.note || "—"],
    ["زمان", info.at],
    ["شناسه درخواست", info.requestId || "—"],
    ["کامیت", info.commit || "—"]
  ];
  const htmlRows = rows
    .map(([label, value]) =>
      `<tr><th align="right" style="padding:6px 12px 6px 0;color:#555;font-weight:600;white-space:nowrap;vertical-align:top">${escapeHtml(label)}</th>` +
      `<td style="padding:6px 0;vertical-align:top"><span dir="auto">${escapeHtml(value)}</span></td></tr>`
    )
    .join("");
  const html =
    `<!doctype html><html lang="fa" dir="rtl"><body style="margin:0;padding:16px;background:#f6f7f9;font-family:Tahoma,'Segoe UI',sans-serif;color:#1f2328">` +
    `<div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e3e6ea;border-radius:10px;padding:20px">` +
    `<h1 style="margin:0 0 12px;font-size:18px">${escapeHtml(subject)}</h1>` +
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.9">این ایمیل به نشانی‌ای فرستاده شده که با کد ۶ رقمی تأیید شده است. پاسخ به همین ایمیل به خود درخواست‌کننده می‌رسد.</p>` +
    `<table role="presentation" style="border-collapse:collapse;font-size:14px">${htmlRows}</table>` +
    `</div></body></html>`;
  const text = [subject, "", ...rows.map(([label, value]) => `${label}: ${value}`), ""].join("\n");
  return { from, to: [to], subject, html, text, reply_to: info.email };
}

// Sends one message through Resend. Never throws: a failed or skipped email
// must not undo a change that was already committed.
async function sendResendEmail(env, message) {
  if (!env.RESEND_API_KEY) {
    return { sent: false, skipped: true, reason: "RESEND_API_KEY is not configured." };
  }
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS)
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return { sent: false, skipped: false, error: `Resend responded with HTTP ${response.status} — ${errText.slice(0, 300)}` };
    }
    let id = null;
    try {
      const body = await response.json();
      if (body && typeof body.id === "string") id = body.id;
    } catch (error) {
      id = null;
    }
    return { sent: true, skipped: false, id };
  } catch (error) {
    return { sent: false, skipped: false, error: error && error.message ? error.message : String(error) };
  }
}

function manageErrorResponse(error) {
  if (error instanceof PublicSubmitError) {
    return jsonResponse({ error: error.message, field: error.field, ...error.extra }, error.status);
  }
  throw error;
}

async function lookupBusinessOwner(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const limit = envLimit(env.MANAGE_LOOKUP_LIMIT, MANAGE_DEFAULT_LOOKUP_LIMIT);
  if (throttleBuckets(manageLookupBuckets, clientKey(request), limit, MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "تعداد درخواست‌ها زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const input = await readJson(request);
  const id = normalizeBusinessId(input.id);
  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (!id || !OWNER_TOKEN_PATTERN.test(token)) {
    return jsonResponse({ error: "لینک مدیریت معتبر نیست؛ مطمئن شوید تمام لینک را کپی کرده‌اید." }, 403);
  }
  const found = await findBusinessForManagement(env, id);
  if (!found) return jsonResponse({ error: "این کسب‌وکار پیدا نشد؛ ممکن است قبلاً حذف شده باشد." }, 404);
  const stored = ownerHashOf(found.record);
  if (!stored || !safeEqualText(stored, await sha256Hex(token))) {
    return jsonResponse({ error: "این لینک مدیریت برای این کسب‌وکار معتبر نیست." }, 403);
  }
  return jsonResponse({ ok: true, business: publicBusinessView(found.record, found.province) }, 200);
}

// Public details of one listing, used by manage.html to show which business a
// visitor is about to request a change for (no owner data, no token needed).
async function lookupBusinessPublic(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const limit = envLimit(env.MANAGE_LOOKUP_LIMIT, MANAGE_DEFAULT_LOOKUP_LIMIT);
  if (throttleBuckets(manageLookupBuckets, clientKey(request), limit, MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "تعداد درخواست‌ها زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const input = await readJson(request);
  const id = normalizeBusinessId(input.id);
  if (!id) return jsonResponse({ error: "شناسهٔ کسب‌وکار معتبر نیست.", field: "id" }, 400);
  const found = await findBusinessForManagement(env, id);
  if (!found) return jsonResponse({ error: "این کسب‌وکار پیدا نشد؛ ممکن است قبلاً حذف شده باشد." }, 404);
  const view = publicBusinessView(found.record, found.province);
  return jsonResponse({
    ok: true,
    business: {
      id: view.id,
      fa: { name: view.fa.name, category: view.fa.category, address: view.fa.address },
      en: { name: view.en.name, category: view.en.category },
      city: view.city,
      province: view.province,
      url: view.url,
      managed: Boolean(ownerHashOf(found.record))
    }
  }, 200);
}

async function requestChangeCode(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const input = await readJson(request);
  if (throttleBuckets(manageCodeBuckets, clientKey(request), envLimit(env.MANAGE_CODE_LIMIT, MANAGE_DEFAULT_CODE_LIMIT), MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "تعداد درخواست کد زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const id = normalizeBusinessId(input.id);
  if (!id) {
    return jsonResponse({ error: "شناسهٔ کسب‌وکار معتبر نیست؛ لینک صفحهٔ کسب‌وکار را کپی کنید یا شناسه را وارد کنید.", field: "id" }, 400);
  }
  const action = input.action === "delete" ? "delete" : (input.action === "edit" ? "edit" : "");
  if (!action) return jsonResponse({ error: "نوع درخواست را انتخاب کنید.", field: "action" }, 400);
  const email = normalizeEmailAddress(input.email);
  if (!email) return jsonResponse({ error: "نشانی ایمیل را درست وارد کنید؛ مثلاً name@example.com.", field: "email" }, 400);
  if (!env.RESEND_API_KEY) {
    return jsonResponse({ error: "ارسال ایمیل هنوز روی سرور فعال نشده است؛ لطفاً بعداً دوباره تلاش کنید." }, 503);
  }
  if (!verificationSecret(env)) {
    return jsonResponse({ error: "سرویس کد تأیید هنوز تنظیم نشده است." }, 503);
  }
  const emailLimit = envLimit(env.MANAGE_CODE_EMAIL_LIMIT, MANAGE_DEFAULT_CODE_EMAIL_LIMIT);
  if (throttleBuckets(manageCodeEmailBuckets, `${email}|${action}|${id}`, emailLimit, MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "برای این ایمیل به‌تازگی کد فرستاده شده؛ چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const found = await findBusinessForManagement(env, id);
  if (!found) {
    return jsonResponse({ error: "این کسب‌وکار پیدا نشد؛ شناسه یا لینک صفحهٔ کسب‌وکار را بررسی کنید." }, 404);
  }
  const slot = Math.floor(Date.now() / VERIFY_CODE_WINDOW_MS);
  const code = await verificationCodeFor(env, action, id, email, slot);
  const sent = await sendResendEmail(env, buildVerificationEmail(env, {
    action, businessId: id, email, code,
    businessName: (found.record.fa && found.record.fa.name) || id
  }));
  if (!sent.sent) {
    console.error(`[Business manage] Verification email for ${id} failed: ${sent.error || sent.reason || "unknown error"}`);
    return jsonResponse({ error: "ارسال ایمیل ممکن نشد؛ لطفاً چند لحظهٔ دیگر دوباره تلاش کنید." }, 502);
  }
  return jsonResponse({ok: true, sent: true, expiresInMinutes: VERIFY_CODE_TTL_MINUTES }, 200);
}

// Resolves who is calling update/delete: either the owner token or a verified
// email + 6-digit code. Returns { actor } or { response }.
async function resolveManageActor(input, env, action) {
  const id = normalizeBusinessId(input.id);
  if (!id) return { response: jsonResponse({ error: "شناسهٔ کسب‌وکار معتبر نیست.", field: "id" }, 400) };
  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (token) {
    if (!OWNER_TOKEN_PATTERN.test(token)) {
      return { response: jsonResponse({ error: "این لینک مدیریت برای این کسب‌وکار معتبر نیست." }, 403) };
    }
    return { id, actor: { mode: "owner", tokenHash: await sha256Hex(token) } };
  }
  const email = normalizeEmailAddress(input.email);
  const code = normalizeVerificationCode(input.code);
  if (!email || !code) {
    return {
      response: jsonResponse({
        error: "برای این کار به لینک مدیریت نیاز است؛ یا ایمیل و کد تأیید ۶ رقمی را وارد کنید.",
        field: !email ? "email" : "code"
      }, 401)
    };
  }
  if (!verificationSecret(env)) {
    return { response: jsonResponse({ error: "سرویس کد تأیید هنوز تنظیم نشده است." }, 503) };
  }
  if (!(await verificationCodeValid(env, action, id, email, code))) {
    return { response: jsonResponse({ error: "کد تأیید نادرست یا منقضی شده است؛ دوباره کد بگیرید.", field: "code" }, 403) };
  }
  return { id, actor: { mode: "email-code", email } };
}

function ownerCheckOutcome(actor, record) {
  if (actor.mode !== "owner") return null;
  const stored = ownerHashOf(record);
  if (!stored || !safeEqualText(stored, actor.tokenHash)) return { denied: true };
  return null;
}

async function updateBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const limit = envLimit(env.MANAGE_RATE_LIMIT, MANAGE_DEFAULT_WRITE_LIMIT);
  if (throttleBuckets(manageWriteBuckets, clientKey(request), limit, MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "تعداد درخواست‌ها زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const input = await readJson(request);
  const resolved = await resolveManageActor(input, env, "edit");
  if (resolved.response) return resolved.response;
  const { id, actor } = resolved;
  const note = cleanUserText(typeof input.note === "string" ? input.note : "").slice(0, 1000);

  let outcome;
  try {
    outcome = await applyProvinceMutation(env, provinceCodeFromBusinessId(id), ({ parts, province, nowIso }) => {
      const located = locateRecordInParts(parts, id);
      if (!located) return { notFound: true };
      const denied = ownerCheckOutcome(actor, located.record);
      if (denied) return denied;
      const prepared = prepareBusinessEdit(mergeEditableFields(input), located.record);
      const withStamp = { ...prepared.record, updatedAt: nowIso };
      const comparable = { ...prepared.record, updatedAt: located.record.updatedAt };
      if (JSON.stringify(comparable) === JSON.stringify(located.record)) {
        return { unchanged: true, result: { record: located.record, previous: located.record } };
      }
      const previous = located.record;
      located.part.records[located.position] = withStamp;
      located.part.changed = true;
      return {
        message: `feat(directory): edit business "${(withStamp.fa && withStamp.fa.name) || id}" (${province.code}, ${id})`,
        result: { record: withStamp, previous }
      };
    });
  } catch (error) {
    return manageErrorResponse(error);
  }
  if (outcome.denied) return jsonResponse({ error: "این لینک مدیریت برای این کسب‌وکار معتبر نیست." }, 403);

  if (outcome.unchanged) {
    return jsonResponse({
      ok: true,
      id,
      status: "unchanged",
      business: publicBusinessView(outcome.record, outcome.province),
      url: `${SITE_PUBLIC_URL}/business.html?id=${encodeURIComponent(id)}`
    }, 200);
  }

  const at = new Date().toISOString();
  const logged = await appendManageLog(env, {
    id,
    at,
    action: "updated",
    via: actor.mode === "owner" ? "owner-token" : "email-code",
    commit: outcome.commit,
    province: outcome.province.code,
    record: outcome.record,
    previous: outcome.previous,
    ...(actor.mode === "email-code" ? { email: actor.email, note } : {}),
    ip: clientKey(request),
    userAgent: String(request.headers.get("User-Agent") || "").slice(0, 200)
  }, `Log business edit ${id}`);

  let notified = false;
  if (actor.mode === "email-code") {
    const email = await sendResendEmail(env, buildChangeRequestEmail(env, {
      applied: true,
      wants: "edit",
      businessId: id,
      businessName: (outcome.record.fa && outcome.record.fa.name) || id,
      city: outcome.record.city && outcome.record.city.en,
      province: outcome.province.fa || outcome.province.code,
      email: actor.email,
      note,
      at,
      commit: outcome.commit
    }));
    notified = Boolean(email.sent);
    if (!email.sent && !email.skipped) {
      console.error(`[Business manage] Admin notification for edit ${id} failed: ${email.error}`);
    }
  }

  const regenerating = await dispatchRegeneration(env, outcome.repo);
  return jsonResponse({
    ok: true,
    id,
    status: "updated",
    business: publicBusinessView(outcome.record, outcome.province),
    url: `${SITE_PUBLIC_URL}/business.html?id=${encodeURIComponent(id)}`,
    commit: outcome.commit,
    logged,
    notified,
    regenerating
  }, 200);
}

async function deleteBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const limit = envLimit(env.MANAGE_RATE_LIMIT, MANAGE_DEFAULT_WRITE_LIMIT);
  if (throttleBuckets(manageWriteBuckets, clientKey(request), limit, MANAGE_RATE_WINDOW_MS)) {
    return jsonResponse({ error: "تعداد درخواست‌ها زیاد بود؛ لطفاً چند دقیقهٔ دیگر دوباره تلاش کنید." }, 429);
  }
  const input = await readJson(request);
  const resolved = await resolveManageActor(input, env, "delete");
  if (resolved.response) return resolved.response;
  const { id, actor } = resolved;
  const note = cleanUserText(typeof input.note === "string" ? input.note : "").slice(0, 1000);
  if (actor.mode === "owner" && input.confirm !== DELETE_CONFIRM_PHRASE) {
    return jsonResponse({ error: "برای حذف، تأیید نهایی لازم است.", field: "confirm" }, 400);
  }

  let outcome;
  try {
    outcome = await applyProvinceMutation(env, provinceCodeFromBusinessId(id), ({ parts, province, index }) => {
      const located = locateRecordInParts(parts, id);
      if (!located) return { notFound: true };
      const denied = ownerCheckOutcome(actor, located.record);
      if (denied) return denied;
      const previous = located.record;
      located.part.records.splice(located.position, 1);
      located.part.changed = true;
      province.count = Math.max(0, (Number(province.count) || 0) - 1);
      index.total = Math.max(0, (Number(index.total) || 0) - 1);
      const cityEn = previous.city && typeof previous.city.en === "string" ? previous.city.en : "";
      if (cityEn && Array.isArray(province.cities)) {
        const stillUsed = parts.some((part) => part.records.some((item) => item && item.city && item.city.en === cityEn));
        if (!stillUsed) province.cities = province.cities.filter((name) => name !== cityEn);
      }
      return {
        message: `feat(directory): delete business "${(previous.fa && previous.fa.name) || id}" (${province.code}, ${id})`,
        result: { record: previous, previous }
      };
    });
  } catch (error) {
    return manageErrorResponse(error);
  }
  if (outcome.denied) return jsonResponse({ error: "این لینک مدیریت برای این کسب‌وکار معتبر نیست." }, 403);

  const at = new Date().toISOString();
  const deletedRecord = outcome.previous;
  // The removed record is kept verbatim in the private audit log, which is what
  // /api/businesses/restore reads to undo a deletion.
  const logged = await appendManageLog(env, {
    id,
    at,
    action: "deleted",
    via: actor.mode === "owner" ? "owner-token" : "email-code",
    commit: outcome.commit,
    province: outcome.province.code,
    record: deletedRecord,
    ...(actor.mode === "email-code" ? { email: actor.email, note } : {}),
    ip: clientKey(request),
    userAgent: String(request.headers.get("User-Agent") || "").slice(0, 200)
  }, `Log business deletion ${id}`);

  let notified = false;
  if (actor.mode === "email-code") {
    const email = await sendResendEmail(env, buildChangeRequestEmail(env, {
      applied: true,
      wants: "delete",
      businessId: id,
      businessName: (deletedRecord.fa && deletedRecord.fa.name) || id,
      city: deletedRecord.city && deletedRecord.city.en,
      province: outcome.province.fa || outcome.province.code,
      email: actor.email,
      note,
      at,
      commit: outcome.commit
    }));
    notified = Boolean(email.sent);
    if (!email.sent && !email.skipped) {
      console.error(`[Business manage] Admin notification for delete ${id} failed: ${email.error}`);
    }
  }

  const regenerating = await dispatchRegeneration(env, outcome.repo);
  return jsonResponse({
    ok: true,
    id,
    status: "deleted",
    name: (deletedRecord.fa && deletedRecord.fa.name) || id,
    commit: outcome.commit,
    logged,
    notified,
    regenerating
  }, 200);
}

// Admin-only: puts back the most recent deleted copy of a listing from the
// private audit log (CONTACT_REPO / business-submissions-log.json).
async function restoreBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: MANAGE_NOT_READY }, 503);
  const input = await readJson(request);
  const id = normalizeBusinessId(input.id);
  if (!id) return jsonResponse({ error: "شناسهٔ کسب‌وکار معتبر نیست.", field: "id" }, 400);
  const mailbox = contactMailboxConfig(env);
  if (!mailbox.ok) return jsonResponse({ error: "مخزن خصوصی لاگ تنظیم نشده است؛ بازگردانی ممکن نیست." }, 503);
  const log = await readContactMessages(mailbox, SUBMISSIONS_LOG_PATH);
  const entries = Array.isArray(log.messages) ? log.messages : [];
  const deleted = [...entries].reverse().find((entry) => entry && entry.action === "deleted" && entry.id === id && entry.record && entry.record.id === id);
  if (!deleted) {
    return jsonResponse({ error: "نسخهٔ حذف‌شده‌ای برای این شناسه در لاگ خصوصی پیدا نشد." }, 404);
  }

  let outcome;
  try {
    outcome = await applyProvinceMutation(env, provinceCodeFromBusinessId(id), ({ parts, province, index }) => {
      if (locateRecordInParts(parts, id)) return { conflict: true };
      const last = parts[parts.length - 1];
      last.records.push(deleted.record);
      last.changed = true;
      province.count = (Number(province.count) || 0) + 1;
      index.total = (Number(index.total) || 0) + 1;
      const cityEn = deleted.record.city && typeof deleted.record.city.en === "string" ? deleted.record.city.en : "";
      if (cityEn && Array.isArray(province.cities)) {
        const cities = new Set(province.cities);
        if (!cities.has(cityEn)) province.cities = Array.from(cities.add(cityEn)).sort();
      }
      return {
        message: `feat(directory): restore business "${(deleted.record.fa && deleted.record.fa.name) || id}" (${province.code}, ${id})`,
        result: { record: deleted.record }
      };
    });
  } catch (error) {
    return manageErrorResponse(error);
  }
  if (outcome.conflict) {
    return jsonResponse({ error: "این شناسه هم‌اکنون در فهرست وجود دارد؛ نیازی به بازگردانی نیست." }, 409);
  }
  const logged = await appendManageLog(env, {
    id,
    at: new Date().toISOString(),
    action: "restored",
    restoredFromCommit: deleted.commit || null,
    commit: outcome.commit,
    province: outcome.province.code,
    ip: clientKey(request),
    userAgent: String(request.headers.get("User-Agent") || "").slice(0, 200)
  }, `Log business restore ${id}`);
  const regenerating = await dispatchRegeneration(env, outcome.repo);
  return jsonResponse({ ok: true, id, status: "restored", commit: outcome.commit, logged, regenerating }, 200);
}

// ---- Contact form -----------------------------------------------------------
// Messages are appended to contact-messages.json in a separate PRIVATE repository
// (CONTACT_REPO + secret CONTACT_REPO_TOKEN) with the same optimistic GitHub
// Contents API pattern as addBusiness (fresh read + pull-SHA + retry). The public
// site repository is never used as a mailbox and never used as a fallback: the
// public GITHUB_TOKEN is scoped to that repository only.
const CONTACT_LIMITS = { name: 100, email: 254, phone: 30, message: 3000 };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s\-()]{6,24}$/;
const CONTACT_RATE_WINDOW_MS = 10 * 60 * 1000;
const CONTACT_DEFAULT_RATE_LIMIT = 5;
const CONTACT_DEFAULT_RECIPIENT = "zeitounli@gmail.com";
const CONTACT_DEFAULT_SENDER = "onboarding@resend.dev";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 10000;
const contactRateBuckets = new Map();

function contactRateLimit(env) {
  const value = Number(env.CONTACT_RATE_LIMIT);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : CONTACT_DEFAULT_RATE_LIMIT;
}

// Best-effort per-isolate throttle keyed by Cloudflare's client IP header.
function contactRateLimited(request, env) {
  const limit = contactRateLimit(env);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const bucket = contactRateBuckets.get(ip);
  if (!bucket || now - bucket.start >= CONTACT_RATE_WINDOW_MS) {
    contactRateBuckets.set(ip, { start: now, count: 1 });
    if (contactRateBuckets.size > 5000) {
      for (const [key, entry] of contactRateBuckets) {
        if (now - entry.start >= CONTACT_RATE_WINDOW_MS) contactRateBuckets.delete(key);
      }
    }
    return false;
  }
  if (bucket.count >= limit) return true;
  bucket.count += 1;
  return false;
}

function cleanContactText(value) {
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

function validateContactInput(input) {
  const raw = (name) => (typeof input[name] === "string" ? cleanContactText(input[name]) : "");
  const name = raw("name");
  if (name.length < 2 || name.length > CONTACT_LIMITS.name) {
    return { field: "name", error: "Please enter your name (2 to 100 characters)." };
  }
  const email = raw("email");
  if (email.length > CONTACT_LIMITS.email || !EMAIL_PATTERN.test(email)) {
    return { field: "email", error: "Please enter a valid email address." };
  }
  const phone = raw("phone");
  if (phone && (phone.length > CONTACT_LIMITS.phone || !PHONE_PATTERN.test(phone))) {
    return { field: "phone", error: "Please enter a valid phone number." };
  }
  const message = raw("message");
  if (message.length < 2 || message.length > CONTACT_LIMITS.message) {
    return { field: "message", error: "Please write a message between 2 and 3000 characters." };
  }
  const language = input.language === "en" ? "en" : "fa";
  return { value: { name, email, phone, message, language } };
}

// Reads the optional private-mailbox configuration. Returns { ok: false, reason }
// instead of throwing so the contact form can keep emailing when storage is missing.
function contactMailboxConfig(env) {
  const repo = typeof env.CONTACT_REPO === "string" ? env.CONTACT_REPO.trim() : "";
  const token = typeof env.CONTACT_REPO_TOKEN === "string" ? env.CONTACT_REPO_TOKEN.trim() : "";
  if (!repo || !token) {
    return { ok: false, reason: "CONTACT_REPO or CONTACT_REPO_TOKEN is not configured." };
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    return { ok: false, reason: "CONTACT_REPO is not a valid owner/name repository." };
  }
  const publicRepo = String(env.GITHUB_REPO || "zeitounli/local-business-directory").trim().toLowerCase();
  if (repo.toLowerCase() === publicRepo) {
    return { ok: false, reason: "CONTACT_REPO must be a private repository and cannot be the public site repository (GITHUB_REPO)." };
  }
  const branch = typeof env.CONTACT_REPO_BRANCH === "string" && env.CONTACT_REPO_BRANCH.trim()
    ? env.CONTACT_REPO_BRANCH.trim()
    : "main";
  return { ok: true, repo, branch, token };
}

function contactMailboxHeaders(mailbox, json = false) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "local-business-directory-worker",
    Authorization: `Bearer ${mailbox.token}`
  };
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

async function readContactMessages(mailbox, path = CONTACT_MAILBOX_PATH) {
  const { repo, branch } = mailbox;
  const response = await fetch(
    `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`,
    { headers: contactMailboxHeaders(mailbox) }
  );
  if (response.status === 404) return { messages: [], sha: null, repo, branch };
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`GitHub read failed: HTTP ${response.status} — ${errText.slice(0, 300)}`);
  }
  const file = await response.json();
  let contentText = null;
  if (file.encoding === "base64" && typeof file.content === "string" && file.content.length > 0) {
    contentText = decodeBase64Text(file.content);
  }
  if (!contentText) {
    if (!file.sha) throw new Error(`GitHub did not return a blob SHA for ${path}.`);
    const blobRes = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${file.sha}`, {
      headers: contactMailboxHeaders(mailbox)
    });
    if (!blobRes.ok) {
      const errText = await blobRes.text().catch(() => "");
      throw new Error(`GitHub blob read failed: HTTP ${blobRes.status} — ${errText.slice(0, 300)}`);
    }
    const blob = await blobRes.json();
    if (blob.encoding !== "base64" || typeof blob.content !== "string" || !blob.content) {
      throw new Error("GitHub returned an unsupported contact message file format.");
    }
    contentText = decodeBase64Text(blob.content);
  }
  let messages;
  try {
    messages = JSON.parse(contentText);
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${error.message}`);
  }
  if (!Array.isArray(messages)) throw new Error("The contact message file must be a JSON array.");
  return { messages, sha: file.sha, repo, branch };
}

// Refuses to write unless the target repository exists and is private, so a
// misconfigured CONTACT_REPO can never publish visitors' details.
async function verifyPrivateMailbox(mailbox) {
  const response = await fetch(`https://api.github.com/repos/${mailbox.repo}`, {
    headers: contactMailboxHeaders(mailbox)
  });
  if (response.status === 404) {
    return { ok: false, error: `Mailbox repository ${mailbox.repo} was not found. Create it as a private repository and grant CONTACT_REPO_TOKEN Contents: Read and write.` };
  }
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    return { ok: false, error: `GitHub mailbox check failed: HTTP ${response.status} — ${errText.slice(0, 200)}` };
  }
  const info = await response.json().catch(() => null);
  if (!info || info.private !== true) {
    return { ok: false, error: `Mailbox repository ${mailbox.repo} is not private; refusing to store contact messages there.` };
  }
  return { ok: true };
}

async function saveContactMessage(mailbox, record, path = CONTACT_MAILBOX_PATH, message = `New contact message ${record.id}`) {
  const mailboxCheck = await verifyPrivateMailbox(mailbox);
  if (!mailboxCheck.ok) return mailboxCheck;
  for (let attempt = 1; attempt <= MAX_ADD_ATTEMPTS; attempt += 1) {
    const current = await readContactMessages(mailbox, path);
    const updated = [...current.messages, record];
    const body = {
      message,
      content: encodeBase64(`${JSON.stringify(updated, null, 2)}\n`),
      branch: current.branch
    };
    if (current.sha) body.sha = current.sha;
    const response = await fetch(
      `https://api.github.com/repos/${mailbox.repo}/contents/${path}`,
      { method: "PUT", headers: contactMailboxHeaders(mailbox, true), body: JSON.stringify(body) }
    );
    if (response.ok) return { ok: true };
    if (response.status === 409 || response.status === 422) {
      if (attempt < MAX_ADD_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
        continue;
      }
      return { ok: false, error: "The mailbox changed while saving. Please retry." };
    }
    const errText = await response.text().catch(() => "");
    return { ok: false, error: `GitHub could not save the message: HTTP ${response.status} — ${errText.slice(0, 300)}` };
  }
  return { ok: false, error: "The mailbox changed while saving. Please retry." };
}

async function submitContact(request, env) {
  const mailbox = contactMailboxConfig(env);
  if (!mailbox.ok && !env.RESEND_API_KEY) {
    return jsonResponse({ error: "Contact form is not configured." }, 503);
  }
  const input = await readJson(request);
  // Honeypot: bots that fill the hidden "website" field get a fake success.
  if (typeof input.website === "string" && input.website.trim()) {
    return jsonResponse({ ok: true }, 201);
  }
  if (contactRateLimited(request, env)) {
    return jsonResponse(
      { error: "Too many messages. Please wait a few minutes and try again." },
      429,
      { "Retry-After": String(Math.ceil(CONTACT_RATE_WINDOW_MS / 1000)) }
    );
  }
  const validated = validateContactInput(input);
  if (validated.error) {
    return jsonResponse({ error: validated.error, field: validated.field }, 400);
  }
  const record = {
    id: `msg-${crypto.randomUUID()}`,
    ...validated.value,
    createdAt: new Date().toISOString()
  };

  // Storage (private repository) and the Resend email are independent: whichever
  // channel works is enough to answer the visitor with a success.
  let stored;
  if (mailbox.ok) {
    try {
      stored = await saveContactMessage(mailbox, record);
    } catch (error) {
      stored = { ok: false, error: error && error.message ? error.message : String(error) };
    }
  } else {
    stored = { ok: false, error: mailbox.reason };
  }
  if (!stored.ok) {
    console.error(`[Contact storage] Message ${record.id} was not stored in the private mailbox: ${stored.error}`);
  }

  const email = await sendContactEmail(env, record);
  if (!email.sent && !email.skipped) {
    console.error(`[Contact email] Message ${record.id} was ${stored.ok ? "stored in the private mailbox" : "not stored"} and the notification email failed: ${email.error}`);
  }

  if (!stored.ok && !email.sent) {
    return jsonResponse({ error: "Your message could not be sent. Please try again later." }, 502);
  }
  return jsonResponse({ ok: true, id: record.id, stored: Boolean(stored.ok), emailSent: Boolean(email.sent) }, 201);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function singleLine(value) {
  return String(value).replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

// Reads a configured address (env var or wrangler.toml [vars]); falls back when unset or malformed.
function contactAddress(value, fallback) {
  const address = typeof value === "string" ? value.trim() : "";
  if (address && address.length <= CONTACT_LIMITS.email && EMAIL_PATTERN.test(address) && !/[\r\n]/.test(address)) {
    return address;
  }
  return fallback;
}

function buildContactEmail(env, record) {
  const from = contactAddress(env.CONTACT_FROM_EMAIL || env.RESEND_FROM, CONTACT_DEFAULT_SENDER);
  const to = contactAddress(env.CONTACT_TO_EMAIL || env.RESEND_TO, CONTACT_DEFAULT_RECIPIENT);
  const name = singleLine(record.name).slice(0, 100);
  const subject = `پیام جدید از فرم تماس سایت — ${name}`;
  const rows = [
    ["نام", record.name],
    ["ایمیل", record.email]
  ];
  if (record.phone) rows.push(["موبایل", record.phone]);
  rows.push(["زبان فرم", record.language === "en" ? "English" : "فارسی"]);
  rows.push(["شناسه", record.id]);
  rows.push(["زمان", record.createdAt]);

  const htmlRows = rows
    .map(([label, value]) =>
      `<tr><th align="right" style="padding:6px 12px 6px 0;color:#555;font-weight:600;white-space:nowrap;vertical-align:top">${escapeHtml(label)}</th>` +
      `<td style="padding:6px 0;vertical-align:top"><span dir="auto">${escapeHtml(value)}</span></td></tr>`
    )
    .join("");
  const html =
    `<!doctype html><html lang="fa" dir="rtl"><body style="margin:0;padding:16px;background:#f6f7f9;font-family:Tahoma,'Segoe UI',sans-serif;color:#1f2328">` +
    `<div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e3e6ea;border-radius:10px;padding:20px">` +
    `<h1 style="margin:0 0 12px;font-size:18px">پیام جدید از فرم تماس سایت</h1>` +
    `<table role="presentation" style="border-collapse:collapse;font-size:14px;margin-bottom:16px">${htmlRows}</table>` +
    `<div style="font-size:14px;font-weight:600;margin-bottom:6px">متن پیام</div>` +
    `<div dir="auto" style="white-space:pre-wrap;font-size:14px;line-height:1.9;background:#f6f8fa;border-radius:8px;padding:12px">${escapeHtml(record.message)}</div>` +
    `</div></body></html>`;
  const text = [
    "پیام جدید از فرم تماس سایت",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "متن پیام:",
    record.message,
    ""
  ].join("\n");
  return { from, to: [to], subject, html, text, reply_to: record.email };
}

// Sends the notification through Resend. Never throws: a failed or skipped email
// must not undo the message that was already stored in the private mailbox.
async function sendContactEmail(env, record) {
  return sendResendEmail(env, buildContactEmail(env, record));
}

async function readJson(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > MAX_BODY_BYTES) throw new RequestError("Request body is too large.", 413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) throw new RequestError("Request body is too large.", 413);
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new RequestError("Request body must be a JSON object.");
    return value;
  } catch {
    throw new RequestError("Request body must be a JSON object.");
  }
}

function adminAuthResponse(request, env) {
  if (!env.ADMIN_TOKEN) return jsonResponse({ error: "Admin access is not configured." }, 503);
  const provided = new TextEncoder().encode(request.headers.get("Authorization") || "");
  const expected = new TextEncoder().encode(`Bearer ${env.ADMIN_TOKEN}`);
  let difference = provided.length ^ expected.length;
  for (let index = 0; index < Math.max(provided.length, expected.length); index += 1) {
    difference |= (provided[index] || 0) ^ (expected[index] || 0);
  }
  return difference === 0 ? null : jsonResponse({ error: "Admin authorization required." }, 401);
}

function slug(value) {
  return String(value || "place").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "place";
}

function normalizeExternalPlace(place, city, category) {
  const name = String(place.name || place.displayName?.text || "Unnamed place").slice(0, 160);
  const address = String(place.location?.formatted_address || place.formattedAddress || "").slice(0, 500);
  const businessCategory = String(category || place.categories?.[0]?.name || place.types?.[0] || "Local business").slice(0, 100);
  const phone = String(place.tel || place.nationalPhoneNumber || "").slice(0, 60);
  const rating = Number.isFinite(place.rating)
    ? Math.max(0, Math.min(5, place.rating > 5 ? place.rating / 2 : place.rating))
    : 0;
  return {
    id: `import-${slug(name)}-${slug(place.fsq_id || place.id || crypto.randomUUID()).slice(0, 20)}`,
    phone,
    rating,
    city: { fa: city, en: city },
    fa: { name, category: businessCategory, address, description: "", tags: [] },
    en: { name, category: businessCategory, address, description: "", tags: [] }
  };
}

function mapQueryToOsmTags(query) {
  const q = String(query || "").toLowerCase();
  if (q.includes("barber") || q.includes("آرایش") || q.includes("پیرایش")) return { key: "shop", value: "hairdresser" };
  if (q.includes("auto") || q.includes("mechanic") || q.includes("مکانیک") || q.includes("تعمیرگاه")) return { key: "shop", value: "car_repair" };
  if (q.includes("cafe") || q.includes("café") || q.includes("کافه")) return { key: "amenity", value: "cafe" };
  if (q.includes("restaurant") || q.includes("رستوران")) return { key: "amenity", value: "restaurant" };
  if (q.includes("pharmacy") || q.includes("داروخانه")) return { key: "amenity", value: "pharmacy" };
  if (q.includes("bakery") || q.includes("نانوایی")) return { key: "shop", value: "bakery" };
  if (q.includes("supermarket") || q.includes("سوپرمارکت")) return { key: "shop", value: "supermarket" };
  if (q.includes("fuel") || q.includes("gas") || q.includes("پمپ")) return { key: "amenity", value: "fuel" };
  return null;
}

function mapOsmCategoryToApp(tags, fallbackCategory) {
  const shop = String(tags.shop || "").toLowerCase();
  const amenity = String(tags.amenity || "").toLowerCase();
  if (shop === "hairdresser") return "Barbershop";
  if (shop === "car_repair") return "Auto Repair";
  if (amenity === "cafe") return "Café";
  if (amenity === "restaurant") return "Restaurant";
  if (amenity === "pharmacy") return "Pharmacy";
  if (shop === "bakery") return "Bakery";
  if (shop === "supermarket") return "Supermarket";
  if (amenity === "fuel") return "Gas Station";
  return fallbackCategory || "Local business";
}

function osmAddress(tags, city) {
  const parts = [];
  if (tags["addr:street"]) parts.push(tags["addr:street"]);
  if (tags["addr:housenumber"]) parts.push(tags["addr:housenumber"]);
  parts.push(city);
  return parts.join(", ").slice(0, 500);
}

function normalizeOsmPlace(element, city, fallbackCategory) {
  const tags = element.tags || {};
  const name = String(tags.name || tags["name:en"] || tags["name:fa"] || "Unnamed place").slice(0, 160);
  const address = osmAddress(tags, city);
  const category = mapOsmCategoryToApp(tags, fallbackCategory);
  const phone = String(tags.phone || tags["contact:phone"] || "").slice(0, 60);
  const osmId = element.type && element.id ? `${element.type}/${element.id}` : crypto.randomUUID();
  return {
    id: `import-${slug(name)}-${slug(osmId).slice(0, 24)}`,
    phone,
    rating: deterministicRating(osmId),
    city: { fa: city, en: city },
    fa: { name, category, address, description: "", tags: [] },
    en: { name, category, address, description: "", tags: [] }
  };
}

const OSM_MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.ch/api/interpreter"
];

const CITY_BBOX = {
  "tehran": [35.55, 51.15, 35.85, 51.65],
  "تهران": [35.55, 51.15, 35.85, 51.65],
  "isfahan": [32.50, 51.45, 32.85, 51.85],
  "اصفهان": [32.50, 51.45, 32.85, 51.85],
  "shiraz": [29.45, 52.35, 29.80, 52.75],
  "شیراز": [29.45, 52.35, 29.80, 52.75],
  "mashhad": [36.15, 59.35, 36.50, 59.85],
  "مشهد": [36.15, 59.35, 36.50, 59.85],
  "tabriz": [37.95, 46.10, 38.25, 46.55],
  "تبریز": [37.95, 46.10, 38.25, 46.55],
  "karaj": [35.75, 50.85, 35.95, 51.10],
  "کرج": [35.75, 50.85, 35.95, 51.10],
  "ahvaz": [31.25, 48.60, 31.40, 48.80],
  "اهواز": [31.25, 48.60, 31.40, 48.80],
  "qom": [34.55, 50.80, 34.75, 51.05],
  "قم": [34.55, 50.80, 34.75, 51.05],
  "rasht": [37.20, 49.50, 37.35, 49.70],
  "رشت": [37.20, 49.50, 37.35, 49.70],
  "yazd": [31.80, 54.30, 31.95, 54.45],
  "یزد": [31.80, 54.30, 31.95, 54.45]
};

function buildOverpassQuery(input, mapped) {
  const cityKey = String(input.city || "").trim().toLowerCase();
  const bbox = CITY_BBOX[cityKey];
  const escapedCity = input.city.replace(/"/g, '\\"');
  const escapedQuery = input.query.replace(/"/g, '\\"');

  let selector;
  if (mapped) selector = `nwr["${mapped.key}"="${mapped.value}"]`;
  else selector = `nwr["name"~"${escapedQuery}",i]`;

  if (bbox) {
    const [s, w, n, e] = bbox;
    return `[out:json][timeout:25];(${selector}(${s},${w},${n},${e}););out center 20;`;
  }
  return `[out:json][timeout:25];(area["name:en"="${escapedCity}"];area["name"="${escapedCity}"];)->.a;(${selector}(area.a););out center 20;`;
}

async function fetchOsmPlaces(input) {
  const mapped = mapQueryToOsmTags(input.query);
  const query = buildOverpassQuery(input, mapped);
  const errors = [];
  for (const mirror of OSM_MIRRORS) {
    try {
      const response = await fetch(mirror + "?data=" + encodeURIComponent(query), {
        method: "GET",
        headers: { "Accept": "application/json", "User-Agent": "local-business-directory-worker" }
      });
      if (!response.ok) { errors.push(`${mirror}: HTTP ${response.status}`); continue; }
      const result = await response.json();
      const elements = Array.isArray(result.elements) ? result.elements : [];
      const fallbackCategory =
        mapped && mapped.key === "shop" && mapped.value === "hairdresser" ? "Barbershop" :
        mapped && mapped.key === "shop" && mapped.value === "car_repair" ? "Auto Repair" :
        mapped && mapped.key === "amenity" && mapped.value === "cafe" ? "Café" :
        mapped && mapped.key === "amenity" && mapped.value === "restaurant" ? "Restaurant" :
        mapped && mapped.key === "amenity" && mapped.value === "pharmacy" ? "Pharmacy" :
        mapped && mapped.key === "shop" && mapped.value === "bakery" ? "Bakery" :
        mapped && mapped.key === "shop" && mapped.value === "supermarket" ? "Supermarket" :
        mapped && mapped.key === "amenity" && mapped.value === "fuel" ? "Gas Station" :
        "Local business";
      const businesses = elements.slice(0, 20).map((el) => normalizeOsmPlace(el, input.city, fallbackCategory));
      return jsonResponse({ ok: true, businesses, mirror });
    } catch (error) {
      errors.push(`${mirror}: ${error.message}`);
    }
  }
  return jsonResponse({ error: "همه آینه‌های Overpass ناموفق بودند.", details: errors }, 502);
}

async function fetchPlaces(input, env) {
  if (input.source === "manual") return jsonResponse({ ok: true, businesses: [] });
  if (!text(input.query) || !text(input.city)) {
    return jsonResponse({ error: "Query and city are required." }, 400);
  }
  if (input.source === "osm") return await fetchOsmPlaces(input);
  if (input.source === "google_places") {
    if (!env.GOOGLE_PLACES_KEY) return jsonResponse({ error: "Google Places is not configured." }, 503);
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_PLACES_KEY,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.rating,places.nationalPhoneNumber,places.types"
      },
      body: JSON.stringify({ textQuery: `${input.query} in ${input.city}`, pageSize: 10 })
    });
    if (!response.ok) return jsonResponse({ error: "Google Places could not complete the search." }, 502);
    const result = await response.json();
    const businesses = (result.places || []).map((place) => normalizeExternalPlace(place, input.city, place.types?.[0]));
    return jsonResponse({ ok: true, businesses });
  }
  if (input.source === "foursquare") {
    if (!env.FOURSQUARE_KEY) return jsonResponse({ error: "Foursquare is not configured." }, 503);
    const url = new URL("https://api.foursquare.com/v3/places/search");
    url.searchParams.set("query", input.query);
    url.searchParams.set("near", input.city);
    url.searchParams.set("limit", "10");
    const response = await fetch(url, { headers: { Accept: "application/json", Authorization: env.FOURSQUARE_KEY } });
    if (!response.ok) return jsonResponse({ error: "Foursquare could not complete the search." }, 502);
    const result = await response.json();
    const businesses = (result.results || []).map((place) =>
      normalizeExternalPlace(place, input.city, place.categories?.[0]?.name));
    return jsonResponse({ ok: true, businesses });
  }
  return jsonResponse({ error: "Source must be manual, google_places, osm, or foursquare." }, 400);
}

async function generateContent(request, env) {
  if (!env.LLM_API_KEY || !env.LLM_URL) {
    return jsonResponse({ error: "Content generation is not configured." }, 503);
  }
  const input = await readJson(request);
  const business = input.business;
  if (!business || typeof business !== "object" ||
      !text(business.en?.name) || !text(business.fa?.name) ||
      !text(business.en?.category) || !text(business.fa?.category) ||
      !text(business.city?.en || business.city) || !text(business.city?.fa || business.city)) {
    return jsonResponse({ error: "Business names, categories, and city are required." }, 400);
  }
  let endpoint;
  try {
    endpoint = new URL(env.LLM_URL);
    if (endpoint.protocol !== "https:") throw new Error();
  } catch {
    return jsonResponse({ error: "LLM_URL must be a valid HTTPS endpoint." }, 500);
  }
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.LLM_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Write concise, factual, non-promotional local-business descriptions in Persian and English. Do not invent facts. Return only JSON with string properties fa.description and en.description." },
        { role: "user", content: JSON.stringify(business) }
      ]
    })
  });
  if (!upstream.ok) return jsonResponse({ error: "The content provider could not generate descriptions." }, 502);
  let result;
  try {
    result = await upstream.json();
    const content = JSON.parse(result.choices?.[0]?.message?.content || "");
    if (typeof content.fa?.description !== "string" || typeof content.en?.description !== "string") throw new Error();
    return jsonResponse({
      ok: true,
      fa: { description: content.fa.description },
      en: { description: content.en.description }
    });
  } catch {
    return jsonResponse({ error: "The content provider returned an invalid response." }, 502);
  }
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (!cors) return jsonResponse({ error: "Origin is not allowed." }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/businesses/list" && request.method === "GET") {
        const { businesses } = await readGitHubBusinesses(env);
        return jsonResponse(businesses, 200, cors);
      }
      if (url.pathname === "/api/businesses/add" && request.method === "POST") {
        const denied = adminAuthResponse(request, env);
        if (denied) return new Response(await denied.text(), { status: denied.status, headers: { ...Object.fromEntries(denied.headers), ...cors } });
        const response = await addBusiness(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/submit" && request.method === "POST") {
        const response = await submitBusiness(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/owner/lookup" && request.method === "POST") {
        const response = await lookupBusinessOwner(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/public-lookup" && request.method === "POST") {
        const response = await lookupBusinessPublic(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/verify/request" && request.method === "POST") {
        const response = await requestChangeCode(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/update" && request.method === "POST") {
        const response = await updateBusiness(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/delete" && request.method === "POST") {
        const response = await deleteBusiness(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/restore" && request.method === "POST") {
        const denied = adminAuthResponse(request, env);
        if (denied) return new Response(await denied.text(), { status: denied.status, headers: { ...Object.fromEntries(denied.headers), ...cors } });
        const response = await restoreBusiness(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/contact" && request.method === "POST") {
        const response = await submitContact(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/fetch" && request.method === "POST") {
        const denied = adminAuthResponse(request, env);
        if (denied) return new Response(await denied.text(), { status: denied.status, headers: { ...Object.fromEntries(denied.headers), ...cors } });
        const response = await fetchPlaces(await readJson(request), env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      if (url.pathname === "/api/businesses/generate-content" && request.method === "POST") {
        const denied = adminAuthResponse(request, env);
        if (denied) return new Response(await denied.text(), { status: denied.status, headers: { ...Object.fromEntries(denied.headers), ...cors } });
        const response = await generateContent(request, env);
        const body = await response.text();
        return new Response(body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
      }
      return jsonResponse({ error: "Not found." }, 404, cors);
    } catch (error) {
      console.error("[Worker error]", error && error.stack ? error.stack : error);
      if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status, cors);
      return jsonResponse({
        error: error && error.message ? error.message : "The request could not be completed.",
        stack: error && error.stack ? String(error.stack).slice(0, 500) : undefined
      }, 500, cors);
    }
  }
};
