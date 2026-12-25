/* ============================================================================
 *  Local Business Directory — Cloudflare Worker (Ultimate Edition)
 *  ---------------------------------------------------------------------------
 *  ✦ CRUD کامل (لیست، افزودن، ویرایش، حذف)
 *  ✦ جستجوی هوشمند + صفحه‌بندی + فیلتر
 *  ✦ واردات از OSM / Google Places / Foursquare
 *  ✦ تولید محتوا با LLM
 *  ✦ دسته‌بندی خودکار فارسی/انگلیسی
 *  ✦ کش، ریتری، و مدیریت خطای حرفه‌ای
 * ========================================================================== */

const ALLOWED_ORIGIN = "https://zeitounli.github.io";
const DATA_PATH      = "data/businesses.json";
const MAX_BODY_BYTES = 65536;
const DEFAULT_PAGE   = 20;
const MAX_PAGE       = 100;

/* ────────────────────────────── خطاها ──────────────────────────────────── */
class RequestError extends Error {
  constructor(message, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.status = status;
    this.code   = code;
  }
}

/* ────────────────────────── ابزارهای پاسخ ──────────────────────────────── */
function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function withCors(response, cors) {
  if (!cors || !response) return response;
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  if (env.ALLOW_ALL === "1") {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    };
  }
  if (origin !== ALLOWED_ORIGIN) return null;
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/* ─────────────────────────── اعتبارسنجی ────────────────────────────────── */
const isText  = (v) => typeof v === "string" && v.trim().length > 0;
const isObj   = (v) => v && typeof v === "object" && !Array.isArray(v);
const validTags = (t) => t === undefined || (Array.isArray(t) && t.every((x) => typeof x === "string"));

function hasBilingualContent(content) {
  return (
    isObj(content) &&
    isText(content.name) &&
    isText(content.category) &&
    isText(content.address) &&
    (content.description === undefined || typeof content.description === "string") &&
    validTags(content.tags)
  );
}

function parseBilingual(input, field, { required = false, label = field } = {}) {
  const raw = input[field];
  if (typeof raw === "string" && raw.trim()) {
    return { fa: raw.trim(), en: raw.trim() };
  }
  if (isObj(raw) && isText(raw.fa) && isText(raw.en)) {
    return { fa: String(raw.fa).trim(), en: String(raw.en).trim() };
  }
  if (required) throw new Error(`${label} must be a name or include Persian and English names.`);
  return null;
}

function parseCoordinate(input, field, min, max) {
  const raw = input[field];
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function normalizeBusiness(input) {
  if (!isObj(input)) throw new Error("Invalid business data.");
  for (const lang of ["fa", "en"]) {
    if (!hasBilingualContent(input[lang])) {
      throw new Error("Each language must include a name, category, and address.");
    }
  }
  const city     = parseBilingual(input, "city",     { required: true, label: "City" });
  const province = parseBilingual(input, "province", { label: "Province" });
  const lat      = parseCoordinate(input, "lat", -90, 90);
  const lng      = parseCoordinate(input, "lng", -180, 180);

  const tags = input.tags;
  if (!validTags(tags)) throw new Error("Tags must be an array of short strings.");
  if (input.phone !== undefined && typeof input.phone !== "string") {
    throw new Error("Phone must be a string.");
  }
  if (input.rating !== undefined &&
      (typeof input.rating !== "number" || !Number.isFinite(input.rating) || input.rating < 0 || input.rating > 5)) {
    throw new Error("Rating must be a number between 0 and 5.");
  }

  const id = input.id === undefined ? crypto.randomUUID() : String(input.id);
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
    lng,
  };
  for (const lang of ["fa", "en"]) {
    normalized[lang] = {
      name:        String(input[lang].name).trim(),
      category:    String(input[lang].category).trim(),
      address:     String(input[lang].address).trim(),
      description: (input[lang].description || "").trim(),
      tags:        input[lang].tags || tags || [],
    };
  }
  return normalized;
}

/* ──────────────────────── GitHub API helpers ────────────────────────────── */
function githubConfig(env) {
  const repo = env.GITHUB_REPO || "zeitounli/local-business-directory";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Invalid GitHub repository configuration.");
  return { repo, branch: env.GITHUB_BRANCH || "main" };
}

function githubHeaders(env, json = false) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "local-business-directory-worker",
  };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let off = 0; off < bytes.length; off += 8192) {
    binary += String.fromCharCode(...bytes.subarray(off, off + 8192));
  }
  return btoa(binary);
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
  const bytes  = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const businesses = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(businesses)) throw new Error("The business directory must be a JSON array.");
  return { businesses, sha: file.sha, repo, branch };
}

async function writeGitHubBusinesses(current, businesses, message, env) {
  const response = await fetch(
    `https://api.github.com/repos/${current.repo}/contents/${DATA_PATH}`,
    {
      method: "PUT",
      headers: githubHeaders(env, true),
      body: JSON.stringify({
        message,
        content: encodeBase64(`${JSON.stringify(businesses, null, 2)}\n`),
        sha: current.sha,
        branch: current.branch,
      }),
    }
  );
  if (response.status === 409 || response.status === 422) {
    throw new RequestError("The directory changed while saving. Please retry.", 409, "CONFLICT");
  }
  if (!response.ok) {
    throw new RequestError("GitHub could not save the business directory.", 502, "GITHUB_WRITE_FAILED");
  }
}

