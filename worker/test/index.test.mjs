import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const origin = "https://zeitounli.github.io";
const env = { ADMIN_TOKEN: "test-admin-token", GITHUB_TOKEN: "test-github-token" };

function request(path, { method = "GET", payload, rawBody, token = "test-admin-token", requestOrigin = origin, ip } = {}) {
  return new Request(`https://worker.example${path}`, {
    method,
    headers: {
      Origin: requestOrigin,
      ...(payload || rawBody ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(ip ? { "CF-Connecting-IP": ip } : {})
    },
    ...(rawBody !== undefined ? { body: rawBody } : payload ? { body: JSON.stringify(payload) } : {})
  });
}

function contactRequest(payload, { ip = "203.0.113.1", ...rest } = {}) {
  return request("/api/contact", { method: "POST", payload, token: null, ip, ...rest });
}

function validContact(overrides = {}) {
  return {
    name: "منیرالدین",
    email: "monir@example.com",
    message: "سلام، درباره فهرست کسب‌وکارها یک پیشنهاد دارم.",
    language: "fa",
    ...overrides
  };
}

function decodeBase64Json(content) {
  const bytes = Uint8Array.from(atob(content), (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function validPayload(overrides = {}) {
  return {
    id: "test-business",
    city: { fa: "تهران", en: "Tehran" },
    rating: 4.2,
    tags: ["test"],
    fa: {
      name: "نمونه",
      category: "کافه",
      address: "نشانی",
      description: "کافه نمونه در تهران.",
      tags: ["test"]
    },
    en: {
      name: "Example",
      category: "Cafe",
      address: "Address",
      description: "Example cafe in Tehran.",
      tags: ["test"]
    },
    ...overrides
  };
}

function decodePutBody(options) {
  const contents = JSON.parse(options.body);
  const binary = atob(contents.content);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return { sha: contents.sha, records: JSON.parse(new TextDecoder().decode(bytes)) };
}

test("CORS preflight accepts the site and rejects other origins", async () => {
  const preflight = await worker.fetch(request("/anything", { method: "OPTIONS" }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);

  const denied = await worker.fetch(request("/api/businesses/list", { requestOrigin: "https://other.example" }), env);
  assert.equal(denied.status, 403);
});

test("manual fetch returns an empty result without provider credentials", async () => {
  const response = await worker.fetch(request("/api/businesses/fetch", {
    method: "POST",
    payload: { source: "manual" }
  }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, businesses: [] });
});

test("write endpoints require the admin token and reject malformed JSON", async () => {
  const unauthorized = await worker.fetch(request("/api/businesses/add", {
    method: "POST",
    payload: {},
    token: "incorrect"
  }), env);
  assert.equal(unauthorized.status, 401);

  const malformed = await worker.fetch(request("/api/businesses/add", {
    method: "POST",
    rawBody: "{not-json"
  }), env);
  assert.equal(malformed.status, 400);
});

test("adding a valid business appends a normalized record through GitHub Contents API", async () => {
  const originalFetch = globalThis.fetch;
  let savedRecord;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === "PUT") {
      savedRecord = decodePutBody(options).records.at(-1);
      return new Response(JSON.stringify({ content: { sha: "new-sha" } }), { status: 201 });
    }
    return new Response(JSON.stringify({ sha: "old-sha", encoding: "base64", content: btoa("[]") }));
  };
  try {
    const response = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: validPayload()
    }), env);
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true, id: "test-business" });
    assert.equal(savedRecord.id, "test-business");
    assert.deepEqual(savedRecord.fa.tags, ["test"]);
    assert.deepEqual(savedRecord.en.tags, ["test"]);
    assert.equal(savedRecord.fa.description, "کافه نمونه در تهران.");
    assert.equal(savedRecord.en.description, "Example cafe in Tehran.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects records without bilingual descriptions before touching GitHub", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  try {
    const missingFa = validPayload();
    missingFa.fa.description = "   ";
    const faResponse = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: missingFa
    }), env);
    assert.equal(faResponse.status, 400);
    assert.match((await faResponse.json()).error, /Persian description/);

    const missingEn = validPayload();
    delete missingEn.en.description;
    const enResponse = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: missingEn
    }), env);
    assert.equal(enResponse.status, 400);
    assert.match((await enResponse.json()).error, /English description/);
    assert.equal(calls, 0, "GitHub must not be called for invalid records");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects a city.fa that is not the Persian name of the English city", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  try {
    const payload = validPayload({ city: { fa: "Tehran", en: "Tehran" } });
    const response = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload
    }), env);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /city\.fa/);

    const mismatched = validPayload({ city: { fa: "شیراز", en: "Tehran" } });
    const mismatchResponse = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: mismatched
    }), env);
    assert.equal(mismatchResponse.status, 400);
    assert.match((await mismatchResponse.json()).error, /تهران/);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reads large businesses.json through the Git Data API blob instead of cached download_url", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls = [];
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    requestedUrls.push(href);
    if (href.includes("/git/blobs/blob-sha")) {
      return new Response(JSON.stringify({ sha: "blob-sha", encoding: "base64", content: btoa("[]") }), { status: 200 });
    }
    if (options.method === "PUT") {
      saved = decodePutBody(options);
      return new Response(JSON.stringify({ content: { sha: "new-sha" } }), { status: 201 });
    }
    return new Response(JSON.stringify({
      sha: "blob-sha",
      encoding: "none",
      content: "",
      download_url: "https://raw.githubusercontent.com/zeitounli/local-business-directory/main/data/businesses.json"
    }), { status: 200 });
  };
  try {
    const response = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: validPayload({ id: "large-file-business" })
    }), env);
    assert.equal(response.status, 201);
    assert.ok(requestedUrls.some((href) => href.includes("/git/blobs/blob-sha")));
    assert.ok(!requestedUrls.some((href) => href.includes("raw.githubusercontent.com")));
    assert.equal(saved.sha, "blob-sha");
    assert.equal(saved.records.at(-1).id, "large-file-business");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("retries a 409 conflict against fresh data and keeps concurrent records", async () => {
  const originalFetch = globalThis.fetch;
  let reads = 0;
  let puts = 0;
  let saved;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === "PUT") {
      puts += 1;
      if (puts === 1) return new Response("conflict", { status: 409 });
      saved = decodePutBody(options);
      return new Response(JSON.stringify({ content: { sha: "new-sha" } }), { status: 201 });
    }
    reads += 1;
    if (reads === 1) {
      return new Response(JSON.stringify({ sha: "sha-1", encoding: "base64", content: btoa("[]") }));
    }
    const concurrent = [{ id: "concurrent-business", fa: {}, en: {} }];
    return new Response(JSON.stringify({ sha: "sha-2", encoding: "base64", content: btoa(JSON.stringify(concurrent)) }));
  };
  try {
    const response = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: validPayload({ id: "retried-business" })
    }), env);
    assert.equal(response.status, 201);
    assert.equal(puts, 2);
    assert.equal(reads, 2);
    assert.equal(saved.sha, "sha-2");
    assert.deepEqual(saved.records.map((record) => record.id), ["concurrent-business", "retried-business"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("contact rejects invalid messages before touching GitHub", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  const contactEnv = { ...env, CONTACT_RATE_LIMIT: "100" };
  try {
    const cases = [
      [{ email: "a@b.co", message: "سلام" }, "name"],
      [{ name: "A", email: "a@b.co", message: "سلام" }, "name"],
      [{ name: "منیر", email: "not-an-email", message: "سلام" }, "email"],
      [{ name: "منیر", email: "a@b.co", message: " " }, "message"],
      [{ name: "منیر", email: "a@b.co", message: "x".repeat(3001) }, "message"],
      [{ name: "منیر", email: "a@b.co", message: "سلام", phone: "abc" }, "phone"]
    ];
    for (const [payload, field] of cases) {
      const response = await worker.fetch(contactRequest(payload, { ip: "203.0.113.10" }), contactEnv);
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.field, field);
      assert.equal(typeof body.error, "string");
      assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    }
    assert.equal(calls, 0, "GitHub must not be called for invalid contact messages");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact honeypot returns a silent success without saving", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  try {
    const response = await worker.fetch(
      contactRequest(validContact({ website: "https://spam.example" }), { ip: "203.0.113.11" }),
      env
    );
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact creates data/contact-messages.json with a validated record", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    requested.push({ href, method });
    if (method === "GET" && href.includes("/contents/data/contact-messages.json?ref=main")) {
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }
    if (method === "PUT" && href.endsWith("/contents/data/contact-messages.json")) {
      const body = JSON.parse(options.body);
      saved = {
        sha: body.sha,
        branch: body.branch,
        message: body.message,
        records: decodeBase64Json(body.content)
      };
      return new Response(JSON.stringify({ content: { sha: "new-contact-sha" } }), { status: 201 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact({
      name: "  منیرالدین  ",
      email: "  monir@example.com ",
      message: "  سلام، درباره فهرست یک پیشنهاد دارم.  "
    }), { ip: "203.0.113.20" }), env);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.match(body.id, /^msg-[0-9a-f-]{36}$/);
    assert.equal(saved.sha, undefined, "a new file must not send a sha");
    assert.equal(saved.branch, "main");
    assert.equal(saved.message, `New contact message ${body.id}`);
    assert.equal(saved.records.length, 1);
    const record = saved.records[0];
    assert.equal(record.id, body.id);
    assert.equal(record.name, "منیرالدین");
    assert.equal(record.email, "monir@example.com");
    assert.equal(record.message, "سلام، درباره فهرست یک پیشنهاد دارم.");
    assert.equal(record.language, "fa");
    assert.equal(record.phone, "");
    assert.ok(Number.isFinite(Date.parse(record.createdAt)));
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact appends to existing messages using the current file sha", async () => {
  const originalFetch = globalThis.fetch;
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (method === "GET") {
      return new Response(JSON.stringify({
        sha: "contact-sha-1",
        encoding: "base64",
        content: btoa(JSON.stringify([{ id: "msg-existing", name: "Earlier" }]))
      }), { status: 200 });
    }
    if (method === "PUT") {
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-2" } }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.21" }), env);
    assert.equal(response.status, 201);
    assert.equal(saved.sha, "contact-sha-1");
    assert.deepEqual(saved.records.map((record) => record.id).slice(0, 1), ["msg-existing"]);
    assert.equal(saved.records.length, 2);
    assert.match(saved.records[1].id, /^msg-/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact reads a large messages file through the Git Data API blob", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls = [];
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    requestedUrls.push(href);
    if (href.includes("/git/blobs/contact-blob-sha")) {
      return new Response(JSON.stringify({
        sha: "contact-blob-sha",
        encoding: "base64",
        content: btoa(JSON.stringify([{ id: "msg-large-file" }]))
      }), { status: 200 });
    }
    if (method === "GET") {
      return new Response(JSON.stringify({
        sha: "contact-blob-sha",
        encoding: "none",
        content: "",
        download_url: "https://raw.githubusercontent.com/zeitounli/local-business-directory/main/data/contact-messages.json"
      }), { status: 200 });
    }
    if (method === "PUT") {
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-next" } }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.22" }), env);
    assert.equal(response.status, 201);
    assert.ok(requestedUrls.some((href) => href.includes("/git/blobs/contact-blob-sha")));
    assert.ok(!requestedUrls.some((href) => href.includes("raw.githubusercontent.com")));
    assert.equal(saved.sha, "contact-blob-sha");
    assert.deepEqual(saved.records.map((record) => record.id).slice(0, 1), ["msg-large-file"]);
    assert.equal(saved.records.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact retries a 409 conflict against fresh messages and keeps both", async () => {
  const originalFetch = globalThis.fetch;
  let reads = 0;
  let puts = 0;
  let saved;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === "PUT") {
      puts += 1;
      if (puts === 1) return new Response("conflict", { status: 409 });
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-3" } }), { status: 200 });
    }
    reads += 1;
    if (reads === 1) {
      return new Response(JSON.stringify({ sha: "contact-sha-1", encoding: "base64", content: btoa("[]") }));
    }
    return new Response(JSON.stringify({
      sha: "contact-sha-2",
      encoding: "base64",
      content: btoa(JSON.stringify([{ id: "msg-concurrent" }]))
    }));
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.23" }), env);
    assert.equal(response.status, 201);
    assert.equal(puts, 2);
    assert.equal(reads, 2);
    assert.equal(saved.sha, "contact-sha-2");
    assert.deepEqual(saved.records.map((record) => record.id).slice(0, 1), ["msg-concurrent"]);
    assert.equal(saved.records.length, 2);
    assert.match(saved.records[1].id, /^msg-/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact rate-limits repeated submissions per IP", async () => {
  const originalFetch = globalThis.fetch;
  let saves = 0;
  globalThis.fetch = async (_url, options = {}) => {
    const method = options.method || "GET";
    if (method === "GET") return new Response("{}", { status: 404 });
    saves += 1;
    return new Response(JSON.stringify({ content: { sha: `sha-${saves}` } }), { status: 201 });
  };
  const contactEnv = { ...env, CONTACT_RATE_LIMIT: "2" };
  try {
    const send = (ip) => worker.fetch(contactRequest(validContact(), { ip }), contactEnv);
    assert.equal((await send("203.0.113.30")).status, 201);
    assert.equal((await send("203.0.113.30")).status, 201);
    const blocked = await send("203.0.113.30");
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
    assert.match((await blocked.json()).error, /Too many messages/);
    assert.equal(saves, 2, "blocked submissions must not be saved");
    assert.equal((await send("203.0.113.31")).status, 201, "other IPs are unaffected");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact returns 503 without GITHUB_TOKEN and only accepts POST", async () => {
  const unconfigured = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.40" }), { ...env, GITHUB_TOKEN: "" });
  assert.equal(unconfigured.status, 503);
  assert.match((await unconfigured.json()).error, /not configured/);

  const wrongMethod = await worker.fetch(request("/api/contact", { token: null }), env);
  assert.equal(wrongMethod.status, 404);
  assert.equal((await wrongMethod.json()).error, "Not found.");
});

// Records every GitHub request for the contact mailbox; returns 404 for reads so
// the Worker creates a fresh file, and accepts the first PUT.
function mockContactStorage(log) {
  return async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (href.endsWith("/contents/data/contact-messages.json?ref=main")) {
      return new Response("{}", { status: 404 });
    }
    if (method === "PUT" && href.endsWith("/contents/data/contact-messages.json")) {
      const body = JSON.parse(options.body);
      log.push({ type: "saved", records: decodeBase64Json(body.content) });
      return new Response(JSON.stringify({ content: { sha: "saved-sha" } }), { status: 201 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
}

test("contact sends a Resend notification with escaped fields and reply-to the sender", async () => {
  const originalFetch = globalThis.fetch;
  const log = [];
  const storage = mockContactStorage(log);
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href === "https://api.resend.com/emails") {
      log.push({ type: "email", headers: options.headers, body: JSON.parse(options.body), method: options.method });
      return new Response(JSON.stringify({ id: "email-123" }), { status: 200 });
    }
    return storage(url, options);
  };
  const contactEnv = { ...env, RESEND_API_KEY: "re_test_key" };
  try {
    const response = await worker.fetch(contactRequest(validContact({
      name: "منیر <b>الدین</b>",
      email: "monir@example.com",
      phone: "+989370906942",
      message: "سلام <script>alert(1)</script> & \"نقل قول\"\nخط دوم"
    }), { ip: "203.0.113.50" }), contactEnv);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.emailSent, true);

    const savedIndex = log.findIndex((entry) => entry.type === "saved");
    const emailIndex = log.findIndex((entry) => entry.type === "email");
    assert.ok(savedIndex >= 0 && emailIndex > savedIndex, "the message must be stored before the email is sent");
    const saved = log[savedIndex].records[0];
    assert.equal(saved.email, "monir@example.com");

    const email = log[emailIndex];
    assert.equal(email.method, "POST");
    assert.equal(email.headers.Authorization, "Bearer re_test_key");
    assert.equal(email.headers["Content-Type"], "application/json");
    assert.deepEqual(email.body.to, ["zeitounli@gmail.com"]);
    assert.equal(email.body.from, "onboarding@resend.dev");
    assert.equal(email.body.reply_to, "monir@example.com");
    assert.match(email.body.subject, /^پیام جدید از فرم تماس سایت — منیر <b>الدین<\/b>$/);
    assert.ok(!/[\r\n]/.test(email.body.subject), "subject must stay on one line");
    assert.ok(email.body.html.includes("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;نقل قول&quot;"));
    assert.ok(!email.body.html.includes("<script>"));
    assert.ok(email.body.html.includes("&lt;b&gt;الدین&lt;/b&gt;"), "name must be HTML-escaped");
    assert.ok(email.body.html.includes("+989370906942"));
    assert.ok(email.body.html.includes("monir@example.com"));
    assert.ok(email.body.html.includes("msg-"));
    assert.ok(email.body.text.includes("monir@example.com"));
    assert.ok(email.body.text.includes("+989370906942"));
    assert.ok(email.body.text.includes("سلام <script>alert(1)</script>"));
    assert.ok(email.body.html.includes(saved.id), "email references the stored message id");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact omits the phone row when no phone was given and uses configured addresses", async () => {
  const originalFetch = globalThis.fetch;
  const log = [];
  const storage = mockContactStorage(log);
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      log.push({ type: "email", body: JSON.parse(options.body) });
      return new Response(JSON.stringify({ id: "email-456" }), { status: 200 });
    }
    return storage(url, options);
  };
  const contactEnv = {
    ...env,
    RESEND_API_KEY: "re_test_key",
    CONTACT_TO_EMAIL: "inbox@example.org",
    CONTACT_FROM_EMAIL: "contact@example.org"
  };
  try {
    const response = await worker.fetch(contactRequest(validContact({ language: "en" }), { ip: "203.0.113.51" }), contactEnv);
    assert.equal(response.status, 201);
    const email = log.find((entry) => entry.type === "email");
    assert.deepEqual(email.body.to, ["inbox@example.org"]);
    assert.equal(email.body.from, "contact@example.org");
    assert.ok(!email.body.html.includes("موبایل"), "no phone row without a phone");
    assert.ok(email.body.text.includes("English"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact skips the email when RESEND_API_KEY is not configured", async () => {
  const originalFetch = globalThis.fetch;
  const log = [];
  const storage = mockContactStorage(log);
  const emailCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.resend.com")) {
      emailCalls.push(String(url));
      return new Response("{}", { status: 200 });
    }
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.52" }), env);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.emailSent, false);
    assert.equal(emailCalls.length, 0);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 1, "the message is still stored");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact keeps the stored message and reports success when Resend fails", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const log = [];
  const storage = mockContactStorage(log);
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ message: "API key is invalid" }), { status: 401 });
    }
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.53" }), { ...env, RESEND_API_KEY: "re_bad_key" });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.emailSent, false);
    const saved = log.find((entry) => entry.type === "saved");
    assert.ok(saved && saved.records.length === 1, "the message must stay stored");
    assert.equal(errors.length, 1);
    assert.match(errors[0], /401/);
    assert.ok(errors[0].includes(saved.records[0].id));
    assert.ok(!errors[0].includes("re_bad_key"), "the API key must never be logged");
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact treats a Resend network error as a soft failure", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const log = [];
  const storage = mockContactStorage(log);
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      throw new TypeError("network down");
    }
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.54" }), { ...env, RESEND_API_KEY: "re_test_key" });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.emailSent, false);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 1);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /network down/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact does not send an email when the message could not be stored", async () => {
  const originalFetch = globalThis.fetch;
  const emailCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.resend.com")) {
      emailCalls.push(String(url));
      return new Response("{}", { status: 200 });
    }
    if ((options.method || "GET") === "PUT") return new Response("forbidden", { status: 403 });
    return new Response("{}", { status: 404 });
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.55" }), { ...env, RESEND_API_KEY: "re_test_key" });
    assert.equal(response.status, 502);
    assert.equal(emailCalls.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
