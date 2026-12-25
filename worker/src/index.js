const ALLOWED_ORIGIN = "https://zeitounli.github.io";
const DATA_PATH = "data/businesses.json";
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

  // === شهر ===
  let city;
  if (typeof input.city === "string" && input.city.trim()) {
    city = { fa: input.city.trim(), en: input.city.trim() };
  } else if (input.city && typeof input.city === "object" &&
      input.city.fa && input.city.en) {
    city = { fa: String(input.city.fa).trim(), en: String(input.city.en).trim() };
  } else {
    throw new Error("City must be a name or include Persian and English names.");
  }

  // === استان (جدید) ===
  let province = null;
  if (typeof input.province === "string" && input.province.trim()) {
    province = { fa: input.province.trim(), en: input.province.trim() };
  } else if (input.province && typeof input.province === "object" &&
      input.province.fa && input.province.en) {
    province = { fa: String(input.province.fa).trim(), en: String(input.province.en).trim() };
  }

  // === مختصات (جدید) ===
  let lat = null;
  let lng = null;
  if (input.lat !== undefined && input.lat !== null && input.lat !== "") {
    const latNum = Number(input.lat);
    if (Number.isFinite(latNum) && latNum >= -90 && latNum <= 90) {
      lat = latNum;
    }
  }
  if (input.lng !== undefined && input.lng !== null && input.lng !== "") {
    const lngNum = Number(input.lng);
    if (Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180) {
      lng = lngNum;
    }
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
  const id = input.id === undefined ? crypto.randomUUID() : input.id;
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error("ID must contain lowercase letters, numbers, and hyphens.");
  }
  const normalized = {
    id,
    phone: typeof input.phone === "string" ? input.phone.trim() : "",
    rating: input.rating === undefined ? 0 : input.rating,
    city,
    province,
    lat,
    lng
  };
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

async function readGitHubBusinesses(env) {
  const { repo, branch } = githubConfig(env);
  const url = `https://api.github.com/repos/${repo}/contents/${DATA_PATH}?ref=${encodeURIComponent(branch)}`;
  const response = await fetch(url, { headers: githubHeaders(env) });
  if (!response.ok) throw new Error("Unable to read the business directory from GitHub.");
  const file = await response.json();
  if (file.encoding !== "base64" || typeof file.content !== "string") {
    throw new Error("GitHub returned an unsupported business file format.");
  }
  const binary = atob(file.content.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const businesses = JSON.parse(new TextDecoder().decode(bytes));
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

async function addBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: "Business submissions are not configured." }, 503);
  const input = await readJson(request);
  let business;
  try {
    business = normalizeBusiness(input);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }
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
  if (response.status === 409 || response.status === 422) {
    return jsonResponse({ error: "The directory changed while saving. Please retry." }, 409);
  }
  if (!response.ok) return jsonResponse({ error: "GitHub could not save the business listing." }, 502);
  return jsonResponse({ ok: true, id: business.id }, 201);
}

async function submitBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: "Business submissions are not configured." }, 503);
  const input = await readJson(request);
  let business;
  try {
    business = normalizeBusiness(input);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }
  business.id = `user-${crypto.randomUUID()}`;
  business.rating = business.rating || 0;
  business.submittedAt = new Date().toISOString();

  const current = await readGitHubBusinesses(env);
  const updated = [...current.businesses, business];
  const response = await fetch(
    `https://api.github.com/repos/${current.repo}/contents/${DATA_PATH}`,
    {
      method: "PUT",
      headers: githubHeaders(env, true),
      body: JSON.stringify({
        message: `New user submission: ${business.fa.name}`,
        content: encodeBase64(`${JSON.stringify(updated, null, 2)}\n`),
        sha: current.sha,
        branch: current.branch
      })
    }
  );
  if (response.status === 409 || response.status === 422) {
    return jsonResponse({ error: "The directory changed while saving. Please retry." }, 409);
  }
  if (!response.ok) return jsonResponse({ error: "GitHub could not save the business." }, 502);
  return jsonResponse({ ok: true, id: business.id }, 201);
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
  const lat = Number.isFinite(place.location?.latitude) ? place.location.latitude
    : Number.isFinite(place.geocodes?.main?.location?.latitude) ? place.geocodes.main.location.latitude : null;
  const lng = Number.isFinite(place.location?.longitude) ? place.location.longitude
    : Number.isFinite(place.geocodes?.main?.location?.longitude) ? place.geocodes.main.location.longitude : null;
  return {
    id: `import-${slug(name)}-${slug(place.fsq_id || place.id || crypto.randomUUID()).slice(0, 20)}`,
    phone,
    rating,
    city: { fa: city, en: city },
    province: null,
    lat,
    lng,
    fa: { name, category: businessCategory, address, description: "", tags: [] },
    en: { name, category: businessCategory, address, description: "", tags: [] }
  };
}