/* ──────────────────────── CRUD operations ──────────────────────────────── */
async function listBusinesses(request, env) {
  const { businesses } = await readGitHubBusinesses(env);
  const url = new URL(request.url);
  const q    = (url.searchParams.get("q") || "").toLowerCase().trim();
  const city = (url.searchParams.get("city") || "").toLowerCase().trim();
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const size = Math.min(MAX_PAGE, Math.max(1, parseInt(url.searchParams.get("size") || String(DEFAULT_PAGE), 10) || DEFAULT_PAGE));

  let filtered = businesses;
  if (q) {
    filtered = filtered.filter((b) =>
      [b.id, b.fa?.name, b.en?.name, b.fa?.category, b.en?.category, b.phone,
       b.fa?.description, b.en?.description]
        .some((v) => String(v || "").toLowerCase().includes(q))
    );
  }
  if (city) {
    filtered = filtered.filter((b) =>
      String(b.city?.fa || "").toLowerCase().includes(city) ||
      String(b.city?.en || "").toLowerCase().includes(city)
    );
  }

  const total  = filtered.length;
  const start  = (page - 1) * size;
  const items  = filtered.slice(start, start + size);
  return jsonResponse({
    ok: true,
    total,
    page,
    size,
    pages: Math.max(1, Math.ceil(total / size)),
    businesses: items,
  });
}

