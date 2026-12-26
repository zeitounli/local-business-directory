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


const mailboxRepo = "zeitounli/lbd-contact-messages";
const mailboxToken = "test-mailbox-token";
const mailboxEnv = { ...env, CONTACT_REPO: mailboxRepo, CONTACT_REPO_TOKEN: mailboxToken };
const mailboxMetadataUrl = `https://api.github.com/repos/${mailboxRepo}`;
const mailboxContentsPath = `/repos/${mailboxRepo}/contents/contact-messages.json`;
const mailboxContentsUrl = `https://api.github.com${mailboxContentsPath}`;
const mailboxContentsRefUrl = `${mailboxContentsUrl}?ref=main`;
const publicRepo = "zeitounli/local-business-directory";

// Records every GitHub request for the private contact mailbox. By default the
// repository metadata says it is private, the messages file does not exist yet
// (404), and the first PUT succeeds.
function mockContactStorage(log, { repoStatus = 200, isPrivate = true, putStatus = 201 } = {}) {
  return async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (method === "GET" && href === mailboxMetadataUrl) {
      if (repoStatus !== 200) return new Response(JSON.stringify({ message: "error" }), { status: repoStatus });
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: isPrivate }), { status: 200 });
    }
    if (method === "GET" && href === mailboxContentsRefUrl) {
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }
    if (method === "PUT" && href === mailboxContentsUrl) {
      if (putStatus !== 201) {
        log.push({ type: "put-failed", href, status: putStatus });
        return new Response(JSON.stringify({ message: "error" }), { status: putStatus });
      }
      const body = JSON.parse(options.body);
      log.push({
        type: "saved",
        href,
        authorization: options.headers.Authorization,
        records: decodeBase64Json(body.content)
      });
      return new Response(JSON.stringify({ content: { sha: "saved-sha" } }), { status: 201 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
}

test("contact rejects invalid messages before touching GitHub", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  const contactEnv = { ...mailboxEnv, CONTACT_RATE_LIMIT: "100" };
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
      mailboxEnv
    );
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact creates contact-messages.json in the private mailbox repository with a validated record", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    requested.push({ href, method, authorization: options.headers && options.headers.Authorization });
    if (method === "GET" && href === mailboxMetadataUrl) {
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: true }), { status: 200 });
    }
    if (method === "GET" && href === mailboxContentsRefUrl) {
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }
    if (method === "PUT" && href === mailboxContentsUrl) {
      const body = JSON.parse(options.body);
      saved = {
        sha: body.sha,
        branch: body.branch,
        message: body.message,
        authorization: options.headers.Authorization,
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
    }), { ip: "203.0.113.20" }), mailboxEnv);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, true);
    assert.equal(body.emailSent, false);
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
    assert.equal(saved.authorization, `Bearer ${mailboxToken}`);
    assert.ok(requested.every((entry) => entry.href.startsWith(`https://api.github.com/repos/${mailboxRepo}`)));
    assert.ok(
      requested.every((entry) => !entry.href.includes(`/repos/${publicRepo}`)),
      "the public site repository must never be contacted for contact messages"
    );
    assert.ok(
      requested.every((entry) => entry.authorization === `Bearer ${mailboxToken}`),
      "mailbox calls must use CONTACT_REPO_TOKEN, not the public repository GITHUB_TOKEN"
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact appends to existing messages in the private mailbox using the current file sha", async () => {
  const originalFetch = globalThis.fetch;
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (method === "GET" && href === mailboxMetadataUrl) {
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: true }), { status: 200 });
    }
    if (method === "GET" && href === mailboxContentsRefUrl) {
      return new Response(JSON.stringify({
        sha: "contact-sha-1",
        encoding: "base64",
        content: btoa(JSON.stringify([{ id: "msg-existing", name: "Earlier" }]))
      }), { status: 200 });
    }
    if (method === "PUT" && href === mailboxContentsUrl) {
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-2" } }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.21" }), mailboxEnv);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.stored, true);
    assert.equal(saved.sha, "contact-sha-1");
    assert.deepEqual(saved.records.map((record) => record.id).slice(0, 1), ["msg-existing"]);
    assert.equal(saved.records.length, 2);
    assert.match(saved.records[1].id, /^msg-/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("contact reads a large messages file in the private mailbox through the Git Data API blob", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls = [];
  let saved;
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    requestedUrls.push(href);
    if (method === "GET" && href === mailboxMetadataUrl) {
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: true }), { status: 200 });
    }
    if (method === "GET" && href === `https://api.github.com/repos/${mailboxRepo}/git/blobs/contact-blob-sha`) {
      return new Response(JSON.stringify({
        sha: "contact-blob-sha",
        encoding: "base64",
        content: btoa(JSON.stringify([{ id: "msg-large-file" }]))
      }), { status: 200 });
    }
    if (method === "GET" && href === mailboxContentsRefUrl) {
      return new Response(JSON.stringify({
        sha: "contact-blob-sha",
        encoding: "none",
        content: "",
        download_url: `https://raw.githubusercontent.com/${mailboxRepo}/main/contact-messages.json`
      }), { status: 200 });
    }
    if (method === "PUT" && href === mailboxContentsUrl) {
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-next" } }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.22" }), mailboxEnv);
    assert.equal(response.status, 201);
    assert.ok(requestedUrls.includes(`https://api.github.com/repos/${mailboxRepo}/git/blobs/contact-blob-sha`));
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
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (method === "GET" && href === mailboxMetadataUrl) {
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: true }), { status: 200 });
    }
    if (method === "GET" && href === mailboxContentsRefUrl) {
      reads += 1;
      if (reads === 1) {
        return new Response(JSON.stringify({ sha: "contact-sha-1", encoding: "base64", content: btoa("[]") }));
      }
      return new Response(JSON.stringify({
        sha: "contact-sha-2",
        encoding: "base64",
        content: btoa(JSON.stringify([{ id: "msg-concurrent" }]))
      }));
    }
    if (method === "PUT" && href === mailboxContentsUrl) {
      puts += 1;
      if (puts === 1) return new Response("conflict", { status: 409 });
      const body = JSON.parse(options.body);
      saved = { sha: body.sha, records: decodeBase64Json(body.content) };
      return new Response(JSON.stringify({ content: { sha: "contact-sha-3" } }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${method} ${href}`);
  };
  try {
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.23" }), mailboxEnv);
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
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    const method = options.method || "GET";
    if (method === "GET" && href === mailboxMetadataUrl) {
      return new Response(JSON.stringify({ full_name: mailboxRepo, private: true }), { status: 200 });
    }
    if (method === "GET") return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    saves += 1;
    return new Response(JSON.stringify({ content: { sha: `sha-${saves}` } }), { status: 201 });
  };
  const contactEnv = { ...mailboxEnv, CONTACT_RATE_LIMIT: "2" };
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

test("contact returns 503 only when neither the private mailbox nor Resend is configured, and only accepts POST", async () => {
  const unconfigured = await worker.fetch(
    contactRequest(validContact(), { ip: "203.0.113.40" }),
    { ...env, GITHUB_TOKEN: "" }
  );
  assert.equal(unconfigured.status, 503);
  assert.match((await unconfigured.json()).error, /not configured/);

  const publicTokenOnly = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.41" }), env);
  assert.equal(publicTokenOnly.status, 503, "the public repository GITHUB_TOKEN alone must not enable the contact form");

  const missingRepo = await worker.fetch(
    contactRequest(validContact(), { ip: "203.0.113.42" }),
    { ...env, CONTACT_REPO_TOKEN: mailboxToken }
  );
  assert.equal(missingRepo.status, 503, "CONTACT_REPO_TOKEN without CONTACT_REPO is not configured");

  const missingToken = await worker.fetch(
    contactRequest(validContact(), { ip: "203.0.113.43" }),
    { ...env, CONTACT_REPO: mailboxRepo }
  );
  assert.equal(missingToken.status, 503, "CONTACT_REPO without CONTACT_REPO_TOKEN is not configured");

  const wrongMethod = await worker.fetch(request("/api/contact", { token: null }), mailboxEnv);
  assert.equal(wrongMethod.status, 404);
  assert.equal((await wrongMethod.json()).error, "Not found.");
});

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
  const contactEnv = { ...mailboxEnv, RESEND_API_KEY: "re_test_key" };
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
    assert.equal(body.stored, true);
    assert.equal(body.emailSent, true);

    const savedIndex = log.findIndex((entry) => entry.type === "saved");
    const emailIndex = log.findIndex((entry) => entry.type === "email");
    assert.ok(savedIndex >= 0 && emailIndex > savedIndex, "the message must be stored before the email is sent");
    const saved = log[savedIndex].records[0];
    assert.equal(saved.email, "monir@example.com");
    assert.equal(log[savedIndex].href, mailboxContentsUrl);
    assert.equal(log[savedIndex].authorization, `Bearer ${mailboxToken}`);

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
    ...mailboxEnv,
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
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.52" }), mailboxEnv);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, true);
    assert.equal(body.emailSent, false);
    assert.equal(emailCalls.length, 0);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 1, "the message is still stored in the private mailbox");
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
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.53" }), { ...mailboxEnv, RESEND_API_KEY: "re_bad_key" });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, true);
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
    const response = await worker.fetch(contactRequest(validContact(), { ip: "203.0.113.54" }), { ...mailboxEnv, RESEND_API_KEY: "re_test_key" });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, true);
    assert.equal(body.emailSent, false);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 1);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /network down/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact emails the message and logs a clear error when the private mailbox is not configured", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const emailCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href === "https://api.resend.com/emails") {
      emailCalls.push({ href, body: JSON.parse(options.body) });
      return new Response(JSON.stringify({ id: "email-789" }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${href} ${options.method || "GET"}`);
  };
  try {
    const response = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.56" }),
      { ...env, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, false);
    assert.equal(body.emailSent, true);
    assert.equal(emailCalls.length, 1);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /\[Contact storage\]/);
    assert.match(errors[0], /CONTACT_REPO or CONTACT_REPO_TOKEN is not configured/);
    assert.ok(errors[0].includes(body.id));
    assert.ok(!errors[0].includes("re_test_key"), "the API key must never be logged");
    assert.ok(!emailCalls[0].href.includes(publicRepo));

    // A token without the repository name is skipped the same way, email only.
    const partial = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.57" }),
      { ...env, CONTACT_REPO_TOKEN: mailboxToken, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(partial.status, 201);
    const partialBody = await partial.json();
    assert.equal(partialBody.stored, false);
    assert.equal(partialBody.emailSent, true);
    assert.equal(emailCalls.length, 2);
    assert.equal(errors.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact refuses the public site repository as the mailbox and never writes messages there", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const githubCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ id: "email-1" }), { status: 200 });
    }
    githubCalls.push(href);
    throw new Error(`Unexpected fetch: ${href} ${options.method || "GET"}`);
  };
  try {
    const response = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.58" }),
      { ...mailboxEnv, CONTACT_REPO: publicRepo, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, false);
    assert.equal(body.emailSent, true);
    assert.equal(githubCalls.length, 0, "the public site repository must not be called at all");
    assert.equal(errors.length, 1);
    assert.match(errors[0], /cannot be the public site repository/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact refuses a mailbox repository that is not private but still emails the message", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const log = [];
  const storage = mockContactStorage(log, { isPrivate: false });
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ id: "email-2" }), { status: 200 });
    }
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.59" }),
      { ...mailboxEnv, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, false);
    assert.equal(body.emailSent, true);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 0, "nothing may be written to a public repository");
    assert.equal(errors.length, 1);
    assert.match(errors[0], /is not private/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact logs a clear error when the mailbox repository is missing or the token is rejected", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  let mode = "missing";
  const log = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ id: "email-3" }), { status: 200 });
    }
    return mockContactStorage(log, { repoStatus: mode === "missing" ? 404 : 403 })(url, options);
  };
  try {
    const first = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.60" }),
      { ...mailboxEnv, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(first.status, 201);
    const firstBody = await first.json();
    assert.equal(firstBody.stored, false);
    assert.equal(firstBody.emailSent, true);
    assert.match(errors[0], /was not found/);
    assert.ok(errors[0].includes(mailboxRepo));
    assert.ok(!errors[0].includes(mailboxToken), "the token must never be logged");

    mode = "forbidden";
    const second = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.61" }),
      { ...mailboxEnv, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(second.status, 201);
    const secondBody = await second.json();
    assert.equal(secondBody.stored, false);
    assert.equal(secondBody.emailSent, true);
    assert.equal(errors.length, 2);
    assert.match(errors[1], /HTTP 403/);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact emails the message and reports success when the private mailbox write fails", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const log = [];
  const emailBodies = [];
  const storage = mockContactStorage(log, { putStatus: 403 });
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href === "https://api.resend.com/emails") {
      emailBodies.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ id: "email-4" }), { status: 200 });
    }
    assert.ok(href.startsWith(`https://api.github.com/repos/${mailboxRepo}`), `unexpected GitHub call: ${href}`);
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.62" }),
      { ...mailboxEnv, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.stored, false);
    assert.equal(body.emailSent, true);
    assert.equal(log.filter((entry) => entry.type === "saved").length, 0);
    assert.equal(log.filter((entry) => entry.type === "put-failed").length, 1);
    assert.equal(emailBodies.length, 1);
    assert.ok(emailBodies[0].html.includes(body.id));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /\[Contact storage\]/);
    assert.match(errors[0], /HTTP 403/);
    assert.ok(errors[0].includes(body.id));
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("contact returns 502 when both the private mailbox and the email fail", async () => {
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));
  const log = [];
  const storage = mockContactStorage(log, { putStatus: 403 });
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === "https://api.resend.com/emails") {
      return new Response(JSON.stringify({ message: "Resend is down" }), { status: 500 });
    }
    return storage(url, options);
  };
  try {
    const response = await worker.fetch(
      contactRequest(validContact(), { ip: "203.0.113.63" }),
      { ...mailboxEnv, RESEND_API_KEY: "re_test_key" }
    );
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.ok, undefined);
    assert.match(body.error, /could not be sent/);
    assert.equal(errors.length, 2);
    assert.match(errors[0], /\[Contact storage\]/);
    assert.match(errors[1], /\[Contact email\]/);
    assert.match(errors[1], /not stored/);
    assert.match(errors[1], /HTTP 500/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});

