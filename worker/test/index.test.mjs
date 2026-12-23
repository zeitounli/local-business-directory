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
      const contents = JSON.parse(options.body);
      const binary = atob(contents.content);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      savedRecord = JSON.parse(new TextDecoder().decode(bytes)).at(-1);
      return new Response(JSON.stringify({ content: { sha: "new-sha" } }), { status: 201 });
    }
    return new Response(JSON.stringify({ sha: "old-sha", encoding: "base64", content: btoa("[]") }));
  };
  try {
    const response = await worker.fetch(request("/api/businesses/add", {
      method: "POST",
      payload: {
        id: "test-business",
        city: { fa: "تهران", en: "Tehran" },
        rating: 4.2,
        tags: ["test"],
        fa: { name: "نمونه", category: "کافه", address: "نشانی" },
        en: { name: "Example", category: "Cafe", address: "Address" }
      }
    }), env);
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true, id: "test-business" });
    assert.equal(savedRecord.id, "test-business");
    assert.deepEqual(savedRecord.fa.tags, ["test"]);
    assert.deepEqual(savedRecord.en.tags, ["test"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