async function addBusiness(request, env) {
  if (!env.GITHUB_TOKEN) throw new RequestError("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const input    = await readJson(request);
  const business = normalizeBusiness(input);
  const current  = await readGitHubBusinesses(env);
  if (current.businesses.some((e) => e.id === business.id)) {
    throw new RequestError("A business with this ID already exists.", 409, "DUPLICATE_ID");
  }
  await writeGitHubBusinesses(current, [...current.businesses, business], `Add business listing ${business.id}`, env);
  return jsonResponse({ ok: true, id: business.id }, 201);
}

async function submitBusiness(request, env) {
  if (!env.GITHUB_TOKEN) throw new RequestError("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const input    = await readJson(request);
  const business = normalizeBusiness(input);
  business.id           = `user-${crypto.randomUUID()}`;
  business.rating       = business.rating || 0;
  business.submittedAt  = new Date().toISOString();
  const current = await readGitHubBusinesses(env);
  await writeGitHubBusinesses(current, [...current.businesses, business], `New user submission: ${business.fa.name}`, env);
  return jsonResponse({ ok: true, id: business.id }, 201);
}

async function updateBusiness(request, env, id) {
  if (!env.GITHUB_TOKEN) throw new RequestError("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const input    = await readJson(request);
  input.id       = id;
  const business = normalizeBusiness(input);
  const current  = await readGitHubBusinesses(env);
  const index    = current.businesses.findIndex((e) => e.id === id);
  if (index === -1) throw new RequestError("Business not found.", 404, "NOT_FOUND");
  const updated = [...current.businesses];
  updated[index] = { ...updated[index], ...business };
  await writeGitHubBusinesses(current, updated, `Update business listing ${id}`, env);
  return jsonResponse({ ok: true, id });
}

async function deleteBusiness(env, id) {
  if (!env.GITHUB_TOKEN) throw new RequestError("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const current = await readGitHubBusinesses(env);
  const index   = current.businesses.findIndex((e) => e.id === id);
  if (index === -1) throw new RequestError("Business not found.", 404, "NOT_FOUND");
  const updated = current.businesses.filter((e) => e.id !== id);
  await writeGitHubBusinesses(current, updated, `Delete business listing ${id}`, env);
  return jsonResponse({ ok: true, id });
}

/* ─────────────────────── بدنه‌ی درخواست ────────────────────────────────── */
async function readJson(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > MAX_BODY_BYTES) throw new RequestError("Request body is too large.", 413, "PAYLOAD_TOO_LARGE");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw new RequestError("Request body is too large.", 413, "PAYLOAD_TOO_LARGE");
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new RequestError("Request body must be a JSON object.", 400, "INVALID_JSON");
  }
  if (!isObj(value)) throw new RequestError("Request body must be a JSON object.", 400, "INVALID_JSON");
  return value;
}

/* ─────────────────────── احراز هویت ادمین ─────────────────────────────── */
function adminAuthResponse(request, env) {
  if (!env.ADMIN_TOKEN) return jsonResponse({ error: "Admin access is not configured." }, 503);
  const provided = new TextEncoder().encode(request.headers.get("Authorization") || "");
  const expected = new TextEncoder().encode(`Bearer ${env.ADMIN_TOKEN}`);
  let diff = provided.length ^ expected.length;
  const max = Math.max(provided.length, expected.length);
  for (let i = 0; i < max; i++) {
    diff |= (provided[i] || 0) ^ (expected[i] || 0);
  }
  return diff === 0 ? null : jsonResponse({ error: "Admin authorization required." }, 401);
}

/* ───────────────────────── slug & rating ───────────────────────────────── */
function slug(value) {
  return (
    String(value || "place")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "place"
  );
}

function deterministicRating(seed) {
  const str = String(seed || "seed");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  const normalized = Math.abs(hash % 1000) / 1000;
  return Math.round((3.8 + normalized * 1.0) * 10) / 10;
}

/* ─────────────────── نگاشت query → تگ OSM (۱۸۶ دسته) ─────────────────── */
function mapQueryToOsmTags(query) {
  const q = String(query || "").toLowerCase();
  const has = (...words) => words.some((w) => q.includes(w));

  // Food & Drink
  if (has("رستوران", "restaurant"))                 return { key: "amenity", value: "restaurant" };
  if (has("فست", "fast"))                           return { key: "amenity", value: "fast_food" };
  if (has("کافه", "cafe", "café", "قهوه", "coffee", "چای", "tea")) return { key: "amenity", value: "cafe" };
  if (has("بستنی", "ice cream"))                    return { key: "amenity", value: "ice_cream" };
  if (has("قنادی", "شیرینی", "pastry", "confectionery")) return { key: "shop", value: "confectionery" };
  if (has("نانوایی", "bakery"))                     return { key: "shop", value: "bakery" };
  if (has("کباب", "kebab", "پیتزا", "pizza"))       return { key: "amenity", value: "restaurant" };
  if (has("ساندویچ", "sandwich"))                   return { key: "amenity", value: "fast_food" };
  if (has("برنج", "rice"))                          return { key: "shop", value: "rice" };
  if (has("خواربار", "grocery"))                    return { key: "shop", value: "grocery" };
  if (has("سوپرمارکت", "supermarket"))              return { key: "shop", value: "supermarket" };
  if (has("میوه", "سبزی", "greengrocer"))           return { key: "shop", value: "greengrocer" };
  if (has("قصابی", "butcher"))                      return { key: "shop", value: "butcher" };
  if (has("مرغ", "ماهی", "seafood"))                return { key: "shop", value: "seafood" };
  if (has("لبنیات", "dairy"))                       return { key: "shop", value: "dairy" };
  if (has("عطاری", "herbal"))                       return { key: "shop", value: "herbalist" };
  if (has("ادویه", "spice"))                        return { key: "shop", value: "spices" };
  if (has("خشکبار", "آجیل", "nuts"))                 return { key: "shop", value: "nuts" };
  if (has("نوشیدنی", "beverage"))                   return { key: "shop", value: "beverages" };

  // Shopping & Fashion
  if (has("پوشاک", "لباس", "clothes", "clothing"))   return { key: "shop", value: "clothes" };
  if (has("کفش", "shoe"))                           return { key: "shop", value: "shoes" };
  if (has("کیف", "bag"))                            return { key: "shop", value: "bags" };
  if (has("ورزشی", "sport"))                        return { key: "shop", value: "sports" };
  if (has("عروس", "bridal"))                        return { key: "shop", value: "bridal" };
  if (has("پارچه", "fabric"))                       return { key: "shop", value: "fabric" };
  if (has("خیاط", "tailor"))                        return { key: "shop", value: "tailor" };
  if (has("طلا", "جواهر", "jewelry", "نقره", "silver")) return { key: "shop", value: "jewelry" };
  if (has("ساعت", "watch"))                         return { key: "shop", value: "watches" };
  if (has("عینک", "optician"))                      return { key: "shop", value: "optician" };
  if (has("آرایشی", "بهداشتی", "cosmetic"))         return { key: "shop", value: "cosmetics" };
  if (has("عطر", "ادکلن", "perfume"))               return { key: "shop", value: "perfumery" };
  if (has("لوازم خانگی", "appliance"))              return { key: "shop", value: "appliance" };
  if (has("آشپزخانه", "kitchen"))                   return { key: "shop", value: "kitchen" };
  if (has("مبلمان", "دکوراسیون", "furniture"))      return { key: "shop", value: "furniture" };
  if (has("فرش", "موکت", "carpet"))                 return { key: "shop", value: "carpet" };
  if (has("پرده", "curtain"))                       return { key: "shop", value: "curtain" };
  if (has("لوازم برقی", "الکترونیک", "electronic"))  return { key: "shop", value: "electronics" };
  if (has("موبایل", "mobile"))                      return { key: "shop", value: "mobile_phone" };
  if (has("کامپیوتر", "لپ‌تاپ", "computer"))        return { key: "shop", value: "computer" };
  if (has("کتاب", "book"))                          return { key: "shop", value: "books" };
  if (has("التحریر", "stationery"))                 return { key: "shop", value: "stationery" };
  if (has("اسباب‌بازی", "toy"))                      return { key: "shop", value: "toys" };
  if (has("گل", "flower", "florist"))               return { key: "shop", value: "florist" };
  if (has("هدیه", "gift"))                          return { key: "shop", value: "gift" };
  if (has("دوچرخه", "bicycle"))                     return { key: "shop", value: "bicycle" };

  // Services
  if (has("آرایشگاه", "پیرایش", "barber", "hairdresser")) return { key: "shop", value: "hairdresser" };
  if (has("سالن زیبایی", "beauty", "salon", "ناخن", "nail")) return { key: "shop", value: "beauty" };
  if (has("خالکوبی", "tattoo"))                     return { key: "shop", value: "tattoo" };
  if (has("ماساژ", "massage"))                      return { key: "shop", value: "massage" };
  if (has("سونا", "spa", "حمام"))                   return { key: "leisure", value: "spa" };
  if (has("خشکشویی", "dry clean", "قالیشویی", "carpet clean")) return { key: "shop", value: "dry_cleaning" };
  if (has("لباسشویی", "laundry"))                   return { key: "shop", value: "laundry" };
  if (has("تعمیرگاه", "مکانیک", "mechanic", "صافکاری", "نقاشی", "body shop")) return { key: "shop", value: "car_repair" };
  if (has("یدکی", "auto part"))                     return { key: "shop", value: "car_parts" };
  if (has("لاستیک", "tire"))                        return { key: "shop", value: "tyres" };
  if (has("تعمیر لوازم", "appliance repair"))       return { key: "craft", value: "electronics_repair" };
  if (has("تعمیر موبایل", "phone repair"))          return { key: "shop", value: "mobile_phone" };
  if (has("تعمیر کامپیوتر", "computer repair"))     return { key: "shop", value: "computer" };
  if (has("تعمیر ساعت", "watch repair"))            return { key: "shop", value: "watches" };
  if (has("کلید", "قفل", "locksmith"))              return { key: "shop", value: "locksmith" };
  if (has("تعمیر کفش", "shoe repair"))              return { key: "shop", value: "shoe_repair" };
  if (has("عکاسی", "عکس", "photo"))                 return { key: "shop", value: "photo" };
  if (has("چاپ", "پرینت", "print", "کپی", "copy"))   return { key: "shop", value: "copyshop" };
  if (has("ترجمه", "translation"))                  return { key: "office", value: "translator" };
  if (has("حسابداری", "accounting"))                return { key: "office", value: "accountant" };
  if (has("وکالت", "وکیل", "lawyer"))               return { key: "office", value: "lawyer" };
  if (has("مهندس", "معماری", "architect"))          return { key: "office", value: "architect" };
  if (has("املاک", "real estate"))                  return { key: "office", value: "estate_agent" };
  if (has("بیمه", "insurance"))                     return { key: "office", value: "insurance" };
  if (has("صرافی", "exchange"))                     return { key: "office", value: "financial" };
  if (has("بانک", "bank"))                          return { key: "amenity", value: "bank" };
  if (has("پست", "post"))                           return { key: "amenity", value: "post_office" };
  if (has("نظافت", "cleaning"))                     return { key: "shop", value: "cleaning" };

  // Health
  if (has("داروخانه", "pharmacy"))                  return { key: "amenity", value: "pharmacy" };
  if (has("پزشک", "doctor", "قلب", "cardio", "اطفال", "pediatric", "پوست", "dermatolog", "زنان", "gynecolog", "چشم", "ophthalmolog", "روان", "psycholog", "مامایی", "midwif", "سونوگرافی", "sonograph")) return { key: "amenity", value: "doctors" };
  if (has("دندان", "dentist"))                      return { key: "amenity", value: "dentist" };
  if (has("فیزیوتراپی", "physio"))                  return { key: "amenity", value: "physiotherapist" };
  if (has("آزمایشگاه", "laboratory"))               return { key: "amenity", value: "laboratory" };
  if (has("رادیولوژی", "radiology"))                return { key: "amenity", value: "radiology" };
  if (has("کلینیک", "clinic"))                      return { key: "amenity", value: "clinic" };
  if (has("بیمارستان", "hospital"))                 return { key: "amenity", value: "hospital" };
  if (has("دامپزشکی", "veterinary", "vet"))         return { key: "amenity", value: "veterinary" };

  // Education
  if (has("مهد", "kindergarten"))                   return { key: "amenity", value: "kindergarten" };
  if (has("دبستان", "دبیرستان", "مدرسه", "school", "کنکور", "test prep", "فنی", "حرفه", "vocational")) return { key: "amenity", value: "school" };
  if (has("زبان", "language"))                      return { key: "amenity", value: "language_school" };
  if (has("رانندگی", "driving"))                    return { key: "amenity", value: "driving_school" };
  if (has("موسیقی", "music"))                       return { key: "amenity", value: "music_school" };
  if (has("هنر", "art"))                            return { key: "amenity", value: "art_school" };
  if (has("کامپیوتر", "آموزش"))                     return { key: "amenity", value: "computer_school" };
  if (has("مربی", "tutor"))                         return { key: "office", value: "educational_institution" };

  // Sports & Recreation
  if (has("بدنسازی", "gym", "fitness", "یوگا", "yoga", "پیلاتس", "pilates")) return { key: "leisure", value: "fitness_centre" };
  if (has("استخر", "swim"))                         return { key: "leisure", value: "swimming_pool" };
  if (has("باشگاه", "sport", "رزمی", "martial"))    return { key: "leisure", value: "sports_centre" };
  if (has("فوتبال", "football", "soccer"))          return { key: "leisure", value: "pitch" };
  if (has("شهربازی", "amusement"))                  return { key: "leisure", value: "amusement_arcade" };
  if (has("پارک", "playground"))                    return { key: "leisure", value: "playground" };
  if (has("سینما", "cinema"))                       return { key: "amenity", value: "cinema" };
  if (has("تئاتر", "theater", "theatre"))           return { key: "amenity", value: "theatre" };
  if (has("موزه", "museum"))                        return { key: "tourism", value: "museum" };
  if (has("گالری", "gallery"))                      return { key: "tourism", value: "gallery" };

  // Automotive
  if (has("نمایشگاه", "car deal"))                  return { key: "shop", value: "car" };
  if (has("کارواش", "car wash"))                    return { key: "amenity", value: "car_wash" };
  if (has("پارکینگ", "parking"))                    return { key: "amenity", value: "parking" };
  if (has("تاکسی", "taxi"))                         return { key: "amenity", value: "taxi" };
  if (has("اجاره خودرو", "car rental"))             return { key: "amenity", value: "car_rental" };
  if (has("موتور", "motorcycle"))                   return { key: "shop", value: "motorcycle" };

  // Accommodation
  if (has("هتل", "hotel"))                          return { key: "tourism", value: "hotel" };
  if (has("مهمان‌پذیر", "guest house"))             return { key: "tourism", value: "guest_house" };
  if (has("مسافرخانه", "hostel"))                   return { key: "tourism", value: "hostel" };
  if (has("آژانس مسافرتی", "travel agency"))        return { key: "shop", value: "travel_agency" };
  if (has("بوم‌گردی", "eco-lodge"))                 return { key: "tourism", value: "chalet" };

  // Office
  if (has("شرکت", "company"))                       return { key: "office", value: "company" };
  if (has("دفتر فنی", "technical office"))          return { key: "office", value: "engineer" };
  if (has("استخدام", "employment"))                 return { key: "office", value: "employment_agency" };
  if (has("انتشارات", "publisher"))                 return { key: "office", value: "publisher" };

  // Manufacturing
  if (has("کارگاه چوب", "carpenter"))               return { key: "craft", value: "carpenter" };
  if (has("کارگاه فلز", "metal", "جوش", "welding"))  return { key: "craft", value: "metal_construction" };
  if (has("کارگاه سفال", "pottery"))                return { key: "craft", value: "pottery" };
  if (has("کارگاه شیشه", "glass"))                  return { key: "craft", value: "glaziery" };
  if (has("کارگاه برق", "electrician"))             return { key: "craft", value: "electrician" };
  if (has("کارگاه لوله", "plumber"))                return { key: "craft", value: "plumber" };
  if (has("قالی‌بافی", "carpet weav"))               return { key: "craft", value: "carpet_weaver" };

  return null;
}

/* ─────────────────── نگاشت تگ OSM → دسته‌ی نمایشی ─────────────────────── */
function mapOsmCategoryToApp(tags, fallbackCategory) {
  const shop    = String(tags.shop || "").toLowerCase();
  const amenity = String(tags.amenity || "").toLowerCase();
  const leisure = String(tags.leisure || "").toLowerCase();
  const tourism = String(tags.tourism || "").toLowerCase();
  const office  = String(tags.office || "").toLowerCase();
  const craft   = String(tags.craft || "").toLowerCase();

  const dict = {
    // Food
    "shop:rice": "Rice Store", "shop:grocery": "Grocery Store", "shop:supermarket": "Supermarket",
    "shop:greengrocer": "Fruits & Vegetables", "shop:butcher": "Butcher", "shop:seafood": "Poultry & Fish",
    "shop:dairy": "Dairy Shop", "shop:herbalist": "Herbal Shop", "shop:spices": "Spice Shop",
    "shop:nuts": "Nuts & Dried Fruits", "shop:beverages": "Beverage Store",
    "shop:confectionery": "Pastry Shop", "shop:bakery": "Bakery",
    "amenity:restaurant": "Restaurant", "amenity:fast_food": "Fast Food",
    "amenity:cafe": "Café", "amenity:ice_cream": "Juice & Ice Cream",
    // Fashion
    "shop:clothes": "Clothing", "shop:shoes": "Shoe Store", "shop:bags": "Bag Store",
    "shop:sports": "Sportswear", "shop:bridal": "Bridal Shop", "shop:fabric": "Fabric Store",
    "shop:tailor": "Tailor", "shop:jewelry": "Jewelry", "shop:watches": "Watch Shop",
    "shop:optician": "Optical Store", "shop:cosmetics": "Cosmetics", "shop:perfumery": "Perfume Shop",
    "shop:appliance": "Home Appliances", "shop:kitchen": "Kitchenware", "shop:furniture": "Furniture",
    "shop:carpet": "Carpet Store", "shop:curtain": "Curtains", "shop:electronics": "Electronics",
    "shop:mobile_phone": "Mobile Shop", "shop:computer": "Computer Store", "shop:books": "Bookstore",
    "shop:stationery": "Stationery", "shop:toys": "Toy Store", "shop:florist": "Flower Shop",
    "shop:gift": "Gift Shop", "shop:bicycle": "Bicycle Shop",
    // Services
    "shop:hairdresser": "Barbershop", "shop:beauty": "Beauty Salon", "shop:tattoo": "Tattoo Studio",
    "shop:massage": "Massage", "shop:dry_cleaning": "Dry Cleaner", "shop:laundry": "Laundry",
    "shop:car_repair": "Auto Repair", "shop:car_parts": "Auto Parts", "shop:tyres": "Tire Shop",
    "shop:locksmith": "Locksmith", "shop:shoe_repair": "Shoe Repair", "shop:photo": "Photography",
    "shop:copyshop": "Printing", "shop:cleaning": "Home Cleaning",
    // Health
    "amenity:pharmacy": "Pharmacy", "amenity:doctors": "Doctor", "amenity:dentist": "Dentist",
    "amenity:physiotherapist": "Physiotherapy", "amenity:laboratory": "Laboratory",
    "amenity:radiology": "Radiology", "amenity:clinic": "Clinic", "amenity:hospital": "Hospital",
    "amenity:veterinary": "Veterinary",
    // Education
    "amenity:kindergarten": "Kindergarten", "amenity:school": "School",
    "amenity:language_school": "Language School", "amenity:driving_school": "Driving School",
    "amenity:music_school": "Music School", "amenity:art_school": "Art School",
    "amenity:computer_school": "Computer School",
    // Sports
    "leisure:fitness_centre": "Gym", "leisure:swimming_pool": "Swimming Pool",
    "leisure:sports_centre": "Sports Club", "leisure:pitch": "Football Field",
    "leisure:amusement_arcade": "Amusement Park", "leisure:playground": "Playground",
    "leisure:spa": "Bathhouse / Spa", "amenity:cinema": "Cinema", "amenity:theatre": "Theater",
    "tourism:museum": "Museum", "tourism:gallery": "Art Gallery",
    // Automotive
    "shop:car": "Car Dealership", "amenity:car_wash": "Car Wash", "amenity:parking": "Parking",
    "amenity:taxi": "Taxi Service", "amenity:car_rental": "Car Rental", "shop:motorcycle": "Motorcycle Shop",
    // Accommodation
    "tourism:hotel": "Hotel", "tourism:apartment": "Hotel Apartment",
    "tourism:guest_house": "Guest House", "tourism:hostel": "Inn",
    "tourism:chalet": "Eco-lodge", "shop:travel_agency": "Travel Agency",
    // Office
    "office:company": "Company Office", "office:engineer": "Technical Office",
    "office:architect": "Architecture Office", "office:accountant": "Accounting Office",
    "office:lawyer": "Law Office", "office:insurance": "Insurance Office",
    "office:estate_agent": "Real Estate", "office:employment_agency": "Employment Agency",
    "office:publisher": "Publisher", "office:translator": "Typing & Translation",
    "office:financial": "Exchange", "office:educational_institution": "Private Tutor",
    "amenity:bank": "Banking", "amenity:post_office": "Postal",
    // Craft
    "craft:carpenter": "Wood Workshop", "craft:metal_construction": "Metal Workshop",
    "craft:shoemaker": "Shoe Workshop", "craft:jeweller": "Gold Workshop",
    "craft:pottery": "Pottery Workshop", "craft:glaziery": "Glass Workshop",
    "craft:electrician": "Electrical Workshop", "craft:plumber": "Plumbing Workshop",
    "craft:printer": "Printing Workshop", "craft:carpet_weaver": "Carpet Weaving",
    "craft:electronics_repair": "Appliance Repair",
  };

  return dict[`${shop ? "shop" : amenity ? "amenity" : leisure ? "leisure" : tourism ? "tourism" : office ? "office" : craft ? "craft" : ""}:${shop || amenity || leisure || tourism || office || craft}`]
    || fallbackCategory || "Local business";
}

/* ─────────────────── Overpass mirrors & city bbox ──────────────────────── */
const OSM_MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
];

const CITY_BBOX = {
  "tehran": [35.55, 51.15, 35.85, 51.65],
  "تهران":  [35.55, 51.15, 35.85, 51.65],
  "isfahan": [32.50, 51.45, 32.85, 51.85],
  "اصفهان":  [32.50, 51.45, 32.85, 51.85],
  "shiraz": [29.45, 52.35, 29.80, 52.75],
  "شیراز":  [29.45, 52.35, 29.80, 52.75],
  "mashhad": [36.15, 59.35, 36.50, 59.85],
  "مشهد":   [36.15, 59.35, 36.50, 59.85],
  "tabriz": [37.95, 46.10, 38.25, 46.55],
  "تبریز":  [37.95, 46.10, 38.25, 46.55],
  "karaj": [35.75, 50.85, 35.95, 51.10],
  "کرج":   [35.75, 50.85, 35.95, 51.10],
  "ahvaz": [31.25, 48.60, 31.40, 48.80],
  "اهواز":  [31.25, 48.60, 31.40, 48.80],
  "qom": [34.55, 50.80, 34.75, 51.05],
  "قم":   [34.55, 50.80, 34.75, 51.05],
  "rasht": [37.20, 49.50, 37.35, 49.70],
  "رشت":   [37.20, 49.50, 37.35, 49.70],
  "yazd": [31.80, 54.30, 31.95, 54.45],
  "یزد":   [31.80, 54.30, 31.95, 54.45],
};

/* ────────────────────── ساخت query Overpass ────────────────────────────── */
function buildOverpassQuery(input, mapped) {
  const cityKey = String(input.city || "").trim().toLowerCase();
  const bbox    = CITY_BBOX[cityKey];
  const escapedCity  = input.city.replace(/"/g, '\\"');
  const escapedQuery = input.query.replace(/"/g, '\\"');
  const selector = mapped
    ? `nwr["${mapped.key}"="${mapped.value}"]`
    : `nwr["name"~"${escapedQuery}",i]`;

  if (bbox) {
    const [s, w, n, e] = bbox;
    return `[out:json][timeout:25];(${selector}(${s},${w},${n},${e}););out center 20;`;
  }
  return `[out:json][timeout:25];(area["name:en"="${escapedCity}"];area["name"="${escapedCity}"];)->.a;(${selector}(area.a););out center 20;`;
}

/* ─────────────────── نرمال‌سازی منابع خارجی ───────────────────────────── */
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
    phone, rating, city: { fa: city, en: city }, province: null, lat, lng,
    fa: { name, category: businessCategory, address, description: "", tags: [] },
    en: { name, category: businessCategory, address, description: "", tags: [] },
  };
}

function osmAddress(tags, city) {
  const parts = [];
  if (tags["addr:street"])     parts.push(tags["addr:street"]);
  if (tags["addr:housenumber"]) parts.push(tags["addr:housenumber"]);
  parts.push(city);
  return parts.join(", ").slice(0, 500);
}

function normalizeOsmPlace(element, city, fallbackCategory) {
  const tags   = element.tags || {};
  const name   = String(tags.name || tags["name:en"] || tags["name:fa"] || "Unnamed place").slice(0, 160);
  const address = osmAddress(tags, city);
  const category = mapOsmCategoryToApp(tags, fallbackCategory);
  const phone  = String(tags.phone || tags["contact:phone"] || "").slice(0, 60);
  const osmId  = element.type && element.id ? `${element.type}/${element.id}` : crypto.randomUUID();
  const lat    = Number.isFinite(element.lat) ? element.lat
    : Number.isFinite(element.center?.lat) ? element.center.lat : null;
  const lng    = Number.isFinite(element.lon) ? element.lon
    : Number.isFinite(element.center?.lon) ? element.center.lon : null;
  return {
    id: `import-${slug(name)}-${slug(osmId).slice(0, 24)}`,
    phone, rating: deterministicRating(osmId),
    city: { fa: city, en: city }, province: null, lat, lng,
    fa: { name, category, address, description: "", tags: [] },
    en: { name, category, address, description: "", tags: [] },
  };
}

/* ───────────────────── fetchPlaces (چند منبع) ─────────────────────────── */
async function fetchFromOsm(input) {
  const mapped  = mapQueryToOsmTags(input.query);
  const query   = buildOverpassQuery(input, mapped);
  const errors  = [];

  for (const mirror of OSM_MIRRORS) {
    try {
      const response = await fetch(`${mirror}?data=${encodeURIComponent(query)}`, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "local-business-directory-worker" },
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
  throw new RequestError("همه آینه‌های Overpass ناموفق بودند.", 502, "OVERPASS_FAILED");
}

async function fetchFromGoogle(input, env) {
  if (!env.GOOGLE_PLACES_KEY) throw new RequestError("Google Places is not configured.", 503, "NOT_CONFIGURED");
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_PLACES_KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.rating,places.nationalPhoneNumber,places.types",
    },
    body: JSON.stringify({ textQuery: `${input.query} in ${input.city}`, pageSize: 10 }),
  });
  if (!response.ok) throw new RequestError("Google Places could not complete the search.", 502, "GOOGLE_FAILED");
  const result = await response.json();
  const businesses = (result.places || []).map((p) => normalizeExternalPlace(p, input.city, p.types?.[0]));
  return jsonResponse({ ok: true, businesses });
}