// --- نگاشت query فارسی/انگلیسی به تگ OSM (۱۸۶ دسته) ---
function mapQueryToOsmTags(query) {
  const q = String(query || "").toLowerCase();

  // === Food & Drink ===
  if (q.includes("رستوران") || q.includes("restaurant")) return { key: "amenity", value: "restaurant" };
  if (q.includes("فست") || q.includes("fast")) return { key: "amenity", value: "fast_food" };
  if (q.includes("کافه") || q.includes("cafe") || q.includes("café")) return { key: "amenity", value: "cafe" };
  if (q.includes("قهوه") || q.includes("coffee")) return { key: "amenity", value: "cafe" };
  if (q.includes("چای") || q.includes("tea")) return { key: "amenity", value: "cafe" };
  if (q.includes("بستنی") || q.includes("ice cream")) return { key: "amenity", value: "ice_cream" };
  if (q.includes("قنادی") || q.includes("شیرینی") || q.includes("pastry") || q.includes("confectionery")) return { key: "shop", value: "confectionery" };
  if (q.includes("نانوایی") || q.includes("bakery")) return { key: "shop", value: "bakery" };
  if (q.includes("کباب") || q.includes("kebab")) return { key: "amenity", value: "restaurant" };
  if (q.includes("پیتزا") || q.includes("pizza")) return { key: "amenity", value: "restaurant" };
  if (q.includes("ساندویچ") || q.includes("sandwich")) return { key: "amenity", value: "fast_food" };
  if (q.includes("برنج") || q.includes("rice")) return { key: "shop", value: "rice" };
  if (q.includes("خواربار") || q.includes("grocery")) return { key: "shop", value: "grocery" };
  if (q.includes("سوپرمارکت") || q.includes("supermarket")) return { key: "shop", value: "supermarket" };
  if (q.includes("میوه") || q.includes("سبزی") || q.includes("greengrocer")) return { key: "shop", value: "greengrocer" };
  if (q.includes("قصابی") || q.includes("butcher")) return { key: "shop", value: "butcher" };
  if (q.includes("مرغ") || q.includes("ماهی") || q.includes("seafood")) return { key: "shop", value: "seafood" };
  if (q.includes("لبنیات") || q.includes("dairy")) return { key: "shop", value: "dairy" };
  if (q.includes("عطاری") || q.includes("herbal")) return { key: "shop", value: "herbalist" };
  if (q.includes("ادویه") || q.includes("spice")) return { key: "shop", value: "spices" };
  if (q.includes("خشکبار") || q.includes("آجیل") || q.includes("nuts")) return { key: "shop", value: "nuts" };
  if (q.includes("نوشیدنی") || q.includes("beverage")) return { key: "shop", value: "beverages" };

  // === Shopping & Fashion ===
  if (q.includes("پوشاک") || q.includes("لباس") || q.includes("clothes") || q.includes("clothing")) return { key: "shop", value: "clothes" };
  if (q.includes("کفش") || q.includes("shoe")) return { key: "shop", value: "shoes" };
  if (q.includes("کیف") || q.includes("bag")) return { key: "shop", value: "bags" };
  if (q.includes("ورزشی") || q.includes("sport")) return { key: "shop", value: "sports" };
  if (q.includes("عروس") || q.includes("bridal")) return { key: "shop", value: "bridal" };
  if (q.includes("پارچه") || q.includes("fabric")) return { key: "shop", value: "fabric" };
  if (q.includes("خیاط") || q.includes("tailor")) return { key: "shop", value: "tailor" };
  if (q.includes("طلا") || q.includes("جواهر") || q.includes("jewelry")) return { key: "shop", value: "jewelry" };
  if (q.includes("نقره") || q.includes("silver")) return { key: "shop", value: "jewelry" };
  if (q.includes("ساعت") || q.includes("watch")) return { key: "shop", value: "watches" };
  if (q.includes("عینک") || q.includes("optician")) return { key: "shop", value: "optician" };
  if (q.includes("آرایشی") || q.includes("بهداشتی") || q.includes("cosmetic")) return { key: "shop", value: "cosmetics" };
  if (q.includes("عطر") || q.includes("ادکلن") || q.includes("perfume")) return { key: "shop", value: "perfumery" };
  if (q.includes("لوازم خانگی") || q.includes("appliance")) return { key: "shop", value: "appliance" };
  if (q.includes("آشپزخانه") || q.includes("kitchen")) return { key: "shop", value: "kitchen" };
  if (q.includes("مبلمان") || q.includes("دکوراسیون") || q.includes("furniture")) return { key: "shop", value: "furniture" };
  if (q.includes("فرش") || q.includes("موکت") || q.includes("carpet")) return { key: "shop", value: "carpet" };
  if (q.includes("پرده") || q.includes("curtain")) return { key: "shop", value: "curtain" };
  if (q.includes("لوازم برقی") || q.includes("الکترونیک") || q.includes("electronic")) return { key: "shop", value: "electronics" };
  if (q.includes("موبایل") || q.includes("mobile")) return { key: "shop", value: "mobile_phone" };
  if (q.includes("کامپیوتر") || q.includes("لپ‌تاپ") || q.includes("computer")) return { key: "shop", value: "computer" };
  if (q.includes("کتاب") || q.includes("book")) return { key: "shop", value: "books" };
  if (q.includes("التحریر") || q.includes("stationery")) return { key: "shop", value: "stationery" };
  if (q.includes("اسباب‌بازی") || q.includes("toy")) return { key: "shop", value: "toys" };
  if (q.includes("گل") || q.includes("flower") || q.includes("florist")) return { key: "shop", value: "florist" };
  if (q.includes("هدیه") || q.includes("gift")) return { key: "shop", value: "gift" };
  if (q.includes("دوچرخه") || q.includes("bicycle")) return { key: "shop", value: "bicycle" };

  // === Services ===
  if (q.includes("آرایشگاه") || q.includes("پیرایش") || q.includes("barber") || q.includes("hairdresser")) return { key: "shop", value: "hairdresser" };
  if (q.includes("سالن زیبایی") || q.includes("beauty") || q.includes("salon")) return { key: "shop", value: "beauty" };
  if (q.includes("ناخن") || q.includes("nail")) return { key: "shop", value: "beauty" };
  if (q.includes("خالکوبی") || q.includes("tattoo")) return { key: "shop", value: "tattoo" };
  if (q.includes("ماساژ") || q.includes("massage")) return { key: "shop", value: "massage" };
  if (q.includes("سونا") || q.includes("spa") || q.includes("حمام")) return { key: "leisure", value: "spa" };
  if (q.includes("خشکشویی") || q.includes("dry clean")) return { key: "shop", value: "dry_cleaning" };
  if (q.includes("قالیشویی") || q.includes("carpet clean")) return { key: "shop", value: "dry_cleaning" };
  if (q.includes("لباسشویی") || q.includes("laundry")) return { key: "shop", value: "laundry" };
  if (q.includes("تعمیرگاه") || q.includes("مکانیک") || q.includes("mechanic")) return { key: "shop", value: "car_repair" };
  if (q.includes("صافکاری") || q.includes("نقاشی") || q.includes("body shop")) return { key: "shop", value: "car_repair" };
  if (q.includes("یدکی") || q.includes("auto part")) return { key: "shop", value: "car_parts" };
  if (q.includes("لاستیک") || q.includes("tire")) return { key: "shop", value: "tyres" };
  if (q.includes("تعمیر لوازم") || q.includes("appliance repair")) return { key: "craft", value: "electronics_repair" };
  if (q.includes("تعمیر موبایل") || q.includes("phone repair")) return { key: "shop", value: "mobile_phone" };
  if (q.includes("تعمیر کامپیوتر") || q.includes("computer repair")) return { key: "shop", value: "computer" };
  if (q.includes("تعمیر ساعت") || q.includes("watch repair")) return { key: "shop", value: "watches" };
  if (q.includes("کلید") || q.includes("قفل") || q.includes("locksmith")) return { key: "shop", value: "locksmith" };
  if (q.includes("تعمیر کفش") || q.includes("shoe repair")) return { key: "shop", value: "shoe_repair" };
  if (q.includes("عکاسی") || q.includes("عکس") || q.includes("photo")) return { key: "shop", value: "photo" };
  if (q.includes("چاپ") || q.includes("پرینت") || q.includes("print")) return { key: "shop", value: "copyshop" };
  if (q.includes("کپی") || q.includes("copy")) return { key: "shop", value: "copyshop" };
  if (q.includes("ترجمه") || q.includes("translation")) return { key: "office", value: "translator" };
  if (q.includes("حسابداری") || q.includes("accounting")) return { key: "office", value: "accountant" };
  if (q.includes("وکالت") || q.includes("وکیل") || q.includes("lawyer")) return { key: "office", value: "lawyer" };
  if (q.includes("مهندس") || q.includes("معماری") || q.includes("architect")) return { key: "office", value: "architect" };
  if (q.includes("املاک") || q.includes("real estate")) return { key: "office", value: "estate_agent" };
  if (q.includes("بیمه") || q.includes("insurance")) return { key: "office", value: "insurance" };
  if (q.includes("صرافی") || q.includes("exchange")) return { key: "office", value: "financial" };
  if (q.includes("بانک") || q.includes("bank")) return { key: "amenity", value: "bank" };
  if (q.includes("پست") || q.includes("post")) return { key: "amenity", value: "post_office" };
  if (q.includes("نظافت") || q.includes("cleaning")) return { key: "shop", value: "cleaning" };

  // === Health & Medical ===
  if (q.includes("داروخانه") || q.includes("pharmacy")) return { key: "amenity", value: "pharmacy" };
  if (q.includes("پزشک") || q.includes("doctor")) return { key: "amenity", value: "doctors" };
  if (q.includes("دندان") || q.includes("dentist")) return { key: "amenity", value: "dentist" };
  if (q.includes("قلب") || q.includes("cardio")) return { key: "amenity", value: "doctors" };
  if (q.includes("اطفال") || q.includes("pediatric")) return { key: "amenity", value: "doctors" };
  if (q.includes("پوست") || q.includes("dermatolog")) return { key: "amenity", value: "doctors" };
  if (q.includes("زنان") || q.includes("gynecolog")) return { key: "amenity", value: "doctors" };
  if (q.includes("چشم") || q.includes("ophthalmolog")) return { key: "amenity", value: "doctors" };
  if (q.includes("فیزیوتراپی") || q.includes("physio")) return { key: "amenity", value: "physiotherapist" };
  if (q.includes("آزمایشگاه") || q.includes("laboratory")) return { key: "amenity", value: "laboratory" };
  if (q.includes("رادیولوژی") || q.includes("radiology")) return { key: "amenity", value: "radiology" };
  if (q.includes("سونوگرافی") || q.includes("sonograph")) return { key: "amenity", value: "doctors" };
  if (q.includes("کلینیک") || q.includes("clinic")) return { key: "amenity", value: "clinic" };
  if (q.includes("بیمارستان") || q.includes("hospital")) return { key: "amenity", value: "hospital" };
  if (q.includes("دامپزشکی") || q.includes("veterinary") || q.includes("vet")) return { key: "amenity", value: "veterinary" };
  if (q.includes("روان") || q.includes("psycholog")) return { key: "amenity", value: "doctors" };
  if (q.includes("مامایی") || q.includes("midwif")) return { key: "amenity", value: "doctors" };

  // === Education ===
  if (q.includes("مهد") || q.includes("kindergarten")) return { key: "amenity", value: "kindergarten" };
  if (q.includes("دبستان") || q.includes("دبیرستان") || q.includes("مدرسه") || q.includes("school")) return { key: "amenity", value: "school" };
  if (q.includes("زبان") || q.includes("language")) return { key: "amenity", value: "language_school" };
  if (q.includes("رانندگی") || q.includes("driving")) return { key: "amenity", value: "driving_school" };
  if (q.includes("موسیقی") || q.includes("music")) return { key: "amenity", value: "music_school" };
  if (q.includes("هنر") || q.includes("art")) return { key: "amenity", value: "art_school" };
  if (q.includes("کامپیوتر") && q.includes("آموزش")) return { key: "amenity", value: "computer_school" };
  if (q.includes("کنکور") || q.includes("test prep")) return { key: "amenity", value: "school" };
  if (q.includes("فنی") || q.includes("حرفه") || q.includes("vocational")) return { key: "amenity", value: "school" };
  if (q.includes("مربی") || q.includes("tutor")) return { key: "office", value: "educational_institution" };

  // === Sports & Recreation ===
  if (q.includes("بدنسازی") || q.includes("gym") || q.includes("fitness")) return { key: "leisure", value: "fitness_centre" };
  if (q.includes("استخر") || q.includes("swim")) return { key: "leisure", value: "swimming_pool" };
  if (q.includes("باشگاه") || q.includes("sport")) return { key: "leisure", value: "sports_centre" };
  if (q.includes("فوتبال") || q.includes("football") || q.includes("soccer")) return { key: "leisure", value: "pitch" };
  if (q.includes("رزمی") || q.includes("martial")) return { key: "leisure", value: "sports_centre" };
  if (q.includes("یوگا") || q.includes("yoga")) return { key: "leisure", value: "fitness_centre" };
  if (q.includes("پیلاتس") || q.includes("pilates")) return { key: "leisure", value: "fitness_centre" };
  if (q.includes("شهربازی") || q.includes("amusement")) return { key: "leisure", value: "amusement_arcade" };
  if (q.includes("پارک") || q.includes("playground")) return { key: "leisure", value: "playground" };
  if (q.includes("سینما") || q.includes("cinema")) return { key: "amenity", value: "cinema" };
  if (q.includes("تئاتر") || q.includes("theater") || q.includes("theatre")) return { key: "amenity", value: "theatre" };
  if (q.includes("موزه") || q.includes("museum")) return { key: "tourism", value: "museum" };
  if (q.includes("گالری") || q.includes("gallery")) return { key: "tourism", value: "gallery" };

  // === Automotive ===
  if (q.includes("نمایشگاه") || q.includes("car deal")) return { key: "shop", value: "car" };
  if (q.includes("کارواش") || q.includes("car wash")) return { key: "amenity", value: "car_wash" };
  if (q.includes("پارکینگ") || q.includes("parking")) return { key: "amenity", value: "parking" };
  if (q.includes("تاکسی") || q.includes("taxi")) return { key: "amenity", value: "taxi" };
  if (q.includes("اجاره خودرو") || q.includes("car rental")) return { key: "amenity", value: "car_rental" };
  if (q.includes("موتور") || q.includes("motorcycle")) return { key: "shop", value: "motorcycle" };

  // === Accommodation ===
  if (q.includes("هتل") || q.includes("hotel")) return { key: "tourism", value: "hotel" };
  if (q.includes("مهمان‌پذیر") || q.includes("guest house")) return { key: "tourism", value: "guest_house" };
  if (q.includes("مسافرخانه") || q.includes("hostel")) return { key: "tourism", value: "hostel" };
  if (q.includes("آژانس مسافرتی") || q.includes("travel agency")) return { key: "shop", value: "travel_agency" };
  if (q.includes("بوم‌گردی") || q.includes("eco-lodge")) return { key: "tourism", value: "chalet" };

  // === Office & Professional ===
  if (q.includes("شرکت") || q.includes("company")) return { key: "office", value: "company" };
  if (q.includes("دفتر فنی") || q.includes("technical office")) return { key: "office", value: "engineer" };
  if (q.includes("استخدام") || q.includes("employment")) return { key: "office", value: "employment_agency" };
  if (q.includes("انتشارات") || q.includes("publisher")) return { key: "office", value: "publisher" };

  // === Manufacturing ===
  if (q.includes("کارگاه چوب") || q.includes("carpenter")) return { key: "craft", value: "carpenter" };
  if (q.includes("کارگاه فلز") || q.includes("metal")) return { key: "craft", value: "metal_construction" };
  if (q.includes("کارگاه سفال") || q.includes("pottery")) return { key: "craft", value: "pottery" };
  if (q.includes("کارگاه شیشه") || q.includes("glass")) return { key: "craft", value: "glaziery" };
  if (q.includes("کارگاه برق") || q.includes("electrician")) return { key: "craft", value: "electrician" };
  if (q.includes("کارگاه لوله") || q.includes("plumber")) return { key: "craft", value: "plumber" };
  if (q.includes("کارگاه جوش") || q.includes("welding")) return { key: "craft", value: "metal_construction" };
  if (q.includes("قالی‌بافی") || q.includes("carpet weav")) return { key: "craft", value: "carpet_weaver" };

  return null;
}

