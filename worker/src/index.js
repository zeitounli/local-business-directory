/* ============================================================================
 *  Local Business Directory — Cloudflare Worker (Ultimate Functional Edition)
 *  ▸ CRUD + Geo Bank (Iran, fa/en) + OSM/Google/Foursquare + LLM
 *  ▸ Functional architecture: pure functions, pipe, curry, data-driven
 * ========================================================================== */

/* ──────────────────────── 1. CONSTANTS ─────────────────────────────────── */
const CONFIG = Object.freeze({
  allowedOrigin: "https://zeitounli.github.io",
  dataPath: "data/businesses.json",
  maxBodyBytes: 65536,
  defaultPage: 20,
  maxPage: 100,
  githubRepo: "zeitounli/local-business-directory",
  githubBranch: "main",
});

/* ──────────────────────── 2. FUNCTIONAL CORE ───────────────────────────── */
const pipe = (...fns) => (x) => fns.reduce((v, f) => f(v), x);
const compose = (...fns) => (x) => fns.reduceRight((v, f) => f(v), x);
const curry = (fn) => function curried(...args) {
  return args.length >= fn.length
    ? fn.apply(this, args)
    : (...more) => curried.apply(this, [...args, ...more]);
};
const safe = async (fn) => {
  try { return { ok: true, value: await fn() }; }
  catch (error) { return { ok: false, error }; }
};

/* ──────────────────────── 3. ERRORS ────────────────────────────────────── */
class RequestError extends Error {
  constructor(message, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const fail = (message, status, code) => { throw new RequestError(message, status, code); };

/* ──────────────────────── 4. PREDICATES (pure) ─────────────────────────── */
const isText = (v) => typeof v === "string" && v.trim().length > 0;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isArray = Array.isArray;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const inRange = (min, max) => (v) => isNum(v) && v >= min && v <= max;
const validTags = (t) => t === undefined || (isArray(t) && t.every((x) => typeof x === "string"));
const validId = (id) => isText(id) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);

/* ──────────────────────── 5. DATA TRANSFORMERS ─────────────────────────── */
const trim = (s) => String(s ?? "").trim();
const lower = (s) => String(s ?? "").toLowerCase();
const truncate = (n) => (s) => String(s ?? "").slice(0, n);
const normalize = (s) => lower(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const slugify = (value) =>
  pipe(
    normalize,
    (s) => s.replace(/[^a-z0-9]+/g, "-"),
    (s) => s.replace(/^-|-$/g, ""),
    truncate(80),
    (s) => s || "place"
  )(value);

const deterministicRating = (seed) => {
  const hash = [...String(seed || "seed")].reduce(
    (acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0
  );
  return Math.round((3.8 + (Math.abs(hash % 1000) / 1000) * 1.0) * 10) / 10;
};

/* ──────────────────────── 6. BILINGUAL PARSERS ─────────────────────────── */
const makeBilingual = (v) => ({ fa: trim(v), en: trim(v) });

const parseBilingual = curry((field, opts, input) => {
  const raw = input[field];
  const { required = false, label = field } = opts || {};
  if (typeof raw === "string" && raw.trim()) return makeBilingual(raw);
  if (isObj(raw) && isText(raw.fa) && isText(raw.en)) {
    return { fa: trim(raw.fa), en: trim(raw.en) };
  }
  if (required) fail(`${label} must be a name or include Persian and English names.`, 400, "INVALID_FIELD");
  return null;
});

const parseCoordinate = curry((field, min, max, input) => {
  const raw = input[field];
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  return inRange(min, max)(num) ? num : null;
});

const parseContent = (lang, input) => {
  const c = input[lang];
  if (!isObj(c) || !isText(c.name) || !isText(c.category) || !isText(c.address)) {
    fail("Each language must include a name, category, and address.", 400, "INVALID_CONTENT");
  }
  if (c.description !== undefined && typeof c.description !== "string") {
    fail("Description must be a string.", 400, "INVALID_CONTENT");
  }
  if (!validTags(c.tags)) fail("Tags must be an array of short strings.", 400, "INVALID_TAGS");
  return {
    name: trim(c.name),
    category: trim(c.category),
    address: trim(c.address),
    description: trim(c.description),
    tags: c.tags || input.tags || [],
  };
};

/* ──────────────────────── 7. BUSINESS NORMALIZER ────────────────────────── */
const normalizeBusiness = (input) => {
  if (!isObj(input)) fail("Invalid business data.", 400, "INVALID_DATA");

  const city = parseBilingual("city", { required: true })(input);
  const province = parseBilingual("province", {})(input);
  const lat = parseCoordinate("lat", -90, 90)(input);
  const lng = parseCoordinate("lng", -180, 180)(input);

  if (input.phone !== undefined && typeof input.phone !== "string") {
    fail("Phone must be a string.", 400, "INVALID_PHONE");
  }
  if (input.rating !== undefined && !inRange(0, 5)(input.rating)) {
    fail("Rating must be a number between 0 and 5.", 400, "INVALID_RATING");
  }

  const id = input.id === undefined ? crypto.randomUUID() : String(input.id);
  if (!validId(id)) fail("ID must contain lowercase letters, numbers, and hyphens.", 400, "INVALID_ID");

  return {
    id,
    phone: typeof input.phone === "string" ? trim(input.phone) : "",
    rating: input.rating ?? 0,
    city, province, lat, lng,
    fa: parseContent("fa", input),
    en: parseContent("en", input),
  };
};

/* ──────────────────────── 8. HTTP RESPONSE BUILDERS ────────────────────── */
const jsonHeaders = (extra = {}) => ({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  ...extra,
});
const jsonResponse = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders(headers) });

const withCors = (response, cors) => {
  if (!cors || !response) return response;
  const headers = new Headers(response.headers);
  Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
  return new Response(response.body, { status: response.status, headers });
};

/* ──────────────────────── 9. CORS ──────────────────────────────────────── */
const ALLOW_METHODS = "GET, POST, PUT, DELETE, OPTIONS";
const ALLOW_HEADERS = "Content-Type, Authorization";

const corsForAll = () => ({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": ALLOW_METHODS,
  "Access-Control-Allow-Headers": ALLOW_HEADERS,
  "Access-Control-Max-Age": "86400",
});

const corsForOrigin = (origin) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": ALLOW_METHODS,
  "Access-Control-Allow-Headers": ALLOW_HEADERS,
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

const corsHeaders = (request, env) => {
  if (env.ALLOW_ALL === "1") return corsForAll();
  const origin = request.headers.get("Origin");
  return origin === CONFIG.allowedOrigin ? corsForOrigin(origin) : null;
};

/* ──────────────────────── 10. BODY PARSER ─────────────────────────────── */
const byteLength = (str) => new TextEncoder().encode(str).byteLength;

const readJson = async (request) => {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > CONFIG.maxBodyBytes) fail("Request body is too large.", 413, "PAYLOAD_TOO_LARGE");

  const raw = await request.text();
  if (byteLength(raw) > CONFIG.maxBodyBytes) fail("Request body is too large.", 413, "PAYLOAD_TOO_LARGE");

  const parsed = await safe(() => JSON.parse(raw));
  if (!parsed.ok || !isObj(parsed.value)) fail("Request body must be a JSON object.", 400, "INVALID_JSON");
  return parsed.value;
};

/* ──────────────────────── 11. ADMIN AUTH ──────────────────────────────── */
const constantTimeEqual = (a, b) => {
  const enc = new TextEncoder();
  const x = enc.encode(a), y = enc.encode(b);
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
};

const adminAuthResponse = (request, env) => {
  if (!env.ADMIN_TOKEN) return jsonResponse({ error: "Admin access is not configured." }, 503);
  const provided = request.headers.get("Authorization") || "";
  const expected = `Bearer ${env.ADMIN_TOKEN}`;
  return constantTimeEqual(provided, expected)
    ? null
    : jsonResponse({ error: "Admin authorization required." }, 401);
};