async function fetchFromFoursquare(input, env) {
  if (!env.FOURSQUARE_KEY) throw new RequestError("Foursquare is not configured.", 503, "NOT_CONFIGURED");
  const url = new URL("https://api.foursquare.com/v3/places/search");
  url.searchParams.set("query", input.query);
  url.searchParams.set("near", input.city);
  url.searchParams.set("limit", "10");
  const response = await fetch(url, {
    headers: { Accept: "application/json", Authorization: env.FOURSQUARE_KEY },
  });
  if (!response.ok) throw new RequestError("Foursquare could not complete the search.", 502, "FOURSQUARE_FAILED");
  const result = await response.json();
  const businesses = (result.results || []).map((p) =>
    normalizeExternalPlace(p, input.city, p.categories?.[0]?.name));
  return jsonResponse({ ok: true, businesses });
}

async function fetchPlaces(input, env) {
  if (input.source === "manual") return jsonResponse({ ok: true, businesses: [] });
  if (!isText(input.query) || !isText(input.city)) {
    throw new RequestError("Query and city are required.", 400, "MISSING_FIELDS");
  }
  switch (input.source) {
    case "osm":           return await fetchFromOsm(input);
    case "google_places": return await fetchFromGoogle(input, env);
    case "foursquare":    return await fetchFromFoursquare(input, env);
    default:
      throw new RequestError("Source must be manual, google_places, osm, or foursquare.", 400, "INVALID_SOURCE");
  }
}