test("stores optional lat, lng and a normalized 10-digit postal_code on added businesses", async () => {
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
      payload: validPayload({ lat: 35.6892, lng: 51.389, postal_code: "۱۹۶۹۷۱۳۷۱۱" })
    }), env);
    assert.equal(response.status, 201);
    assert.equal(savedRecord.lat, 35.6892);
    assert.equal(savedRecord.lng, 51.389);
    assert.equal(savedRecord.postal_code, "1969713711");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("omits lat, lng and postal_code when they are absent or blank", async () => {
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
      payload: validPayload({ lat: null, lng: null, postal_code: "   " })
    }), env);
    assert.equal(response.status, 201);
    assert.equal("lat" in savedRecord, false);
    assert.equal("lng" in savedRecord, false);
    assert.equal("postal_code" in savedRecord, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects out-of-range coordinates and malformed postal codes before touching GitHub", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response("{}"); };
  try {
    const cases = [
      [{ lat: 91, lng: 51.4 }, /Latitude/],
      [{ lat: 35.7, lng: -181 }, /Longitude/],
      [{ lat: 35.7 }, /together/],
      [{ lng: 51.4 }, /together/],
      [{ lat: "35.7", lng: 51.4 }, /Latitude/],
      [{ lat: 35.7, lng: 51.4, postal_code: "12345" }, /10 digits/],
      [{ lat: 35.7, lng: 51.4, postal_code: "19697137112" }, /10 digits/],
      [{ lat: 35.7, lng: 51.4, postal_code: 1969713711 }, /string/]
    ];
    for (const [overrides, message] of cases) {
      const response = await worker.fetch(request("/api/businesses/add", {
        method: "POST",
        payload: validPayload(overrides)
      }), env);
      assert.equal(response.status, 400, JSON.stringify(overrides));
      assert.match((await response.json()).error, message);
    }
    assert.equal(calls, 0, "GitHub must not be called for invalid coordinates or postal codes");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("pending submissions keep validated lat, lng and postal_code", async () => {
  const originalFetch = globalThis.fetch;
  let saved;
  globalThis.fetch = async (_url, options = {}) => {
    if (options.method === "PUT") {
      saved = decodePutBody(options).records.at(-1);
      return new Response(JSON.stringify({ content: { sha: "pending-sha" } }), { status: 201 });
    }
    return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
  };
  try {
    const response = await worker.fetch(request("/api/businesses/submit", {
      method: "POST",
      token: null,
      payload: validPayload({ id: undefined, lat: 29.5918, lng: 52.5837, postal_code: "7146713711" })
    }), env);
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.match(body.id, /^pending-/);
    assert.equal(saved.id, body.id);
    assert.equal(saved.lat, 29.5918);
    assert.equal(saved.lng, 52.5837);
    assert.equal(saved.postal_code, "7146713711");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