/* ──────────────────────── 12. GITHUB REPOSITORY ──────────────────────── */
const githubConfig = (env) => {
  const repo = env.GITHUB_REPO || CONFIG.githubRepo;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) fail("Invalid GitHub repository configuration.", 500, "BAD_CONFIG");
  return { repo, branch: env.GITHUB_BRANCH || CONFIG.githubBranch };
};

const githubHeaders = (env, json = false) => ({
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "local-business-directory-worker",
  ...(env.GITHUB_TOKEN && { Authorization: `Bearer ${env.GITHUB_TOKEN}` }),
  ...(json && { "Content-Type": "application/json" }),
});

const encodeBase64 = (value) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
};

const decodeBase64 = (b64) => {
  const binary = atob(b64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

const readGitHubBusinesses = async (env) => {
  const { repo, branch } = githubConfig(env);
  const url = `https://api.github.com/repos/${repo}/contents/${CONFIG.dataPath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: githubHeaders(env) });
  if (!res.ok) fail("Unable to read the business directory from GitHub.", 502, "GITHUB_READ_FAILED");
  const file = await res.json();
  if (file.encoding !== "base64" || typeof file.content !== "string") {
    fail("GitHub returned an unsupported business file format.", 502, "GITHUB_FORMAT");
  }
  const parsed = await safe(() => JSON.parse(decodeBase64(file.content)));
  if (!parsed.ok || !isArray(parsed.value)) {
    fail("The business directory must be a JSON array.", 502, "GITHUB_FORMAT");
  }
  return { businesses: parsed.value, sha: file.sha, repo, branch };
};

const writeGitHubBusinesses = async (current, businesses, message, env) => {
  const res = await fetch(
    `https://api.github.com/repos/${current.repo}/contents/${CONFIG.dataPath}`,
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
  if ([409, 422].includes(res.status)) fail("The directory changed while saving. Please retry.", 409, "CONFLICT");
  if (!res.ok) fail("GitHub could not save the business directory.", 502, "GITHUB_WRITE_FAILED");
};

/* ──────────────────────── 13. LIST / FILTER / PAGINATE ─────────────────── */
const matchesText = (query) => (b) =>
  [b.id, b.fa?.name, b.en?.name, b.fa?.category, b.en?.category,
   b.phone, b.fa?.description, b.en?.description]
    .some((v) => lower(v).includes(query));

const matchesCity = (city) => (b) =>
  lower(b.city?.fa).includes(city) || lower(b.city?.en).includes(city);

const matchesProvince = (province) => (b) =>
  lower(b.province?.fa).includes(province) || lower(b.province?.en).includes(province);

const filterBusinesses = ({ q, city, province }) => (list) =>
  pipe(
    (arr) => (q ? arr.filter(matchesText(q)) : arr),
    (arr) => (city ? arr.filter(matchesCity(city)) : arr),
    (arr) => (province ? arr.filter(matchesProvince(province)) : arr)
  )(list);

const paginate = curry((page, size, list) => {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const start = (page - 1) * size;
  return { total, page, size, pages, businesses: list.slice(start, start + size) };
});

const parsePageParams = (url) => {
  const int = (v, def) => { const n = parseInt(v || "", 10); return Number.isFinite(n) ? n : def; };
  const page = Math.max(1, int(url.searchParams.get("page"), 1));
  const size = Math.min(CONFIG.maxPage, Math.max(1, int(url.searchParams.get("size"), CONFIG.defaultPage)));
  return {
    q: lower(url.searchParams.get("q") || "").trim(),
    city: lower(url.searchParams.get("city") || "").trim(),
    province: lower(url.searchParams.get("province") || "").trim(),
    page, size,
  };
};

/* ──────────────────────── 14. CRUD HANDLERS ───────────────────────────── */
const listBusinesses = async (request, env) => {
  const { businesses } = await readGitHubBusinesses(env);
  const params = parsePageParams(new URL(request.url));
  const result = pipe(filterBusinesses(params), paginate(params.page, params.size))(businesses);
  return jsonResponse({ ok: true, ...result });
};

const addBusiness = async (request, env) => {
  if (!env.GITHUB_TOKEN) fail("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const business = normalizeBusiness(await readJson(request));
  const current = await readGitHubBusinesses(env);
  const exists = current.businesses.some((e) => e.id === business.id);
  if (exists) fail("A business with this ID already exists.", 409, "DUPLICATE_ID");
  await writeGitHubBusinesses(current, [...current.businesses, business], `Add business listing ${business.id}`, env);
  return jsonResponse({ ok: true, id: business.id }, 201);
};

const submitBusiness = async (request, env) => {
  if (!env.GITHUB_TOKEN) fail("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const base = normalizeBusiness(await readJson(request));
  const business = {
    ...base,
    id: `user-${crypto.randomUUID()}`,
    rating: base.rating || 0,
    submittedAt: new Date().toISOString(),
  };
  const current = await readGitHubBusinesses(env);
  await writeGitHubBusinesses(current, [...current.businesses, business], `New user submission: ${business.fa.name}`, env);
  return jsonResponse({ ok: true, id: business.id }, 201);
};

const updateBusiness = async (request, env, id) => {
  if (!env.GITHUB_TOKEN) fail("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const business = normalizeBusiness({ ...(await readJson(request)), id });
  const current = await readGitHubBusinesses(env);
  const idx = current.businesses.findIndex((e) => e.id === id);
  if (idx === -1) fail("Business not found.", 404, "NOT_FOUND");
  const updated = current.businesses.map((e, i) => (i === idx ? { ...e, ...business } : e));
  await writeGitHubBusinesses(current, updated, `Update business listing ${id}`, env);
  return jsonResponse({ ok: true, id });
};

const deleteBusiness = async (env, id) => {
  if (!env.GITHUB_TOKEN) fail("Business submissions are not configured.", 503, "NOT_CONFIGURED");
  const current = await readGitHubBusinesses(env);
  if (!current.businesses.some((e) => e.id === id)) fail("Business not found.", 404, "NOT_FOUND");
  const updated = current.businesses.filter((e) => e.id !== id);
  await writeGitHubBusinesses(current, updated, `Delete business listing ${id}`, env);
  return jsonResponse({ ok: true, id });
};

/* ──────────────────────── 15. IRAN GEO BANK (fa/en) ────────────────────── */
const IRAN_GEO = Object.freeze([
  { code: "THR", fa: "تهران", en: "Tehran", cities: [
    { fa: "تهران", en: "Tehran" }, { fa: "شهریار", en: "Shahriar" },
    { fa: "اسلامشهر", en: "Eslamshahr" }, { fa: "ورامین", en: "Varamin" },
    { fa: "پاکدشت", en: "Pakdasht" }, { fa: "ری", en: "Ray" },
    { fa: "رباط‌کریم", en: "Robat Karim" }, { fa: "قرچک", en: "Qarchak" },
    { fa: "پیشوا", en: "Pishva" }, { fa: "دماوند", en: "Damavand" },
    { fa: "فیروزکوه", en: "Firuzkuh" }, { fa: "لواسان", en: "Lavasan" },
  ]},
  { code: "ESF", fa: "اصفهان", en: "Isfahan", cities: [
    { fa: "اصفهان", en: "Isfahan" }, { fa: "کاشان", en: "Kashan" },
    { fa: "خمینی‌شهر", en: "Khomeyni Shahr" }, { fa: "نجف‌آباد", en: "Najafabad" },
    { fa: "شاهین‌شهر", en: "Shahin Shahr" }, { fa: "شهرضا", en: "Shahreza" },
    { fa: "فولادشهر", en: "Fuladshahr" }, { fa: "زرین‌شهر", en: "Zarrin Shahr" },
    { fa: "گلپایگان", en: "Golpayegan" }, { fa: "اردستان", en: "Ardestan" },
    { fa: "نطنز", en: "Natanz" }, { fa: "سمیرم", en: "Semirom" },
  ]},
  { code: "FRS", fa: "فارس", en: "Fars", cities: [
    { fa: "شیراز", en: "Shiraz" }, { fa: "مرودشت", en: "Marvdasht" },
    { fa: "جهرم", en: "Jahrom" }, { fa: "فسا", en: "Fasa" },
    { fa: "کازرون", en: "Kazerun" }, { fa: "داراب", en: "Darab" },
    { fa: "لار", en: "Lar" }, { fa: "آباده", en: "Abadeh" },
    { fa: "اقلید", en: "Eqlid" }, { fa: "سپیدان", en: "Sepidan" },
    { fa: "نی‌ریز", en: "Neyriz" }, { fa: "استهبان", en: "Estahban" },
  ]},
  { code: "RKH", fa: "خراسان رضوی", en: "Razavi Khorasan", cities: [
    { fa: "مشهد", en: "Mashhad" }, { fa: "نیشابور", en: "Neyshabur" },
    { fa: "سبزوار", en: "Sabzevar" }, { fa: "تربت حیدریه", en: "Torbat-e Heydarieh" },
    { fa: "تربت جام", en: "Torbat-e Jam" }, { fa: "قوچان", en: "Quchan" },
    { fa: "کاشمر", en: "Kashmar" }, { fa: "گناباد", en: "Gonabad" },
    { fa: "چناران", en: "Chenaran" }, { fa: "درگز", en: "Dargaz" },
    { fa: "خواف", en: "Khaf" }, { fa: "سرخس", en: "Sarakhs" },
  ]},
  { code: "EAZ", fa: "آذربایجان شرقی", en: "East Azerbaijan", cities: [
    { fa: "تبریز", en: "Tabriz" }, { fa: "مراغه", en: "Maragheh" },
    { fa: "مرند", en: "Marand" }, { fa: "میانه", en: "Mianeh" },
    { fa: "اهر", en: "Ahar" }, { fa: "بناب", en: "Bonab" },
    { fa: "سراب", en: "Sarab" }, { fa: "شبستر", en: "Shabestar" },
    { fa: "آذرشهر", en: "Azarshahr" }, { fa: "جلفا", en: "Jolfa" },
    { fa: "هریس", en: "Heris" }, { fa: "بستان‌آباد", en: "Bostanabad" },
  ]},
  { code: "WAZ", fa: "آذربایجان غربی", en: "West Azerbaijan", cities: [
    { fa: "ارومیه", en: "Urmia" }, { fa: "خوی", en: "Khoy" },
    { fa: "میاندوآب", en: "Miandoab" }, { fa: "مهاباد", en: "Mahabad" },
    { fa: "بوکان", en: "Bukan" }, { fa: "سلماس", en: "Salmas" },
    { fa: "پیرانشهر", en: "Piranshahr" }, { fa: "نقده", en: "Naghadeh" },
    { fa: "تکاب", en: "Takab" }, { fa: "اشنویه", en: "Oshnavieh" },
    { fa: "شاهین‌دژ", en: "Shahin Dezh" }, { fa: "چالدران", en: "Chaldoran" },
  ]},
  { code: "ARD", fa: "اردبیل", en: "Ardabil", cities: [
    { fa: "اردبیل", en: "Ardabil" }, { fa: "پارس‌آباد", en: "Parsabad" },
    { fa: "مشگین‌شهر", en: "Meshginshahr" }, { fa: "خلخال", en: "Khalkhal" },
    { fa: "سرعین", en: "Sareyn" }, { fa: "گرمی", en: "Germi" },
    { fa: "بیله‌سوار", en: "Bileh Savar" }, { fa: "نمین", en: "Namin" },
  ]},
  { code: "KRD", fa: "کردستان", en: "Kurdistan", cities: [
    { fa: "سنندج", en: "Sanandaj" }, { fa: "سقز", en: "Saqqez" },
    { fa: "مریوان", en: "Marivan" }, { fa: "بانه", en: "Baneh" },
    { fa: "قروه", en: "Qorveh" }, { fa: "بیجار", en: "Bijar" },
    { fa: "کامیاران", en: "Kamyaran" }, { fa: "دیواندره", en: "Divandarreh" },
  ]},
  { code: "KRH", fa: "کرمانشاه", en: "Kermanshah", cities: [
    { fa: "کرمانشاه", en: "Kermanshah" }, { fa: "اسلام‌آباد غرب", en: "Eslamabad-e Gharb" },
    { fa: "هرسین", en: "Harsin" }, { fa: "سنقر", en: "Sonqor" },
    { fa: "پاوه", en: "Paveh" }, { fa: "کنگاور", en: "Kangavar" },
    { fa: "قصر شیرین", en: "Qasr-e Shirin" }, { fa: "جوانرود", en: "Javanrud" },
  ]},
  { code: "KHU", fa: "خوزستان", en: "Khuzestan", cities: [
    { fa: "اهواز", en: "Ahvaz" }, { fa: "دزفول", en: "Dezful" },
    { fa: "آبادان", en: "Abadan" }, { fa: "خرمشهر", en: "Khorramshahr" },
    { fa: "ماهشهر", en: "Mahshahr" }, { fa: "اندیمشک", en: "Andimeshk" },
    { fa: "شوش", en: "Shush" }, { fa: "شوشتر", en: "Shushtar" },
    { fa: "بهبهان", en: "Behbahan" }, { fa: "ایذه", en: "Izeh" },
    { fa: "مسجدسلیمان", en: "Masjed Soleyman" }, { fa: "امیدیه", en: "Omidiyeh" },
  ]},
  { code: "GIL", fa: "گیلان", en: "Gilan", cities: [
    { fa: "رشت", en: "Rasht" }, { fa: "بندر انزلی", en: "Bandar Anzali" },
    { fa: "لاهیجان", en: "Lahijan" }, { fa: "لنگرود", en: "Langerud" },
    { fa: "آستارا", en: "Astara" }, { fa: "تالش", en: "Talesh" },
    { fa: "رودسر", en: "Rudsar" }, { fa: "فومن", en: "Fuman" },
    { fa: "صومعه‌سرا", en: "Sowme'eh Sara" }, { fa: "ماسال", en: "Masal" },
    { fa: "آستانه اشرفیه", en: "Astaneh-ye Ashrafiyeh" },
  ]},
  { code: "MAZ", fa: "مازندران", en: "Mazandaran", cities: [
    { fa: "ساری", en: "Sari" }, { fa: "بابل", en: "Babol" },
    { fa: "آمل", en: "Amol" }, { fa: "قائم‌شهر", en: "Qaem Shahr" },
    { fa: "نوشهر", en: "Nowshahr" }, { fa: "چالوس", en: "Chalus" },
    { fa: "رامسر", en: "Ramsar" }, { fa: "تنکابن", en: "Tonekabon" },
    { fa: "بهشهر", en: "Behshahr" }, { fa: "نکا", en: "Neka" },
    { fa: "سوادکوه", en: "Savadkuh" }, { fa: "محمودآباد", en: "Mahmudabad" },
  ]},
  { code: "GOL", fa: "گلستان", en: "Golestan", cities: [
    { fa: "گرگان", en: "Gorgan" }, { fa: "گنبد کاووس", en: "Gonbad-e Kavus" },
    { fa: "علی‌آباد", en: "Aliabad" }, { fa: "آق‌قلا", en: "Aqqala" },
    { fa: "بندر ترکمن", en: "Bandar Torkaman" }, { fa: "کردکوی", en: "Kordkuy" },
    { fa: "مینودشت", en: "Minudasht" }, { fa: "رامیان", en: "Ramian" },
  ]},
  { code: "ZAN", fa: "زنجان", en: "Zanjan", cities: [
    { fa: "زنجان", en: "Zanjan" }, { fa: "ابهر", en: "Abhar" },
    { fa: "خرمدره", en: "Khorramdarreh" }, { fa: "قیدار", en: "Qidar" },
    { fa: "ماه‌نشان", en: "Mahneshan" }, { fa: "طارم", en: "Tarom" },
  ]},
  { code: "QAZ", fa: "قزوین", en: "Qazvin", cities: [
    { fa: "قزوین", en: "Qazvin" }, { fa: "الوند", en: "Alvand" },
    { fa: "تاکستان", en: "Takestan" }, { fa: "آبیک", en: "Abyek" },
    { fa: "بوئین‌زهرا", en: "Buin Zahra" }, { fa: "محمدیه", en: "Mohammadiyeh" },
  ]},
  { code: "ALB", fa: "البرز", en: "Alborz", cities: [
    { fa: "کرج", en: "Karaj" }, { fa: "فردیس", en: "Fardis" },
    { fa: "کمال‌شهر", en: "Kamalshahr" }, { fa: "نظرآباد", en: "Nazarabad" },
    { fa: "هشتگرد", en: "Hashtgerd" }, { fa: "محمدشهر", en: "Mohammadshahr" },
  ]},
  { code: "QOM", fa: "قم", en: "Qom", cities: [
    { fa: "قم", en: "Qom" }, { fa: "قنوات", en: "Qanavat" },
    { fa: "جعفریه", en: "Jafariyeh" }, { fa: "دستجرد", en: "Dastjerd" },
  ]},
  { code: "SEM", fa: "سمنان", en: "Semnan", cities: [
    { fa: "سمنان", en: "Semnan" }, { fa: "شاهرود", en: "Shahroud" },
    { fa: "دامغان", en: "Damghan" }, { fa: "گرمسار", en: "Garmsar" },
    { fa: "مهدی‌شهر", en: "Mehdishahr" }, { fa: "بسطام", en: "Bastam" },
  ]},
  { code: "YZD", fa: "یزد", en: "Yazd", cities: [
    { fa: "یزد", en: "Yazd" }, { fa: "میبد", en: "Meybod" },
    { fa: "اردکان", en: "Ardakan" }, { fa: "بافق", en: "Bafq" },
    { fa: "مهریز", en: "Mehriz" }, { fa: "ابرکوه", en: "Abarkuh" },
    { fa: "تفت", en: "Taft" },
  ]},
  { code: "KER", fa: "کرمان", en: "Kerman", cities: [
    { fa: "کرمان", en: "Kerman" }, { fa: "سیرجان", en: "Sirjan" },
    { fa: "رفسنجان", en: "Rafsanjan" }, { fa: "جیرفت", en: "Jiroft" },
    { fa: "بم", en: "Bam" }, { fa: "زرند", en: "Zarand" },
    { fa: "کهنوج", en: "Kahnuj" }, { fa: "بافت", en: "Baft" },
    { fa: "بردسیر", en: "Bardsir" },
  ]},
  { code: "HRM", fa: "هرمزگان", en: "Hormozgan", cities: [
    { fa: "بندرعباس", en: "Bandar Abbas" }, { fa: "قشم", en: "Qeshm" },
    { fa: "میناب", en: "Minab" }, { fa: "بندرلنگه", en: "Bandar Lengeh" },
    { fa: "کیش", en: "Kish" }, { fa: "حاجی‌آباد", en: "Hajiabad" },
    { fa: "رودان", en: "Rudan" }, { fa: "بستک", en: "Bastak" },
  ]},
  { code: "SBN", fa: "سیستان و بلوچستان", en: "Sistan and Baluchestan", cities: [
    { fa: "زاهدان", en: "Zahedan" }, { fa: "چابهار", en: "Chabahar" },
    { fa: "زابل", en: "Zabol" }, { fa: "ایرانشهر", en: "Iranshahr" },
    { fa: "سراوان", en: "Saravan" }, { fa: "خاش", en: "Khash" },
    { fa: "نیک‌شهر", en: "Nikshahr" }, { fa: "کنارک", en: "Konarak" },
  ]},
  { code: "BSH", fa: "بوشهر", en: "Bushehr", cities: [
    { fa: "بوشهر", en: "Bushehr" }, { fa: "برازجان", en: "Borazjan" },
    { fa: "بندر گناوه", en: "Bandar Genaveh" }, { fa: "خورموج", en: "Khormuj" },
    { fa: "کنگان", en: "Kangan" }, { fa: "جم", en: "Jam" },
    { fa: "دیر", en: "Deyr" },
  ]},
  { code: "CHB", fa: "چهارمحال و بختیاری", en: "Chaharmahal and Bakhtiari", cities: [
    { fa: "شهرکرد", en: "Shahrekord" }, { fa: "بروجن", en: "Borujen" },
    { fa: "فارسان", en: "Farsan" }, { fa: "لردگان", en: "Lordegan" },
    { fa: "اردل", en: "Ardal" }, { fa: "سامان", en: "Saman" },
  ]},
  { code: "KBD", fa: "کهگیلویه و بویراحمد", en: "Kohgiluyeh and Boyer-Ahmad", cities: [
    { fa: "یاسوج", en: "Yasuj" }, { fa: "دوگنبدان", en: "Dogonbadan" },
    { fa: "دهدشت", en: "Dehdasht" }, { fa: "لیکک", en: "Likak" },
    { fa: "سی‌سخت", en: "Sisakht" },
  ]},
  { code: "LRS", fa: "لرستان", en: "Lorestan", cities: [
    { fa: "خرم‌آباد", en: "Khorramabad" }, { fa: "بروجرد", en: "Borujerd" },
    { fa: "دورود", en: "Dorud" }, { fa: "الیگودرز", en: "Aligudarz" },
    { fa: "کوهدشت", en: "Kuhdasht" }, { fa: "پلدختر", en: "Pol-e Dokhtar" },
    { fa: "نورآباد", en: "Nurabad" },
  ]},
  { code: "ILM", fa: "ایلام", en: "Ilam", cities: [
    { fa: "ایلام", en: "Ilam" }, { fa: "دهلران", en: "Dehloran" },
    { fa: "مهران", en: "Mehran" }, { fa: "آبدانان", en: "Abdanan" },
    { fa: "دره‌شهر", en: "Darreh Shahr" }, { fa: "ایوان", en: "Eyvan" },
  ]},
  { code: "HDN", fa: "همدان", en: "Hamedan", cities: [
    { fa: "همدان", en: "Hamedan" }, { fa: "ملایر", en: "Malayer" },
    { fa: "نهاوند", en: "Nahavand" }, { fa: "تویسرکان", en: "Tuyserkan" },
    { fa: "اسدآباد", en: "Asadabad" }, { fa: "بهار", en: "Bahar" },
    { fa: "کبودرآهنگ", en: "Kabudarahang" },
  ]},
  { code: "MRK", fa: "مرکزی", en: "Markazi", cities: [
    { fa: "اراک", en: "Arak" }, { fa: "ساوه", en: "Saveh" },
    { fa: "خمین", en: "Khomein" }, { fa: "محلات", en: "Mahallat" },
    { fa: "دلیجان", en: "Delijan" }, { fa: "شازند", en: "Shazand" },
    { fa: "تفرش", en: "Tafresh" },
  ]},
  { code: "NKH", fa: "خراسان شمالی", en: "North Khorasan", cities: [
    { fa: "بجنورد", en: "Bojnord" }, { fa: "شیروان", en: "Shirvan" },
    { fa: "اسفراین", en: "Esfarayen" }, { fa: "آشخانه", en: "Ashkhaneh" },
    { fa: "گرمه", en: "Garmeh" }, { fa: "جاجرم", en: "Jajarm" },
  ]},
  { code: "SKH", fa: "خراسان جنوبی", en: "South Khorasan", cities: [
    { fa: "بیرجند", en: "Birjand" }, { fa: "قائن", en: "Qaen" },
    { fa: "فردوس", en: "Ferdows" }, { fa: "نهبندان", en: "Nehbandan" },
    { fa: "سربیشه", en: "Sarbisheh" }, { fa: "طبس", en: "Tabas" },
  ]},
]);

/* ──────────────────────── 16. GEO HELPERS (pure) ──────────────────────── */
const listProvinces = (lang = "fa") =>
  IRAN_GEO.map((p) => ({ code: p.code, label: p[lang], fa: p.fa, en: p.en }));

const findProvince = (key) => {
  if (!isText(key)) return null;
  const k = lower(key).trim();
  return IRAN_GEO.find(
    (p) => lower(p.code) === k || lower(p.fa) === k || lower(p.en) === k
  ) || null;
};

const listCities = (provinceKey, lang = "fa") => {
  const province = findProvince(provinceKey);
  return province
    ? province.cities.map((c) => ({ label: c[lang], fa: c.fa, en: c.en }))
    : [];
};

const searchCities = (query) => {
  const q = lower(query).trim();
  if (!q) return [];
  return IRAN_GEO.flatMap((p) =>
    p.cities
      .filter((c) => lower(c.fa).includes(q) || lower(c.en).includes(q))
      .map((c) => ({ province: { code: p.code, fa: p.fa, en: p.en }, city: c }))
  );
};

const translateCity = (cityName) => {
  const c = lower(cityName).trim();
  for (const p of IRAN_GEO) {
    for (const city of p.cities) {
      if (lower(city.fa) === c || lower(city.en) === c) return city;
    }
  }
  return null;
};

const translateProvince = (provinceName) => {
  const p = findProvince(provinceName);
  return p ? { fa: p.fa, en: p.en, code: p.code } : null;
};

/* ──────────────────────── 17. GEO ENDPOINTS ───────────────────────────── */
const getProvinces = (request) => {
  const lang = new URL(request.url).searchParams.get("lang") || "fa";
  return jsonResponse({ ok: true, lang, provinces: listProvinces(lang) });
};

const getCities = (request) => {
  const url = new URL(request.url);
  const province = url.searchParams.get("province") || "";
  const lang = url.searchParams.get("lang") || "fa";
  if (!isText(province)) {
    fail("province is required (code, fa, or en name).", 400, "MISSING_PROVINCE");
  }
  const found = findProvince(province);
  if (!found) fail("Province not found.", 404, "PROVINCE_NOT_FOUND");
  return jsonResponse({
    ok: true,
    lang,
    province: { code: found.code, fa: found.fa, en: found.en },
    cities: listCities(province, lang),
  });
};

const searchCitiesEndpoint = (request) => {
  const q = new URL(request.url).searchParams.get("q") || "";
  return jsonResponse({ ok: true, results: searchCities(q) });
};

/* ──────────────────────── 18. OSM TAG MAPPING ─────────────────────────── */
const OSM_KEYWORDS = [
  ["amenity", "restaurant", ["رستوران", "restaurant", "کباب", "kebab", "پیتزا", "pizza"]],
  ["amenity", "fast_food", ["فست", "fast", "ساندویچ", "sandwich"]],
  ["amenity", "cafe", ["کافه", "cafe", "café", "قهوه", "coffee", "چای", "tea"]],
  ["amenity", "ice_cream", ["بستنی", "ice cream"]],
  ["shop", "confectionery", ["قنادی", "شیرینی", "pastry", "confectionery"]],
  ["shop", "bakery", ["نانوایی", "bakery"]],
  ["shop", "rice", ["برنج", "rice"]],
  ["shop", "grocery", ["خواربار", "grocery"]],
  ["shop", "supermarket", ["سوپرمارکت", "supermarket"]],
  ["shop", "greengrocer", ["میوه", "سبزی", "greengrocer"]],
  ["shop", "butcher", ["قصابی", "butcher"]],
  ["shop", "seafood", ["مرغ", "ماهی", "seafood"]],
  ["shop", "dairy", ["لبنیات", "dairy"]],
  ["shop", "herbalist", ["عطاری", "herbal"]],
  ["shop", "spices", ["ادویه", "spice"]],
  ["shop", "nuts", ["خشکبار", "آجیل", "nuts"]],
  ["shop", "beverages", ["نوشیدنی", "beverage"]],
  ["shop", "clothes", ["پوشاک", "لباس", "clothes", "clothing"]],
  ["shop", "shoes", ["کفش", "shoe"]],
  ["shop", "bags", ["کیف", "bag"]],
  ["shop", "sports", ["ورزشی", "sport"]],
  ["shop", "bridal", ["عروس", "bridal"]],
  ["shop", "fabric", ["پارچه", "fabric"]],
  ["shop", "tailor", ["خیاط", "tailor"]],
  ["shop", "jewelry", ["طلا", "جواهر", "jewelry", "نقره", "silver"]],
  ["shop", "watches", ["ساعت", "watch"]],
  ["shop", "optician", ["عینک", "optician"]],
  ["shop", "cosmetics", ["آرایشی", "بهداشتی", "cosmetic"]],
  ["shop", "perfumery", ["عطر", "ادکلن", "perfume"]],
  ["shop", "appliance", ["لوازم خانگی", "appliance"]],
  ["shop", "kitchen", ["آشپزخانه", "kitchen"]],
  ["shop", "furniture", ["مبلمان", "دکوراسیون", "furniture"]],
  ["shop", "carpet", ["فرش", "موکت", "carpet"]],
  ["shop", "curtain", ["پرده", "curtain"]],
  ["shop", "electronics", ["لوازم برقی", "الکترونیک", "electronic"]],
  ["shop", "mobile_phone", ["موبایل", "mobile"]],
  ["shop", "computer", ["کامپیوتر", "لپ‌تاپ", "computer"]],
  ["shop", "books", ["کتاب", "book"]],
  ["shop", "stationery", ["التحریر", "stationery"]],
  ["shop", "toys", ["اسباب‌بازی", "toy"]],
  ["shop", "florist", ["گل", "flower", "florist"]],
  ["shop", "gift", ["هدیه", "gift"]],
  ["shop", "bicycle", ["دوچرخه", "bicycle"]],
  ["shop", "hairdresser", ["آرایشگاه", "پیرایش", "barber", "hairdresser"]],
  ["shop", "beauty", ["سالن زیبایی", "beauty", "salon", "ناخن", "nail"]],
  ["shop", "tattoo", ["خالکوبی", "tattoo"]],
  ["shop", "massage", ["ماساژ", "massage"]],
  ["leisure", "spa", ["سونا", "spa", "حمام"]],
  ["shop", "dry_cleaning", ["خشکشویی", "dry clean", "قالیشویی", "carpet clean"]],
  ["shop", "laundry", ["لباسشویی", "laundry"]],
  ["shop", "car_repair", ["تعمیرگاه", "مکانیک", "mechanic", "صافکاری", "نقاشی", "body shop"]],
  ["shop", "car_parts", ["یدکی", "auto part"]],
  ["shop", "tyres", ["لاستیک", "tire"]],
  ["craft", "electronics_repair", ["تعمیر لوازم", "appliance repair"]],
  ["shop", "mobile_phone", ["تعمیر موبایل", "phone repair"]],
  ["shop", "computer", ["تعمیر کامپیوتر", "computer repair"]],
  ["shop", "watches", ["تعمیر ساعت", "watch repair"]],
  ["shop", "locksmith", ["کلید", "قفل", "locksmith"]],
  ["shop", "shoe_repair", ["تعمیر کفش", "shoe repair"]],
  ["shop", "photo", ["عکاسی", "عکس", "photo"]],
  ["shop", "copyshop", ["چاپ", "پرینت", "print", "کپی", "copy"]],
  ["office", "translator", ["ترجمه", "translation"]],
  ["office", "accountant", ["حسابداری", "accounting"]],
  ["office", "lawyer", ["وکالت", "وکیل", "lawyer"]],
  ["office", "architect", ["مهندس", "معماری", "architect"]],
  ["office", "estate_agent", ["املاک", "real estate"]],
  ["office", "insurance", ["بیمه", "insurance"]],
  ["office", "financial", ["صرافی", "exchange"]],
  ["amenity", "bank", ["بانک", "bank"]],
  ["amenity", "post_office", ["پست", "post"]],
  ["shop", "cleaning", ["نظافت", "cleaning"]],
  ["amenity", "pharmacy", ["داروخانه", "pharmacy"]],
  ["amenity", "doctors", ["پزشک", "doctor", "قلب", "cardio", "اطفال", "pediatric",
    "پوست", "dermatolog", "زنان", "gynecolog", "چشم", "ophthalmolog",
    "روان", "psycholog", "مامایی", "midwif", "سونوگرافی", "sonograph"]],
  ["amenity", "dentist", ["دندان", "dentist"]],
  ["amenity", "physiotherapist", ["فیزیوتراپی", "physio"]],
  ["amenity", "laboratory", ["آزمایشگاه", "laboratory"]],
  ["amenity", "radiology", ["رادیولوژی", "radiology"]],
  ["amenity", "clinic", ["کلینیک", "clinic"]],
  ["amenity", "hospital", ["بیمارستان", "hospital"]],
  ["amenity", "veterinary", ["دامپزشکی", "veterinary", "vet"]],
  ["amenity", "kindergarten", ["مهد", "kindergarten"]],
  ["amenity", "school", ["دبستان", "دبیرستان", "مدرسه", "school", "کنکور", "test prep", "فنی", "حرفه", "vocational"]],
  ["amenity", "language_school", ["زبان", "language"]],
  ["amenity", "driving_school", ["رانندگی", "driving"]],
  ["amenity", "music_school", ["موسیقی", "music"]],
  ["amenity", "art_school", ["هنر", "art"]],
  ["amenity", "computer_school", ["کامپیوتر", "آموزش"]],
  ["office", "educational_institution", ["مربی", "tutor"]],
  ["leisure", "fitness_centre", ["بدنسازی", "gym", "fitness", "یوگا", "yoga", "پیلاتس", "pilates"]],
  ["leisure", "swimming_pool", ["استخر", "swim"]],
  ["leisure", "sports_centre", ["باشگاه", "sport", "رزمی", "martial"]],
  ["leisure", "pitch", ["فوتبال", "football", "soccer"]],
  ["leisure", "amusement_arcade", ["شهربازی", "amusement"]],
  ["leisure", "playground", ["پارک", "playground"]],
  ["amenity", "cinema", ["سینما", "cinema"]],
  ["amenity", "theatre", ["تئاتر", "theater", "theatre"]],
  ["tourism", "museum", ["موزه", "museum"]],
  ["tourism", "gallery", ["گالری", "gallery"]],
  ["shop", "car", ["نمایشگاه", "car deal"]],
  ["amenity", "car_wash", ["کارواش", "car wash"]],
  ["amenity", "parking", ["پارکینگ", "parking"]],
  ["amenity", "taxi", ["تاکسی", "taxi"]],
  ["amenity", "car_rental", ["اجاره خودرو", "car rental"]],
  ["shop", "motorcycle", ["موتور", "motorcycle"]],
  ["tourism", "hotel", ["هتل", "hotel"]],
  ["tourism", "guest_house", ["مهمان‌پذیر", "guest house"]],
  ["tourism", "hostel", ["مسافرخانه", "hostel"]],
  ["shop", "travel_agency", ["آژانس مسافرتی", "travel agency"]],
  ["tourism", "chalet", ["بوم‌گردی", "eco-lodge"]],
  ["office", "company", ["شرکت", "company"]],
  ["office", "engineer", ["دفتر فنی", "technical office"]],
  ["office", "employment_agency", ["استخدام", "employment"]],
  ["office", "publisher", ["انتشارات", "publisher"]],
  ["craft", "carpenter", ["کارگاه چوب", "carpenter"]],
  ["craft", "metal_construction", ["کارگاه فلز", "metal", "جوش", "welding"]],
  ["craft", "pottery", ["کارگاه سفال", "pottery"]],
  ["craft", "glaziery", ["کارگاه شیشه", "glass"]],
  ["craft", "electrician", ["کارگاه برق", "electrician"]],
  ["craft", "plumber", ["کارگاه لوله", "plumber"]],
  ["craft", "carpet_weaver", ["قالی‌بافی", "carpet weav"]],
];

const mapQueryToOsmTags = (query) => {
  const q = lower(query);
  const hit = OSM_KEYWORDS.find(([, , words]) => words.some((w) => q.includes(w)));
  return hit ? { key: hit[0], value: hit[1] } : null;
};

/* ──────────────────────── 19. OSM → APP CATEGORY ──────────────────────── */
const OSM_TO_APP = Object.freeze({
  "shop:rice": "Rice Store", "shop:grocery": "Grocery Store", "shop:supermarket": "Supermarket",
  "shop:greengrocer": "Fruits & Vegetables", "shop:butcher": "Butcher", "shop:seafood": "Poultry & Fish",
  "shop:dairy": "Dairy Shop", "shop:herbalist": "Herbal Shop", "shop:spices": "Spice Shop",
  "shop:nuts": "Nuts & Dried Fruits", "shop:beverages": "Beverage Store",
  "shop:confectionery": "Pastry Shop", "shop:bakery": "Bakery",
  "amenity:restaurant": "Restaurant", "amenity:fast_food": "Fast Food",
  "amenity:cafe": "Café", "amenity:ice_cream": "Juice & Ice Cream",
  "shop:clothes": "Clothing", "shop:shoes": "Shoe Store", "shop:bags": "Bag Store",
  "shop:sports": "Sportswear", "shop:bridal": "Bridal Shop", "shop:fabric": "Fabric Store",
  "shop:tailor": "Tailor", "shop:jewelry": "Jewelry", "shop:watches": "Watch Shop",
  "shop:optician": "Optical Store", "shop:cosmetics": "Cosmetics", "shop:perfumery": "Perfume Shop",
  "shop:appliance": "Home Appliances", "shop:kitchen": "Kitchenware", "shop:furniture": "Furniture",
  "shop:carpet": "Carpet Store", "shop:curtain": "Curtains", "shop:electronics": "Electronics",
  "shop:mobile_phone": "Mobile Shop", "shop:computer": "Computer Store", "shop:books": "Bookstore",
  "shop:stationery": "Stationery", "shop:toys": "Toy Store", "shop:florist": "Flower Shop",
  "shop:gift": "Gift Shop", "shop:bicycle": "Bicycle Shop",
  "shop:hairdresser": "Barbershop", "shop:beauty": "Beauty Salon", "shop:tattoo": "Tattoo Studio",
  "shop:massage": "Massage", "shop:dry_cleaning": "Dry Cleaner", "shop:laundry": "Laundry",
  "shop:car_repair": "Auto Repair", "shop:car_parts": "Auto Parts", "shop:tyres": "Tire Shop",
  "shop:locksmith": "Locksmith", "shop:shoe_repair": "Shoe Repair", "shop:photo": "Photography",
  "shop:copyshop": "Printing", "shop:cleaning": "Home Cleaning",
  "amenity:pharmacy": "Pharmacy", "amenity:doctors": "Doctor", "amenity:dentist": "Dentist",
  "amenity:physiotherapist": "Physiotherapy", "amenity:laboratory": "Laboratory",
  "amenity:radiology": "Radiology", "amenity:clinic": "Clinic", "amenity:hospital": "Hospital",
  "amenity:veterinary": "Veterinary", "amenity:kindergarten": "Kindergarten",
  "amenity:school": "School", "amenity:language_school": "Language School",
  "amenity:driving_school": "Driving School", "amenity:music_school": "Music School",
  "amenity:art_school": "Art School", "amenity:computer_school": "Computer School",
  "leisure:fitness_centre": "Gym", "leisure:swimming_pool": "Swimming Pool",
  "leisure:sports_centre": "Sports Club", "leisure:pitch": "Football Field",
  "leisure:amusement_arcade": "Amusement Park", "leisure:playground": "Playground",
  "leisure:spa": "Bathhouse / Spa", "amenity:cinema": "Cinema", "amenity:theatre": "Theater",
  "tourism:museum": "Museum", "tourism:gallery": "Art Gallery",
  "shop:car": "Car Dealership", "amenity:car_wash": "Car Wash", "amenity:parking": "Parking",
  "amenity:taxi": "Taxi Service", "amenity:car_rental": "Car Rental", "shop:motorcycle": "Motorcycle Shop",
  "tourism:hotel": "Hotel", "tourism:apartment": "Hotel Apartment",
  "tourism:guest_house": "Guest House", "tourism:hostel": "Inn",
  "tourism:chalet": "Eco-lodge", "shop:travel_agency": "Travel Agency",
  "office:company": "Company Office", "office:engineer": "Technical Office",
  "office:architect": "Architecture Office", "office:accountant": "Accounting Office",
  "office:lawyer": "Law Office", "office:insurance": "Insurance Office",
  "office:estate_agent": "Real Estate", "office:employment_agency": "Employment Agency",
  "office:publisher": "Publisher", "office:translator": "Typing & Translation",
  "office:financial": "Exchange", "office:educational_institution": "Private Tutor",
  "amenity:bank": "Banking", "amenity:post_office": "Postal",
  "craft:carpenter": "Wood Workshop", "craft:metal_construction": "Metal Workshop",
  "craft:shoemaker": "Shoe Workshop", "craft:jeweller": "Gold Workshop",
  "craft:pottery": "Pottery Workshop", "craft:glaziery": "Glass Workshop",
  "craft:electrician": "Electrical Workshop", "craft:plumber": "Plumbing Workshop",
  "craft:printer": "Printing Workshop", "craft:carpet_weaver": "Carpet Weaving",
  "craft:electronics_repair": "Appliance Repair",
});

const OSM_KEYS = ["shop", "amenity", "leisure", "tourism", "office", "craft"];

const mapOsmCategoryToApp = (tags, fallback = "Local business") => {
  for (const key of OSM_KEYS) {
    const val = lower(tags[key]);
    if (val && OSM_TO_APP[`${key}:${val}`]) return OSM_TO_APP[`${key}:${val}`];
  }
  return fallback;
};

/* ──────────────────────── 20. OSM FETCH ───────────────────────────────── */
const OSM_MIRRORS = Object.freeze([
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
]);

const CITY_BBOX = Object.freeze({
  "tehran": [35.55, 51.15, 35.85, 51.65], "تهران": [35.55, 51.15, 35.85, 51.65],
  "isfahan": [32.50, 51.45, 32.85, 51.85], "اصفهان": [32.50, 51.45, 32.85, 51.85],
  "shiraz": [29.45, 52.35, 29.80, 52.75], "شیراز": [29.45, 52.35, 29.80, 52.75],
  "mashhad": [36.15, 59.35, 36.50, 59.85], "مشهد": [36.15, 59.35, 36.50, 59.85],
  "tabriz": [37.95, 46.10, 38.25, 46.55], "تبریز": [37.95, 46.10, 38.25, 46.55],
  "karaj": [35.75, 50.85, 35.95, 51.10], "کرج": [35.75, 50.85, 35.95, 51.10],
  "ahvaz": [31.25, 48.60, 31.40, 48.80], "اهواز": [31.25, 48.60, 31.40, 48.80],
  "qom": [34.55, 50.80, 34.75, 51.05], "قم": [34.55, 50.80, 34.75, 51.05],
  "rasht": [37.20, 49.50, 37.35, 49.70], "رشت": [37.20, 49.50, 37.35, 49.70],
  "yazd": [31.80, 54.30, 31.95, 54.45], "یزد": [31.80, 54.30, 31.95, 54.45],
});

const escapeOsm = (s) => String(s).replace(/"/g, '\\"');

const buildOverpassQuery = ({ city, query }, mapped) => {
  const bbox = CITY_BBOX[lower(city).trim()];
  const selector = mapped
    ? `nwr["${mapped.key}"="${mapped.value}"]`
    : `nwr["name"~"${escapeOsm(query)}",i]`;
  if (bbox) {
    const [s, w, n, e] = bbox;
    return `[out:json][timeout:25];(${selector}(${s},${w},${n},${e}););out center 20;`;
  }
  const c = escapeOsm(city);
  return `[out:json][timeout:25];(area["name:en"="${c}"];area["name"="${c}"];)->.a;(${selector}(area.a););out center 20;`;
};

const osmAddress = (tags, city) =>
  [tags["addr:street"], tags["addr:housenumber"], city].filter(Boolean).join(", ").slice(0, 500);

const firstFinite = (...vals) => vals.find((v) => isNum(v)) ?? null;

const normalizeOsmPlace = (el, city, fallbackCategory) => {
  const tags = el.tags || {};
  const name = truncate(160)(tags.name || tags["name:en"] || tags["name:fa"] || "Unnamed place");
  const osmId = el.type && el.id ? `${el.type}/${el.id}` : crypto.randomUUID();
  const translated = translateCity(city);
  const cityObj = translated
    ? { fa: translated.fa, en: translated.en }
    : makeBilingual(city);
  return {
    id: `import-${slugify(name)}-${truncate(24)(slugify(osmId))}`,
    phone: truncate(60)(tags.phone || tags["contact:phone"] || ""),
    rating: deterministicRating(osmId),
    city: cityObj,
    province: null,
    lat: firstFinite(el.lat, el.center?.lat),
    lng: firstFinite(el.lon, el.center?.lon),
    fa: {
      name,
      category: mapOsmCategoryToApp(tags, fallbackCategory),
      address: osmAddress(tags, city),
      description: "",
      tags: [],
    },
    en: {
      name,
      category: mapOsmCategoryToApp(tags, fallbackCategory),
      address: osmAddress(tags, city),
      description: "",
      tags: [],
    },
  };
};

const tryMirror = (query) => async (mirror) => {
  const res = await fetch(`${mirror}?data=${encodeURIComponent(query)}`, {
    headers: { Accept: "application/json", "User-Agent": "local-business-directory-worker" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { mirror, data: await res.json() };
};

const fetchFromOsm = async (input) => {
  const mapped = mapQueryToOsmTags(input.query);
  const query = buildOverpassQuery(input, mapped);
  const attempts = OSM_MIRRORS.map(tryMirror(query));
  const results = await Promise.allSettled(attempts);
  const success = results.find((r) => r.status === "fulfilled");
  if (!success) fail("همه آینه‌های Overpass ناموفق بودند.", 502, "OVERPASS_FAILED");

  const { mirror, data } = success.value;
  const elements = isArray(data.elements) ? data.elements : [];
  const fallback = mapped
    ? mapOsmCategoryToApp({ [mapped.key]: mapped.value }, "Local business")
    : "Local business";
  const businesses = elements.slice(0, 20).map((el) => normalizeOsmPlace(el, input.city, fallback));
  return jsonResponse({ ok: true, businesses, mirror });
};

/* ──────────────────────── 21. EXTERNAL SOURCES ────────────────────────── */
const normalizeExternalPlace = (place, city, category) => {
  const name = truncate(160)(place.name || place.displayName?.text || "Unnamed place");
  const address = truncate(500)(place.location?.formatted_address || place.formattedAddress || "");
  const cat = truncate(100)(category || place.categories?.[0]?.name || place.types?.[0] || "Local business");
  const rawRating = isNum(place.rating) ? (place.rating > 5 ? place.rating / 2 : place.rating) : 0;
  const rating = Math.max(0, Math.min(5, rawRating));
  const lat = firstFinite(place.location?.latitude, place.geocodes?.main?.location?.latitude);
  const lng = firstFinite(place.location?.longitude, place.geocodes?.main?.location?.longitude);
  const translated = translateCity(city);
  const cityObj = translated ? { fa: translated.fa, en: translated.en } : makeBilingual(city);
  return {
    id: `import-${slugify(name)}-${truncate(20)(slugify(place.fsq_id || place.id || crypto.randomUUID()))}`,
    phone: truncate(60)(place.tel || place.nationalPhoneNumber || ""),
    rating,
    city: cityObj,
    province: null,
    lat, lng,
    fa: { name, category: cat, address, description: "", tags: [] },
    en: { name, category: cat, address, description: "", tags: [] },
  };
};

const fetchFromGoogle = async (input, env) => {
  if (!env.GOOGLE_PLACES_KEY) fail("Google Places is not configured.", 503, "NOT_CONFIGURED");
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_PLACES_KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.rating,places.nationalPhoneNumber,places.types",
    },
    body: JSON.stringify({ textQuery: `${input.query} in ${input.city}`, pageSize: 10 }),
  });
  if (!res.ok) fail("Google Places could not complete the search.", 502, "GOOGLE_FAILED");
  const data = await res.json();
  const businesses = (data.places || []).map((p) => normalizeExternalPlace(p, input.city, p.types?.[0]));
  return jsonResponse({ ok: true, businesses });
};

const fetchFromFoursquare = async (input, env) => {
  if (!env.FOURSQUARE_KEY) fail("Foursquare is not configured.", 503, "NOT_CONFIGURED");
  const url = new URL("https://api.foursquare.com/v3/places/search");
  url.searchParams.set("query", input.query);
  url.searchParams.set("near", input.city);
  url.searchParams.set("limit", "10");
  const res = await fetch(url, {
    headers: { Accept: "application/json", Authorization: env.FOURSQUARE_KEY },
  });
  if (!res.ok) fail("Foursquare could not complete the search.", 502, "FOURSQUARE_FAILED");
  const data = await res.json();
  const businesses = (data.results || []).map((p) =>
    normalizeExternalPlace(p, input.city, p.categories?.[0]?.name));
  return jsonResponse({ ok: true, businesses });
};

const SOURCE_HANDLERS = {
  manual: async () => jsonResponse({ ok: true, businesses: [] }),
  osm: async (input) => fetchFromOsm(input),
  google_places: async (input, env) => fetchFromGoogle(input, env),
  foursquare: async (input, env) => fetchFromFoursquare(input, env),
};

const fetchPlaces = async (input, env) => {
  if (input.source !== "manual") {
    if (!isText(input.query) || !isText(input.city)) {
      fail("Query and city are required.", 400, "MISSING_FIELDS");
    }
  }
  const handler = SOURCE_HANDLERS[input.source];
  if (!handler) fail("Source must be manual, google_places, osm, or foursquare.", 400, "INVALID_SOURCE");
  return handler(input, env);
};

/* ──────────────────────── 22. LLM CONTENT ─────────────────────────────── */
const hasRequiredBusinessFields = (b) =>
  isObj(b) &&
  isText(b.en?.name) && isText(b.fa?.name) &&
  isText(b.en?.category) && isText(b.fa?.category) &&
  isText(b.city?.en || b.city) && isText(b.city?.fa || b.city);

const parseHttpsUrl = (raw) => {
  const u = (() => { try { return new URL(raw); } catch { return null; } })();
  if (!u || u.protocol !== "https:") fail("LLM_URL must be a valid HTTPS endpoint.", 500, "BAD_CONFIG");
  return u;
};

const LLM_SYSTEM_PROMPT =
  "Write concise, factual, non-promotional local-business descriptions in Persian and English. " +
  "Do not invent facts. Return only JSON with string properties fa.description and en.description.";

const generateContent = async (request, env) => {
  if (!env.LLM_API_KEY || !env.LLM_URL) fail("Content generation is not configured.", 503, "NOT_CONFIGURED");
  const { business } = await readJson(request);
  if (!hasRequiredBusinessFields(business)) {
    fail("Business names, categories, and city are required.", 400, "MISSING_FIELDS");
  }
  const endpoint = parseHttpsUrl(env.LLM_URL);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.LLM_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: LLM_SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(business) },
      ],
    }),
  });
  if (!res.ok) fail("The content provider could not generate descriptions.", 502, "LLM_FAILED");

  const parsed = await safe(async () => {
    const data = await res.json();
    const content = JSON.parse(data.choices?.[0]?.message?.content || "");
    if (typeof content.fa?.description !== "string" || typeof content.en?.description !== "string") {
      throw new Error("bad shape");
    }
    return content;
  });
  if (!parsed.ok) fail("The content provider returned an invalid response.", 502, "LLM_INVALID");

  return jsonResponse({
    ok: true,
    fa: { description: parsed.value.fa.description },
    en: { description: parsed.value.en.description },
  });
};