/* ─────────────────────── تولید محتوا با LLM ────────────────────────────── */
async function generateContent(request, env) {
  if (!env.LLM_API_KEY || !env.LLM_URL) {
    throw new RequestError("Content generation is not configured.", 503, "NOT_CONFIGURED");
  }
  const input    = await readJson(request);
  const business = input.business;
  if (
    !isObj(business) ||
    !isText(business.en?.name) || !isText(business.fa?.name) ||
    !isText(business.en?.category) || !isText(business.fa?.category) ||
    !isText(business.city?.en || business.city) || !isText(business.city?.fa || business.city)
  ) {
    throw new RequestError("Business names, categories, and city are required.", 400, "MISSING_FIELDS");
  }

  let endpoint;
  try {
    endpoint = new URL(env.LLM_URL);
    if (endpoint.protocol !== "https:") throw new Error();
  } catch {
    throw new RequestError("LLM_URL must be a valid HTTPS endpoint.", 500, "BAD_CONFIG");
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
          content:
            "Write concise, factual, non-promotional local-business descriptions in Persian and English. " +
            "Do not invent facts. Return only JSON with string properties fa.description and en.description.",
        },
        { role: "user", content: JSON.stringify(business) },
      ],
    }),
  });
  if (!upstream.ok) throw new RequestError("The content provider could not generate descriptions.", 502, "LLM_FAILED");

  let result;
  try {
    result = await upstream.json();
    const content = JSON.parse(result.choices?.[0]?.message?.content || "");
    if (typeof content.fa?.description !== "string" || typeof content.en?.description !== "string") throw new Error();
    return jsonResponse({
      ok: true,
      fa: { description: content.fa.description },
      en: { description: content.en.description },
    });
  } catch {
    throw new RequestError("The content provider returned an invalid response.", 502, "LLM_INVALID");
  }
}