// --- نگاشت تگ OSM به دسته‌ی نمایشی ---
function mapOsmCategoryToApp(tags, fallbackCategory) {
  const shop = String(tags.shop || "").toLowerCase();
  const amenity = String(tags.amenity || "").toLowerCase();
  const leisure = String(tags.leisure || "").toLowerCase();
  const tourism = String(tags.tourism || "").toLowerCase();
  const office = String(tags.office || "").toLowerCase();
  const craft = String(tags.craft || "").toLowerCase();

  // Food & Drink
  if (shop === "rice") return "Rice Store";
  if (shop === "grocery") return "Grocery Store";
  if (shop === "supermarket") return "Supermarket";
  if (shop === "greengrocer") return "Fruits & Vegetables";
  if (shop === "butcher") return "Butcher";
  if (shop === "seafood") return "Poultry & Fish";
  if (shop === "dairy") return "Dairy Shop";
  if (shop === "herbalist") return "Herbal Shop";
  if (shop === "spices") return "Spice Shop";
  if (shop === "nuts") return "Nuts & Dried Fruits";
  if (shop === "beverages") return "Beverage Store";
  if (shop === "confectionery") return "Pastry Shop";
  if (shop === "bakery") return "Bakery";
  if (amenity === "restaurant") return "Restaurant";
  if (amenity === "fast_food") return "Fast Food";
  if (amenity === "cafe") return "Café";
  if (amenity === "ice_cream") return "Juice & Ice Cream";

  // Shopping & Fashion
  if (shop === "clothes") return "Clothing";
  if (shop === "shoes") return "Shoe Store";
  if (shop === "bags") return "Bag Store";
  if (shop === "sports") return "Sportswear";
  if (shop === "bridal") return "Bridal Shop";
  if (shop === "fabric") return "Fabric Store";
  if (shop === "tailor") return "Tailor";
  if (shop === "jewelry") return "Jewelry";
  if (shop === "watches") return "Watch Shop";
  if (shop === "optician") return "Optical Store";
  if (shop === "cosmetics") return "Cosmetics";
  if (shop === "perfumery") return "Perfume Shop";
  if (shop === "appliance") return "Home Appliances";
  if (shop === "kitchen") return "Kitchenware";
  if (shop === "furniture") return "Furniture";
  if (shop === "carpet") return "Carpet Store";
  if (shop === "curtain") return "Curtains";
  if (shop === "electronics") return "Electronics";
  if (shop === "mobile_phone") return "Mobile Shop";
  if (shop === "computer") return "Computer Store";
  if (shop === "books") return "Bookstore";
  if (shop === "stationery") return "Stationery";
  if (shop === "toys") return "Toy Store";
  if (shop === "florist") return "Flower Shop";
  if (shop === "gift") return "Gift Shop";
  if (shop === "bicycle") return "Bicycle Shop";

  // Services
  if (shop === "hairdresser") return "Barbershop";
  if (shop === "beauty") return "Beauty Salon";
  if (shop === "tattoo") return "Tattoo Studio";
  if (shop === "massage") return "Massage";
  if (shop === "dry_cleaning") return "Dry Cleaner";
  if (shop === "laundry") return "Laundry";
  if (shop === "car_repair") return "Auto Repair";
  if (shop === "car_parts") return "Auto Parts";
  if (shop === "tyres") return "Tire Shop";
  if (shop === "locksmith") return "Locksmith";
  if (shop === "shoe_repair") return "Shoe Repair";
  if (shop === "photo") return "Photography";
  if (shop === "copyshop") return "Printing";
  if (shop === "cleaning") return "Home Cleaning";

  // Health & Medical
  if (amenity === "pharmacy") return "Pharmacy";
  if (amenity === "doctors") return "Doctor";
  if (amenity === "dentist") return "Dentist";
  if (amenity === "physiotherapist") return "Physiotherapy";
  if (amenity === "laboratory") return "Laboratory";
  if (amenity === "radiology") return "Radiology";
  if (amenity === "clinic") return "Clinic";
  if (amenity === "hospital") return "Hospital";
  if (amenity === "veterinary") return "Veterinary";

  // Education
  if (amenity === "kindergarten") return "Kindergarten";
  if (amenity === "school") return "School";
  if (amenity === "language_school") return "Language School";
  if (amenity === "driving_school") return "Driving School";
  if (amenity === "music_school") return "Music School";
  if (amenity === "art_school") return "Art School";
  if (amenity === "computer_school") return "Computer School";

  // Sports & Recreation
  if (leisure === "fitness_centre") return "Gym";
  if (leisure === "swimming_pool") return "Swimming Pool";
  if (leisure === "sports_centre") return "Sports Club";
  if (leisure === "pitch") return "Football Field";
  if (leisure === "amusement_arcade") return "Amusement Park";
  if (leisure === "playground") return "Playground";
  if (leisure === "spa") return "Bathhouse / Spa";
  if (amenity === "cinema") return "Cinema";
  if (amenity === "theatre") return "Theater";
  if (tourism === "museum") return "Museum";
  if (tourism === "gallery") return "Art Gallery";

  // Automotive
  if (shop === "car") return "Car Dealership";
  if (amenity === "car_wash") return "Car Wash";
  if (amenity === "parking") return "Parking";
  if (amenity === "taxi") return "Taxi Service";
  if (amenity === "car_rental") return "Car Rental";
  if (shop === "motorcycle") return "Motorcycle Shop";

  // Accommodation
  if (tourism === "hotel") return "Hotel";
  if (tourism === "apartment") return "Hotel Apartment";
  if (tourism === "guest_house") return "Guest House";
  if (tourism === "hostel") return "Inn";
  if (tourism === "chalet") return "Eco-lodge";
  if (shop === "travel_agency") return "Travel Agency";

  // Office
  if (office === "company") return "Company Office";
  if (office === "engineer") return "Technical Office";
  if (office === "architect") return "Architecture Office";
  if (office === "accountant") return "Accounting Office";
  if (office === "lawyer") return "Law Office";
  if (office === "insurance") return "Insurance Office";
  if (office === "estate_agent") return "Real Estate";
  if (office === "employment_agency") return "Employment Agency";
  if (office === "publisher") return "Publisher";
  if (office === "translator") return "Typing & Translation";
  if (office === "financial") return "Exchange";
  if (office === "educational_institution") return "Private Tutor";
  if (amenity === "bank") return "Banking";
  if (amenity === "post_office") return "Postal";

  // Manufacturing
  if (craft === "carpenter") return "Wood Workshop";
  if (craft === "metal_construction") return "Metal Workshop";
  if (craft === "shoemaker") return "Shoe Workshop";
  if (craft === "jeweller") return "Gold Workshop";
  if (craft === "pottery") return "Pottery Workshop";
  if (craft === "glaziery") return "Glass Workshop";
  if (craft === "electrician") return "Electrical Workshop";
  if (craft === "plumber") return "Plumbing Workshop";
  if (craft === "printer") return "Printing Workshop";
  if (craft === "carpet_weaver") return "Carpet Weaving";
  if (craft === "electronics_repair") return "Appliance Repair";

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
  const lat = Number.isFinite(element.lat) ? element.lat
    : Number.isFinite(element.center?.lat) ? element.center.lat : null;
  const lng = Number.isFinite(element.lon) ? element.lon
    : Number.isFinite(element.center?.lon) ? element.center.lon : null;
  return {
    id: `import-${slug(name)}-${slug(osmId).slice(0, 24)}`,
    phone,
    rating: deterministicRating(osmId),
    city: { fa: city, en: city },
    province: null,
    lat,
    lng,
    fa: { name, category, address, description: "", tags: [] },
    en: { name, category, address, description: "", tags: [] }
  };
}