/* ──────────────────────── 23. ROUTER (declarative) ────────────────────── */
const route = ({ method, pattern, admin = false, handler }) => ({ method, pattern, admin, handler });

const ROUTES = Object.freeze([
  // CRUD
  route({ method: "GET", pattern: /^\/api\/businesses\/list$/, handler: listBusinesses }),
  route({ method: "POST", pattern: /^\/api\/businesses\/add$/, admin: true, handler: addBusiness }),
  route({ method: "POST", pattern: /^\/api\/businesses\/submit$/, handler: submitBusiness }),
  route({ method: "POST", pattern: /^\/api\/businesses\/fetch$/, admin: true,
    handler: async (req, env) => fetchPlaces(await readJson(req), env) }),
  route({ method: "POST", pattern: /^\/api\/businesses\/generate-content$/, admin: true, handler: generateContent }),
  route({ method: "PUT", pattern: /^\/api\/businesses\/([a-z0-9-]+)$/, admin: true,
    handler: (req, env, [, id]) => updateBusiness(req, env, id) }),
  route({ method: "DELETE", pattern: /^\/api\/businesses\/([a-z0-9-]+)$/, admin: true,
    handler: (_req, env, [, id]) => deleteBusiness(env, id) }),
  // Geo
  route({ method: "GET", pattern: /^\/api\/geo\/provinces$/, handler: getProvinces }),
  route({ method: "GET", pattern: /^\/api\/geo\/cities$/, handler: getCities }),
  route({ method: "GET", pattern: /^\/api\/geo\/search$/, handler: searchCitiesEndpoint }),
]);

