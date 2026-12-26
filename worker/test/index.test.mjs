import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const origin = "https://zeitounli.github.io";
const env = { ADMIN_TOKEN: "test-admin-token", GITHUB_TOKEN: "test-github-token" };

function request(path, { method = "GET", payload, rawBody, token = "test-admin-token", requestOrigin = origin } = {}) {
  return new Request(`https://worker.example${path}`, {
    method,
    headers: {
      Origin: requestOrigin,
      ...(payload || rawBody ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(rawBody !== undefined ? { body: rawBody } : payload ? { body: JSON.stringify(payload) } : {})
  });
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