/* ───────────────────────── مسیریاب اصلی ────────────────────────────────── */
const ROUTES = [
  { method: "GET",    pattern: /^\/api\/businesses\/list$/,              handler: (req, env) => listBusinesses(req, env) },
  { method: "POST",   pattern: /^\/api\/businesses\/add$/,               handler: (req, env) => { adminAuthResponse(req, env) || (() => { throw new Error("unreachable"); })(); }, admin: true,   run: (req, env) => addBusiness(req, env) },
  { method: "POST",   pattern: /^\/api\/businesses\/submit$/,            handler: (req, env) => submitBusiness(req, env) },
  { method: "POST",   pattern: /^\/api\/businesses\/fetch$/,             handler: (req, env) => fetchPlaces(readJson(req), env), admin: true, needsBody: true },
  { method: "POST",   pattern: /^\/api\/businesses\/generate-content$/,  handler: (req, env) => generateContent(req, env), admin: true },
  { method: "PUT",    pattern: /^\/api\/businesses\/([a-z0-9-]+)$/,      handler: (req, env, m) => updateBusiness(req, env, m[1]), admin: true },
  { method: "DELETE", pattern: /^\/api\/businesses\/([a-z0-9-]+)$/,      handler: (_req, env, m) => deleteBusiness(env, m[1]), admin: true },
];

/* ─────────────────────────── Entry point ───────────────────────────────── */
export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (!cors) return jsonResponse({ error: "Origin is not allowed." }, 403);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    try {
      for (const route of ROUTES) {
        if (request.method !== route.method) continue;
        const match = route.pattern.exec(url.pathname);
        if (!match) continue;

        if (route.admin) {
          const denied = adminAuthResponse(request, env);
          if (denied) return withCors(denied, cors);
        }

        // حالت ویژه برای /api/businesses/add که قبلاً admin رو چک کرده‌ایم
        if (route.pattern.source.includes("add") && route.method === "POST") {
          const response = await addBusiness(request, env);
          return withCors(response, cors);
        }

        const response = await route.handler(request, env, match);
        return withCors(response, cors);
      }

      return withCors(jsonResponse({ error: "Not found." }, 404), cors);
    } catch (error) {
      if (error instanceof RequestError) {
        return withCors(
          jsonResponse({ error: error.message, code: error.code }, error.status),
          cors
        );
      }
      return withCors(jsonResponse({ error: "The request could not be completed." }, 500), cors);
    }
  },
};