const matchRoute = (method, pathname) =>
  ROUTES.map((r) => ({ r, m: r.method === method ? r.pattern.exec(pathname) : null }))
    .find(({ m }) => m) || null;

/* ──────────────────────── 24. ERROR HANDLER ───────────────────────────── */
const errorResponse = (error) => {
  if (error instanceof RequestError) {
    return jsonResponse({ error: error.message, code: error.code }, error.status);
  }
  return jsonResponse({ error: "The request could not be completed." }, 500);
};

/* ──────────────────────── 25. ENTRY POINT ─────────────────────────────── */
const preflight = (cors) => new Response(null, { status: 204, headers: cors });

const handleRequest = async (request, env) => {
  const url = new URL(request.url);
  const matched = matchRoute(request.method, url.pathname);
  if (!matched) return jsonResponse({ error: "Not found." }, 404);

  const { r, m } = matched;
  if (r.admin) {
    const denied = adminAuthResponse(request, env);
    if (denied) return denied;
  }
  return await r.handler(request, env, m);
};

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (!cors) return jsonResponse({ error: "Origin is not allowed." }, 403);
    if (request.method === "OPTIONS") return preflight(cors);

    const response = await safe(() => handleRequest(request, env));
    const finalResponse = response.ok ? response.value : errorResponse(response.error);
    return withCors(finalResponse, cors);
  },
};
