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

async function submitBusiness(request, env) {
  if (!env.GITHUB_TOKEN) return jsonResponse({ error: "Business submissions are not configured." }, 503);
  const input = await readJson(request);
  let business;
  try {
    business = normalizeBusiness(input);
  } catch (error) {
    return jsonResponse({ error: error.message }, 400);
  }
  business.id = `pending-${crypto.randomUUID()}`;
  business.rating = business.rating || 0;
  business.submittedAt = new Date().toISOString();

  const { repo, branch } = githubConfig(env);
  const url = `https://api.github.com/repos/${repo}/contents/${PENDING_PATH}?ref=${encodeURIComponent(branch)}`;
  let current = [];
  let sha = null;
  const res = await fetch(url, { headers: githubHeaders(env) });
  if (res.ok) {
    const file = await res.json();
    sha = file.sha;
    try {
      const binary = atob(file.content.replace(/\s/g, ""));
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (Array.isArray(parsed)) current = parsed;
    } catch (e) {}
  }
  current.push(business);

  const putBody = {
    message: `New business submission: ${business.fa.name}`,
    content: encodeBase64(`${JSON.stringify(current, null, 2)}\n`),
    branch
  };
  if (sha) putBody.sha = sha;
  const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/${PENDING_PATH}`, {
    method: "PUT",
    headers: githubHeaders(env, true),
    body: JSON.stringify(putBody)
  });
  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => "");
    return jsonResponse({ error: `Could not save submission: HTTP ${putRes.status} — ${errText.slice(0, 300)}` }, 502);
  }
  return jsonResponse({ ok: true, id: business.id }, 201);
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

async function readContactMessages(mailbox) {
  const { repo, branch } = mailbox;
  const response = await fetch(
    `https://api.github.com/repos/${repo}/contents/${CONTACT_MAILBOX_PATH}?ref=${encodeURIComponent(branch)}`,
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
    if (!file.sha) throw new Error(`GitHub did not return a blob SHA for ${CONTACT_MAILBOX_PATH}.`);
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
    throw new Error(`${CONTACT_MAILBOX_PATH} is not valid JSON: ${error.message}`);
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

async function saveContactMessage(mailbox, record) {
  const mailboxCheck = await verifyPrivateMailbox(mailbox);
  if (!mailboxCheck.ok) return mailboxCheck;
  for (let attempt = 1; attempt <= MAX_ADD_ATTEMPTS; attempt += 1) {
    const current = await readContactMessages(mailbox);
    const updated = [...current.messages, record];
    const body = {
      message: `New contact message ${record.id}`,
      content: encodeBase64(`${JSON.stringify(updated, null, 2)}\n`),
      branch: current.branch
    };
    if (current.sha) body.sha = current.sha;
    const response = await fetch(
      `https://api.github.com/repos/${mailbox.repo}/contents/${CONTACT_MAILBOX_PATH}`,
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
      body: JSON.stringify(buildContactEmail(env, record)),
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