// --- Overpass mirrors (چرخشی مثل کاویرا) ---
const OSM_MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.ch/api/interpreter"
];

// Bounding boxes for major Iranian cities (south, west, north, east)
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
  if (mapped) {
    selector = `nwr["${mapped.key}"="${mapped.value}"]`;
  } else {
    selector = `nwr["name"~"${escapedQuery}",i]`;
  }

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
        headers: {
          "Accept": "application/json",
          "User-Agent": "local-business-directory-worker"
        }
      });
      if (!response.ok) {
        errors.push(`${mirror}: HTTP ${response.status}`);
        continue;
      }
      const result = await response.json();
      const elements = Array.isArray(result.elements) ? result.elements : [];
      const fallbackCategory = mapped
        ? mapOsmCategoryToApp({ [mapped.key]: mapped.value }, "Local business")
        : "Local business";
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
  if (input.source === "osm") {
    return await fetchOsmPlaces(input);
  }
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
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: env.FOURSQUARE_KEY }
    });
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
        {
          role: "system",
          content: "Write concise, factual, non-promotional local-business descriptions in Persian and English. Do not invent facts. Return only JSON with string properties fa.description and en.description."
        },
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
      if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status, cors);
      return jsonResponse({ error: "The request could not be completed." }, 500, cors);
    }
  }
};
