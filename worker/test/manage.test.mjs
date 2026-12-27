import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const origin = "https://zeitounli.github.io";
const baseEnv = { ADMIN_TOKEN: "test-admin-token", GITHUB_TOKEN: "test-github-token", GITHUB_REPO: "zeitounli/local-business-directory", GITHUB_BRANCH: "main" };
const SITE_REPO = "zeitounli/local-business-directory";
const MAILBOX_REPO = "zeitounli/lbd-contact-messages";

// ---- Fake GitHub (Git Data API + private mailbox) ----------------------------
function createFakeGitHub(initialFiles, options = {}) {
  const state = {
    options, files: new Map(), trees: new Map(), blobs: new Map(), commits: new Map(),
    head: "head-0", seq: 0, requests: [], dispatches: [], logWrites: [], patchCount: 0,
    mailboxFiles: new Map(), mailboxPrivate: options.mailboxPrivate !== false,
    emails: []
  };
  const alloc = (prefix) => `${prefix}-${++state.seq}`;
  const putBlob = (text) => { const sha = alloc("blob"); state.blobs.set(sha, text); return sha; };
  const tree0 = new Map();
  for (const [path, text] of Object.entries(initialFiles)) tree0.set(path, putBlob(text));
  state.trees.set("tree-0", tree0);
  state.commits.set("head-0", { tree: "tree-0", parents: [], message: "initial" });
  const refresh = () => {
    const tree = state.trees.get(state.commits.get(state.head).tree);
    state.files = new Map([...tree.entries()].map(([path, sha]) => [path, state.blobs.get(sha)]));
  };
  refresh();
  const commitChanges = (changes, message) => {
    const tree = new Map(state.trees.get(state.commits.get(state.head).tree));
    for (const [path, text] of changes) tree.set(path, putBlob(text));
    const treeSha = alloc("tree"); state.trees.set(treeSha, tree);
    const commitSha = alloc("commit");
    state.commits.set(commitSha, { tree: treeSha, parents: [state.head], message });
    state.head = commitSha;
    refresh();
    return commitSha;
  };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const empty = (status = 204) => new Response(null, { status });

  async function handle(url, method, bodyText) {
    const { pathname, searchParams } = new URL(url);
    const body = bodyText ? JSON.parse(bodyText) : null;
    state.requests.push({ method, pathname, search: url.includes("?") ? url.slice(url.indexOf("?")) : "" });

    // ---- Resend ----
    if (url === "https://api.resend.com/emails") {
      state.emails.push(body);
      if (state.options.failResend) return json({ message: "Resend is down for this test" }, 500);
      return json({ id: `email-${state.emails.length}` }, 200);
    }

    // ---- private mailbox repo ----
    if (pathname === `/repos/${MAILBOX_REPO}`) {
      return json({ full_name: MAILBOX_REPO, private: state.mailboxPrivate });
    }
    if (pathname.startsWith(`/repos/${MAILBOX_REPO}/contents/`)) {
      const path = decodeURIComponent(pathname.slice(`/repos/${MAILBOX_REPO}/contents/`.length));
      if (method === "GET") {
        if (!state.mailboxFiles.has(path)) return json({ message: "Not Found" }, 404);
        return json({ sha: "mail-sha", encoding: "base64", content: Buffer.from(state.mailboxFiles.get(path), "utf8").toString("base64") });
      }
      if (method === "PUT") {
        const text = Buffer.from(body.content, "base64").toString("utf8");
        state.mailboxFiles.set(path, text);
        state.logWrites.push({ path, message: body.message, records: JSON.parse(text) });
        return json({ content: { sha: "mail-sha" } }, 200);
      }
    }

    if (!pathname.startsWith(`/repos/${SITE_REPO}/`)) throw new Error(`unexpected fetch ${method} ${url}`);
    const rest = pathname.slice(`/repos/${SITE_REPO}/`.length);
    if (method === "GET" && rest === "git/ref/heads/main") return json({ object: { sha: state.head } });
    if (method === "GET" && rest.startsWith("git/commits/")) {
      const sha = rest.slice("git/commits/".length);
      const commit = state.commits.get(sha);
      if (!commit) return json({ message: "Not Found" }, 404);
      return json({ sha, tree: { sha: commit.tree }, parents: commit.parents.map((p) => ({ sha: p })) });
    }
    if (method === "GET" && rest.startsWith("git/trees/")) {
      const sha = rest.slice("git/trees/".length);
      const tree = state.trees.get(sha);
      if (!tree) return json({ message: "Not Found" }, 404);
      return json({ sha, truncated: false, tree: [...tree.entries()].map(([path, blobSha]) => ({ path, type: "blob", mode: "100644", sha: blobSha })) });
    }
    if (method === "GET" && rest.startsWith("git/blobs/")) {
      const sha = rest.slice("git/blobs/".length);
      if (!state.blobs.has(sha)) return json({ message: "Not Found" }, 404);
      return json({ sha, encoding: "base64", content: Buffer.from(state.blobs.get(sha), "utf8").toString("base64") });
    }
    if (method === "POST" && rest === "git/blobs") {
      const sha = putBlob(Buffer.from(body.content, "base64").toString("utf8"));
      return json({ sha }, 201);
    }
    if (method === "POST" && rest === "git/trees") {
      const tree = new Map(state.trees.get(body.base_tree));
      for (const entry of body.tree) tree.set(entry.path, entry.sha);
      const sha = alloc("tree"); state.trees.set(sha, tree);
      return json({ sha }, 201);
    }
    if (method === "POST" && rest === "git/commits") {
      const sha = alloc("commit");
      state.commits.set(sha, { tree: body.tree, parents: body.parents, message: body.message });
      return json({ sha }, 201);
    }
    if (method === "PATCH" && rest === "git/refs/heads/main") {
      state.patchCount += 1;
      if (state.options.conflictOnce && state.patchCount === 1) {
        // Simulate a concurrent commit landing right before our update.
        const path = "data/provinces/IR-27.part2.json";
        const records = JSON.parse(state.files.get(path));
        records.push({ id: "ir-27-concurrent-node-9", phone: "", rating: 4.1, city: { fa: "گنبد کاووس", en: "Gonbad-e Qabus" }, fa: { name: "رکورد هم‌زمان", category: "Cafe", address: "x", description: "x", tags: [] }, en: { name: "Concurrent", category: "Cafe", address: "x", description: "x", tags: [] } });
        const indexPath = "data/provinces/index.json";
        const concurrentIndex = JSON.parse(state.files.get(indexPath));
        concurrentIndex.total += 1; concurrentIndex.provinces[0].count += 1;
        commitChanges([[path, `${JSON.stringify(records)}\n`], [indexPath, `${JSON.stringify(concurrentIndex, null, 2)}\n`]], "concurrent change");
        return json({ message: "Update is not a fast forward" }, 422);
      }
      const commit = state.commits.get(body.sha);
      if (!commit || commit.parents[0] !== state.head || body.force) return json({ message: "Update is not a fast forward" }, 422);
      state.head = body.sha; refresh();
      return json({ object: { sha: body.sha } });
    }
    if (method === "POST" && rest === `actions/workflows/regenerate-seo.yml/dispatches`) {
      state.dispatches.push(body);
      return empty(204);
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  }

  return { state, handle, commitChanges };
}

function installFetch(fake) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = typeof input === "string" ? input : input.url;
    return fake.handle(url, options.method || "GET", options.body);
  };
  return () => { globalThis.fetch = original; };
}

// ---- Fixtures ---------------------------------------------------------------
function baseRecords() {
  return {
    part1: [
      { id: "ir-27-oldcafe-node-1", phone: "", rating: 4.4, city: { fa: "گنبد کاووس", en: "Gonbad-e Qabus" }, fa: { name: "کافه قدیمی", category: "Café", address: "گنبد کاووس", description: "کافه قدیمی در گنبد کاووس.", tags: [] }, en: { name: "Old Cafe", category: "Café", address: "Gonbad-e Qabus", description: "Old Cafe in Gonbad-e Qabus.", tags: [] } }
    ],
    part2: [
      { id: "ir-27-tea-node-2", phone: "017-3222 3344", rating: 4.2, postal_code: "4931811111", city: { fa: "آق قلا", en: "Aghghala" }, fa: { name: "چای سرگل", category: "Grocery Store", address: "آق قلا", description: "چای سرگل در آق قلا.", tags: [] }, en: { name: "Sargol Tea", category: "Grocery Store", address: "Aghghala", description: "Sargol Tea in Aghghala.", tags: [] } }
    ]
  };
}

function directFixture(records = baseRecords()) {
  const index = {
    updatedAt: "2026-12-26T00:00:00.000Z",
    total: records.part1.length + records.part2.length,
    provinces: [
      { code: "IR-27", slug: "golestan", fa: "گلستان", en: "Golestan", count: records.part1.length + records.part2.length, file: "IR-27.json", files: ["IR-27.json", "IR-27.part2.json"], cities: ["Aghghala", "Gonbad-e Qabus"] }
    ]
  };
  return {
    "data/provinces/index.json": `${JSON.stringify(index, null, 2)}\n`,
    "data/provinces/IR-27.json": `${JSON.stringify(records.part1, null, 2)}\n`,
    "data/provinces/IR-27.part2.json": `${JSON.stringify(records.part2, null, 2)}\n`,
    "data/businesses.json": "[]\n"
  };
}

function submitPayload(overrides = {}) {
  return {
    city: { fa: "گنبد کاووس", en: "Gonbad-e Qabus" },
    province: "گلستان",
    phone: "0937 090 6942",
    rating: 0,
    postal_code: "4971758766",
    tags: ["تست", "کافه"],
    lat: 37.2593,
    lng: 55.1725,
    fa: { name: "کافه آزمایشی", category: "Café", address: "", description: "", tags: ["تست"] },
    en: { name: "Test Cafe", category: "Café", address: "", description: "", tags: ["تست"] },
    ...overrides
  };
}

function submitRequest(payload, ip = "198.51.100.10") {
  return new Request("https://worker.example/api/businesses/submit", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip, "User-Agent": "test-agent/1.0" },
    body: JSON.stringify(payload)
  });
}

async function submit(payload, env = baseEnv, ip = "198.51.100.10") {
  const response = await worker.fetch(submitRequest(payload, ip), env);
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: response.status, headers: response.headers, body };
}

// ---- Business self-service: owner edit/delete + email-code requests ----------
const manageEnv = (extra = {}) => ({ ...baseEnv, CONTACT_REPO: MAILBOX_REPO, CONTACT_REPO_TOKEN: "mailbox-token", ...extra });

async function call(path, payload, env, ip = "10.0.0.1", headers = {}) {
  const request = new Request(`https://worker.example${path}`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip, "User-Agent": "test-agent/2.0", ...headers },
    body: JSON.stringify(payload)
  });
  const response = await worker.fetch(request, env);
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: response.status, body };
}

const part = (fake, path) => JSON.parse(fake.state.files.get(path));
const manifest = (fake) => JSON.parse(fake.state.files.get("data/provinces/index.json"));

async function publishOne(fake, payload = submitPayload(), ip = "10.1.0.1", env = manageEnv()) {
  const res = await submit(payload, env, ip);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

function storedRecord(fake, id, path = "data/provinces/IR-27.part2.json") {
  return part(fake, path).find((record) => record.id === id);
}

// A syntactically valid token that is not the owner's.
const otherToken = "B".repeat(43);

test("publishing returns a private management link and stores only the token hash", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const first = await publishOne(fake, submitPayload(), "10.1.0.1");
    assert.match(first.manage.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(
      first.manage.url,
      `https://zeitounli.github.io/local-business-directory/manage.html?id=${encodeURIComponent(first.id)}&token=${first.manage.token}`
    );
    // Nothing public (nor the private audit log) ever contains the raw token.
    for (const [path, text] of fake.state.files) {
      assert.ok(!text.includes(first.manage.token), `raw token leaked into ${path}`);
    }
    for (const write of fake.state.logWrites) {
      assert.ok(!JSON.stringify(write).includes(first.manage.token), "raw token leaked into the audit log");
    }
    const record = storedRecord(fake, first.id);
    assert.match(record.ownerHash, /^[0-9a-f]{64}$/);
    assert.equal(JSON.stringify(record.ownerHash) === JSON.stringify(first.manage.token), false);
    assert.equal("token" in record, false);

    // A second listing gets a different token and its own hash.
    const second = await publishOne(fake, submitPayload({
      fa: { name: "کافه دوم", category: "Café", address: "", description: "", tags: [] },
      en: { name: "Second", category: "Café", address: "", description: "", tags: [] },
      phone: "09121110002", postal_code: ""
    }), "10.1.0.2");
    assert.notEqual(second.manage.token, first.manage.token);
    assert.notEqual(storedRecord(fake, second.id).ownerHash, record.ownerHash);
    // The existing record (no token fields before this feature) is untouched.
    assert.equal(JSON.stringify(storedRecord(fake, "ir-27-oldcafe-node-1", "data/provinces/IR-27.json")), JSON.stringify(baseRecords().part1[0]));
  } finally {
    restore();
  }
});

test("owner lookup unlocks the listing only with the exact token", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv();
  try {
    const published = await publishOne(fake, submitPayload(), "10.1.1.1");
    const headBefore = fake.state.head;

    const good = await call("/api/businesses/owner/lookup", { id: published.id, token: published.manage.token }, env, "10.1.1.2");
    assert.equal(good.status, 200, JSON.stringify(good.body));
    assert.equal(good.body.ok, true);
    assert.equal(good.body.business.id, published.id);
    assert.equal(good.body.business.fa.name, "کافه آزمایشی");
    assert.equal(good.body.business.en.name, "Test Cafe");
    assert.equal(good.body.business.phone, "0937 090 6942");
    assert.equal(good.body.business.postal_code, "4971758766");
    assert.equal(good.body.business.lat, 37.2593);
    assert.equal(good.body.business.province.code, "IR-27");
    assert.ok(!JSON.stringify(good.body).includes("ownerHash"), "the hash is not echoed to the page");

    const wrong = await call("/api/businesses/owner/lookup", { id: published.id, token: otherToken }, env, "10.1.1.3");
    assert.equal(wrong.status, 403);
    const malformed = await call("/api/businesses/owner/lookup", { id: published.id, token: "short" }, env, "10.1.1.4");
    assert.equal(malformed.status, 403);
    const osm = await call("/api/businesses/owner/lookup", { id: "ir-27-oldcafe-node-1", token: otherToken }, env, "10.1.1.5");
    assert.equal(osm.status, 403, "an OpenStreetMap record has no owner token");
    const missing = await call("/api/businesses/owner/lookup", { id: "ir-27-does-node-9", token: otherToken }, env, "10.1.1.6");
    assert.equal(missing.status, 404);
    const badId = await call("/api/businesses/owner/lookup", { id: "../../etc", token: otherToken }, env, "10.1.1.7");
    assert.equal(badId.status, 403);
    assert.equal(fake.state.head, headBefore, "lookup never writes");

    // Public lookup (for the "request a change" path on OpenStreetMap listings)
    const pub = await call("/api/businesses/public-lookup", { id: "ir-27-oldcafe-node-1" }, env, "10.1.1.8");
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    assert.equal(pub.body.business.id, "ir-27-oldcafe-node-1");
    assert.equal(pub.body.business.fa.name, "کافه قدیمی");
    assert.equal(pub.body.business.en.name, "Old Cafe");
    assert.equal(pub.body.business.city.fa, "گنبد کاووس");
    assert.equal(pub.body.business.managed, false);
    assert.equal("ownerHash" in pub.body.business, false);
    assert.equal("phone" in pub.body.business, false, "the request form does not need the stored phone");
    const pubOwned = await call("/api/businesses/public-lookup", { id: published.id }, env, "10.1.1.9");
    assert.equal(pubOwned.body.business.managed, true);
    const pubMissing = await call("/api/businesses/public-lookup", { id: "ir-27-does-node-9" }, env, "10.1.1.10");
    assert.equal(pubMissing.status, 404);
    const pubBad = await call("/api/businesses/public-lookup", { id: "nope" }, env, "10.1.11.1");
    assert.equal(pubBad.status, 400);
  } finally {
    restore();
  }
});

test("owner update edits only the allowed fields in one commit and keeps the id and hash", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv();
  try {
    const published = await publishOne(fake, submitPayload(), "10.1.2.1");
    const before = storedRecord(fake, published.id);
    const commitsBefore = fake.state.commits.size;
    const dispatchesBefore = fake.state.dispatches.length;

    const res = await call("/api/businesses/update", {
      id: published.id,
      token: published.manage.token,
      business: {
        fa: { name: "کافه آزمایشی نو", category: "Café", address: "خیابان اصلی، گنبد", description: "", tags: ["تست", "قهوه"] },
        en: { name: "New Test Cafe", category: "Café", address: "Main St", description: "", tags: ["تست", "قهوه"] }
      },
      phone: "0912 111 2233",
      postal_code: "4971758767",
      lat: 37.26,
      lng: 55.17
    }, env, "10.1.2.2");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, "updated");
    assert.equal(res.body.id, published.id);
    assert.equal(res.body.regenerating, true);
    assert.equal(res.body.logged, true);
    assert.equal(res.body.business.fa.name, "کافه آزمایشی نو");
    assert.equal(res.body.business.phone, "0912 111 2233");
    assert.equal(res.body.business.postal_code, "4971758767");
    assert.equal(res.body.business.lat, 37.26);
    assert.deepEqual(res.body.business.fa.tags, ["تست", "قهوه"]);

    const after = storedRecord(fake, published.id);
    assert.equal(after.id, published.id, "id never changes");
    assert.equal(after.ownerHash, before.ownerHash, "owner hash survives editing");
    assert.equal(after.source, "website-form");
    assert.equal(after.submittedAt, before.submittedAt);
    assert.equal(after.rating, before.rating);
    assert.deepEqual(after.city, before.city);
    assert.equal(after.fa.name, "کافه آزمایشی نو");
    assert.equal(after.en.name, "New Test Cafe");
    assert.equal(after.en.address, "Main St");
    assert.equal(after.fa.tags.join("|"), after.en.tags.join("|"), "tags stay identical in both languages");
    assert.equal(after.fa.category, "Café");
    assert.equal(after.en.category, "Café");
    assert.equal(after.fa.description, "کافه آزمایشی نو در گنبد کاووس.", "a blank description falls back to name + city");
    assert.equal(after.phone, "0912 111 2233");
    assert.equal(after.postal_code, "4971758767");
    assert.equal(after.lat, 37.26);
    assert.equal(after.lng, 55.17);
    assert.notEqual(after.updatedAt, before.updatedAt);

    // other records and the other part file are untouched
    assert.deepEqual(part(fake, "data/provinces/IR-27.part2.json")[0], directFixture() && baseRecords().part2[0]);
    assert.equal(fake.state.files.get("data/provinces/IR-27.json"), directFixture()["data/provinces/IR-27.json"]);
    // manifest counts unchanged, total unchanged, updatedAt bumped
    const index = manifest(fake);
    assert.equal(index.total, 3);
    assert.equal(index.provinces[0].count, 3);
    assert.notEqual(index.updatedAt, "2026-12-26T00:00:00.000Z");

    // exactly one commit touching only IR-27.part2.json + index.json
    assert.equal(fake.state.commits.size, commitsBefore + 1);
    const commit = fake.state.commits.get(fake.state.head);
    assert.match(commit.message, /^feat\(directory\): edit business "کافه آزمایشی نو" \(IR-27, ir-27-manual-test-cafe-[0-9a-f]{6}\)$/);
    const tree = fake.state.trees.get(commit.tree);
    assert.equal(tree.size, 4);
    assert.equal(fake.state.dispatches.length, dispatchesBefore + 1);

    // private audit log gets the edit with a rollback copy of the previous record
    const logEntry = fake.state.logWrites.at(-1).records.at(-1);
    assert.equal(logEntry.action, "updated");
    assert.equal(logEntry.via, "owner-token");
    assert.equal(logEntry.id, published.id);
    assert.equal(logEntry.commit, res.body.commit);
    assert.equal(logEntry.record.fa.name, "کافه آزمایشی نو");
    assert.equal(logEntry.previous.fa.name, "کافه آزمایشی");
    assert.ok(!JSON.stringify(logEntry).includes(published.manage.token));

    // saving without changes says so and writes nothing
    const headBefore = fake.state.head;
    const current = storedRecord(fake, published.id);
    const same = await call("/api/businesses/update", {
      id: published.id,
      token: published.manage.token,
      business: {
        fa: { name: current.fa.name, category: current.fa.category, address: current.fa.address, description: current.fa.description, tags: current.fa.tags },
        en: { name: current.en.name, category: current.en.category, address: current.en.address, description: current.en.description, tags: current.en.tags }
      },
      phone: current.phone,
      postal_code: current.postal_code,
      lat: current.lat,
      lng: current.lng
    }, env, "10.1.2.3");
    assert.equal(same.status, 200, JSON.stringify(same.body));
    assert.equal(same.body.status, "unchanged");
    assert.equal(fake.state.head, headBefore);
  } finally {
    restore();
  }
});

test("update rejects wrong tokens, tampered fields and invalid values without writing", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv();
  try {
    const published = await publishOne(fake, submitPayload(), "10.1.3.1");
    const before = storedRecord(fake, published.id);
    const headBefore = fake.state.head;
    const base = { id: published.id, token: published.manage.token };

    const wrong = await call("/api/businesses/update", { ...base, token: otherToken, business: { fa: { name: "تغییر غیرمجاز" } } }, env, "10.1.3.2");
    assert.equal(wrong.status, 403);
    const osm = await call("/api/businesses/update", { id: "ir-27-oldcafe-node-1", token: otherToken, business: { fa: { name: "تغییر غیرمجاز" } } }, env, "10.1.3.3");
    assert.equal(osm.status, 403, "an OpenStreetMap record cannot be claimed with a made-up token");
    const noCreds = await call("/api/businesses/update", { id: published.id, business: { fa: { name: "x" } } }, env, "10.1.3.4");
    assert.equal(noCreds.status, 401);

    let attempts = 0;
    const expectField = async (payload, field, status = 400) => {
      attempts += 1;
      const res = await call("/api/businesses/update", payload, env, `10.1.3.${10 + attempts}`);
      assert.equal(res.status, status, `${field}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.field, field, JSON.stringify(res.body));
    };
    await expectField({ ...base, business: { id: "ir-27-other-node-1", fa: { name: "تغییر" } } }, "id");
    await expectField({ ...base, business: { ownerHash: "0".repeat(64), fa: { name: "تغییر" } } }, "business");
    await expectField({ ...base, business: { source: "osm", fa: { name: "تغییر" } } }, "business");
    await expectField({ ...base, business: { province: "تهران" } }, "province");
    await expectField({ ...base, business: { city: { fa: "تهران", en: "Tehran" } } }, "city");
    await expectField({ ...base, business: { fa: { name: "x" }, en: { name: "Also name" } } }, "name_fa");
    await expectField({ ...base, business: { fa: { name: "تغییر" }, en: { name: "   " } } }, "name_en");
    await expectField({ ...base, business: { fa: { name: "تغییر", category: "Not A Real Category" } } }, "category");
    await expectField({ ...base, business: {}, phone: "12" }, "phone");
    await expectField({ ...base, business: {}, postal_code: "12345" }, "postal_code");
    await expectField({ ...base, business: {}, lat: 37.5 }, "lat");
    await expectField({ ...base, business: {}, lat: 10, lng: 10 }, "lat");
    await expectField({ ...base, business: {}, lat: "abc", lng: 55.1 }, "lat");
    await expectField({ ...base, business: { fa: { name: "تغییر", description: "x".repeat(1501) } } }, "description_fa");
    await expectField({ ...base, business: "not-an-object" }, "business");
    await expectField({ id: "bad id!", token: published.manage.token, business: {} }, "id");

    assert.equal(fake.state.head, headBefore, "no commit was made by any rejected request");
    assert.deepEqual(storedRecord(fake, published.id), before);
  } finally {
    restore();
  }
});

test("owner delete removes the record, fixes manifest counts and the city list, and can be restored from the log", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv();
  try {
    // A listing in a brand-new city, so deleting it must also prune that city.
    const published = await publishOne(fake, submitPayload({
      city: { fa: "بندر گز", en: "Bandar-e Gaz" },
      fa: { name: "نانوایی آزمایشی", category: "Bakery", address: "خیابان اصلی", description: "", tags: [] },
      en: { name: "Test Bakery", category: "Bakery", address: "Main St", description: "", tags: [] }
    }), "10.1.4.1");
    assert.ok(manifest(fake).provinces[0].cities.includes("Bandar-e Gaz"));
    assert.equal(manifest(fake).total, 3);
    assert.equal(manifest(fake).provinces[0].count, 3);

    const wrongToken = await call("/api/businesses/delete", { id: published.id, token: otherToken, confirm: "DELETE" }, env, "10.1.4.2");
    assert.equal(wrongToken.status, 403);
    const noConfirm = await call("/api/businesses/delete", { id: published.id, token: published.manage.token }, env, "10.1.4.3");
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.body.field, "confirm");
    const badConfirm = await call("/api/businesses/delete", { id: published.id, token: published.manage.token, confirm: "yes" }, env, "10.1.4.4");
    assert.equal(badConfirm.status, 400);
    const osm = await call("/api/businesses/delete", { id: "ir-27-tea-node-2", token: otherToken, confirm: "DELETE" }, env, "10.1.4.5");
    assert.equal(osm.status, 403);

    const res = await call("/api/businesses/delete", { id: published.id, token: published.manage.token, confirm: "DELETE" }, env, "10.1.4.6");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, "deleted");
    assert.equal(res.body.name, "نانوایی آزمایشی");
    assert.equal(res.body.logged, true);
    assert.equal(res.body.regenerating, true);
    assert.equal(fake.state.dispatches.length, 2, "publish + delete both dispatch the regeneration workflow");

    assert.equal(storedRecord(fake, published.id), undefined, "the record is really gone from the public data");
    assert.equal(part(fake, "data/provinces/IR-27.part2.json").length, 1);
    assert.equal(fake.state.files.get("data/provinces/IR-27.json"), directFixture()["data/provinces/IR-27.json"]);
    let index = manifest(fake);
    assert.equal(index.total, 2);
    assert.equal(index.provinces[0].count, 2);
    assert.equal(index.provinces[0].count, part(fake, "data/provinces/IR-27.json").length + part(fake, "data/provinces/IR-27.part2.json").length);
    assert.deepEqual(index.provinces[0].cities, ["Aghghala", "Gonbad-e Qabus"], "the city that lost its only listing is pruned");

    const commit = fake.state.commits.get(fake.state.head);
    assert.match(commit.message, /^feat\(directory\): delete business "نانوایی آزمایشی" \(IR-27, ir-27-manual-test-bakery-[0-9a-f]{6}\)$/);
    const logEntry = fake.state.logWrites.at(-1).records.at(-1);
    assert.equal(logEntry.action, "deleted");
    assert.equal(logEntry.via, "owner-token");
    assert.equal(logEntry.id, published.id);
    assert.equal(logEntry.record.id, published.id);
    assert.equal(logEntry.record.fa.name, "نانوایی آزمایشی");
    assert.equal(logEntry.record.ownerHash, published.manage.token ? logEntry.record.ownerHash : "");
    assert.match(logEntry.record.ownerHash, /^[0-9a-f]{64}$/);

    const again = await call("/api/businesses/delete", { id: published.id, token: published.manage.token, confirm: "DELETE" }, env, "10.1.4.7");
    assert.equal(again.status, 404);

    // Restore is admin-only.
    const restoreNoAuth = await call("/api/businesses/restore", { id: published.id }, env, "10.1.4.8");
    assert.equal(restoreNoAuth.status, 401);
    const restoreWrongAuth = await call("/api/businesses/restore", { id: published.id }, env, "10.1.4.9", { Authorization: "Bearer nope" });
    assert.equal(restoreWrongAuth.status, 401);
    const adminHeader = { Authorization: `Bearer ${env.ADMIN_TOKEN}` };
    const restored = await call("/api/businesses/restore", { id: published.id }, env, "10.1.4.10", adminHeader);
    assert.equal(restored.status, 200, JSON.stringify(restored.body));
    assert.equal(restored.body.status, "restored");
    assert.equal(restored.body.logged, true);
    const back = storedRecord(fake, published.id);
    assert.ok(back, "the record is back in the province part");
    assert.equal(back.fa.name, "نانوایی آزمایشی");
    assert.equal(back.ownerHash, logEntry.record.ownerHash);
    index = manifest(fake);
    assert.equal(index.total, 3);
    assert.equal(index.provinces[0].count, 3);
    assert.deepEqual(index.provinces[0].cities, ["Aghghala", "Bandar-e Gaz", "Gonbad-e Qabus"]);
    assert.equal(fake.state.logWrites.at(-1).records.at(-1).action, "restored");
    assert.equal(fake.state.dispatches.length, 3);

    const restoreAgain = await call("/api/businesses/restore", { id: published.id }, env, "10.1.4.11", adminHeader);
    assert.equal(restoreAgain.status, 409);
    const restoreUnknown = await call("/api/businesses/restore", { id: "ir-27-never-deleted-node-3" }, env, "10.1.4.12", adminHeader);
    assert.equal(restoreUnknown.status, 404);

    // The owner link keeps working after a delete + restore.
    const lookup = await call("/api/businesses/owner/lookup", { id: published.id, token: published.manage.token }, env, "10.1.4.13");
    assert.equal(lookup.status, 200, JSON.stringify(lookup.body));
  } finally {
    restore();
  }
});

test("deleting a record in a city that still has other listings keeps the city", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv();
  try {
    const a = await publishOne(fake, submitPayload({ fa: { name: "کافه اول", category: "Café", address: "", description: "", tags: [] }, en: { name: "First", category: "Café", address: "", description: "", tags: [] }, phone: "09120000001", postal_code: "" }), "10.1.5.1");
    const b = await publishOne(fake, submitPayload({ fa: { name: "کافه دوم", category: "Café", address: "", description: "", tags: [] }, en: { name: "Second", category: "Café", address: "", description: "", tags: [] }, phone: "09120000002", postal_code: "" }), "10.1.5.2");
    const res = await call("/api/businesses/delete", { id: a.id, token: a.manage.token, confirm: "DELETE" }, env, "10.1.5.3");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.ok(storedRecord(fake, b.id));
    assert.equal(storedRecord(fake, a.id), undefined);
    assert.deepEqual(manifest(fake).provinces[0].cities, ["Aghghala", "Gonbad-e Qabus"]);
    assert.equal(manifest(fake).total, 3);
    assert.equal(manifest(fake).provinces[0].count, 3);
  } finally {
    restore();
  }
});

test("OpenStreetMap listings can be edited or deleted after confirming an email code", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv({ RESEND_API_KEY: "re_test_key", VERIFY_SECRET: "verify-secret-for-tests" });
  const osmId = "ir-27-oldcafe-node-1";
  const codeOf = (email) => {
    const match = /کد تأیید: (\d{6})/.exec(email.text || "");
    assert.ok(match, `no code in the email: ${JSON.stringify(email)}`);
    return match[1];
  };
  try {
    // 1) Ask for a code. Bad input is rejected before anything is sent.
    const badEmail = await call("/api/businesses/verify/request", { id: osmId, action: "delete", email: "not-an-email" }, env, "10.1.6.1");
    assert.equal(badEmail.status, 400);
    assert.equal(badEmail.body.field, "email");
    const badAction = await call("/api/businesses/verify/request", { id: osmId, action: "rename", email: "owner@example.com" }, env, "10.1.6.2");
    assert.equal(badAction.status, 400);
    const unknown = await call("/api/businesses/verify/request", { id: "ir-27-ghost-node-7", action: "delete", email: "owner@example.com" }, env, "10.1.6.3");
    assert.equal(unknown.status, 404);
    assert.equal(fake.state.emails.length, 0);

    const requested = await call("/api/businesses/verify/request", { id: osmId, action: "delete", email: "Owner@Example.com" }, env, "10.1.6.4");
    assert.equal(requested.status, 200, JSON.stringify(requested.body));
    assert.equal(requested.body.sent, true);
    assert.equal(fake.state.emails.length, 1);
    const email = fake.state.emails[0];
    assert.deepEqual(email.to, ["owner@example.com"]);
    assert.match(email.subject, /کد تأیید حذف کسب‌وکار/);
    const code = codeOf(email);
    assert.ok(email.text.includes(osmId));
    assert.ok(!JSON.stringify(fake.state.files).includes("verify-secret-for-tests"));

    // 2) Wrong code / code from another action / missing credentials are refused.
    const wrongCode = String((Number(code) + 1) % 1000000).padStart(6, "0");
    const wrong = await call("/api/businesses/delete", { id: osmId, email: "owner@example.com", code: wrongCode }, env, "10.1.6.5");
    assert.equal(wrong.status, 403);
    const otherAction = await call("/api/businesses/update", { id: osmId, email: "owner@example.com", code, business: { fa: { name: "کافه قدیم" } } }, env, "10.1.6.6");
    assert.equal(otherAction.status, 403, "a delete code cannot be used for an edit");
    const otherEmail = await call("/api/businesses/delete", { id: osmId, email: "someone@example.com", code }, env, "10.1.6.7");
    assert.equal(otherEmail.status, 403);
    const noCreds = await call("/api/businesses/delete", { id: osmId }, env, "10.1.6.8");
    assert.equal(noCreds.status, 401);
    assert.equal(fake.state.commits.size, 1, "no commit from any rejected request");

    // 3) The verified code deletes the record, logs it privately and emails the admin.
    const deleted = await call("/api/businesses/delete", { id: osmId, email: "owner@example.com", code, note: "این کافه تعطیل شده است." }, env, "10.1.6.9");
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    assert.equal(deleted.body.status, "deleted");
    assert.equal(deleted.body.logged, true);
    assert.equal(deleted.body.notified, true);
    assert.equal(part(fake, "data/provinces/IR-27.json").length, 0);
    const index = manifest(fake);
    assert.equal(index.total, 1);
    assert.equal(index.provinces[0].count, 1);
    assert.deepEqual(index.provinces[0].cities, ["Aghghala"], "Gonbad-e Qabus lost its only listing");
    const entry = fake.state.logWrites.at(-1).records.at(-1);
    assert.equal(entry.action, "deleted");
    assert.equal(entry.via, "email-code");
    assert.equal(entry.email, "owner@example.com");
    assert.equal(entry.note, "این کافه تعطیل شده است.");
    assert.equal(entry.record.id, osmId);

    const notification = fake.state.emails.at(-1);
    assert.deepEqual(notification.to, ["zeitounli@gmail.com"]);
    assert.equal(notification.reply_to, "owner@example.com");
    assert.ok(notification.text.includes(osmId));
    assert.ok(notification.text.includes("owner@example.com"));
    assert.ok(notification.text.includes("این کافه تعطیل شده است."));
    assert.match(notification.subject, /حذف/);

    // 4) The same code does not authorize a second, different change.
    const replay = await call("/api/businesses/update", { id: "ir-27-tea-node-2", email: "owner@example.com", code, business: { fa: { name: "چای سرگل" } } }, env, "10.1.6.10");
    assert.equal(replay.status, 403);
  } finally {
    restore();
  }
});

test("an email-code edit applies the change, keeps the record tokenless and notifies the admin", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = manageEnv({ RESEND_API_KEY: "re_test_key" });
  const osmId = "ir-27-tea-node-2";
  try {
    const requested = await call("/api/businesses/verify/request", { id: osmId, action: "edit", email: "tea@example.com" }, env, "10.1.7.1");
    assert.equal(requested.status, 200, JSON.stringify(requested.body));
    assert.ok(requested.body.expiresInMinutes >= 10);
    const code = /کد تأیید: (\d{6})/.exec(fake.state.emails[0].text)[1];

    const res = await call("/api/businesses/update", {
      id: osmId,
      email: "tea@example.com",
      code,
      note: "شماره تلفن جدید",
      business: {
        fa: { name: "چای سرگل", category: "Grocery Store", address: "آق قلا، خیابان اصلی", description: "", tags: ["چای"] },
        en: { name: "Sargol Tea", category: "Grocery Store", address: "Aghghala, Main St", description: "", tags: ["چای"] }
      },
      phone: "09121112233"
    }, env, "10.1.7.2");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, "updated");
    assert.equal(res.body.notified, true);
    assert.equal(res.body.business.phone, "09121112233");
    assert.equal(res.body.business.fa.address, "آق قلا، خیابان اصلی");
    assert.deepEqual(res.body.business.fa.tags, ["چای"]);

    const record = storedRecord(fake, osmId);
    assert.equal(record.id, osmId);
    assert.equal(record.phone, "09121112233");
    assert.equal(record.ownerHash, undefined, "an email-code edit does not mint an owner token");
    assert.equal(record.postal_code, "4931811111", "untouched fields are preserved");
    assert.ok(record.updatedAt);

    const entry = fake.state.logWrites.at(-1).records.at(-1);
    assert.equal(entry.action, "updated");
    assert.equal(entry.via, "email-code");
    assert.equal(entry.email, "tea@example.com");
    assert.equal(entry.note, "شماره تلفن جدید");
    const notification = fake.state.emails.at(-1);
    assert.deepEqual(notification.to, ["zeitounli@gmail.com"]);
    assert.equal(notification.reply_to, "tea@example.com");
    assert.match(notification.subject, /تغییر اعمال‌شد/);
  } finally {
    restore();
  }
});

test("management endpoints are throttled, and refuse cleanly when the Worker is not configured", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const env = { ...manageEnv(), MANAGE_RATE_LIMIT: "1", MANAGE_CODE_LIMIT: "2", MANAGE_CODE_EMAIL_LIMIT: "2", RESEND_API_KEY: "re_test_key" };
    const published = await publishOne(fake, submitPayload(), "10.1.8.1", env);
    const update = { id: published.id, token: published.manage.token, business: { fa: { name: "کافه آزمایشی" } } };

    // write limit: 1 per IP per window
    const first = await call("/api/businesses/update", update, env, "10.1.8.2");
    assert.equal(first.status, 200, JSON.stringify(first.body));
    const second = await call("/api/businesses/update", update, env, "10.1.8.2");
    assert.equal(second.status, 429);
    const otherIp = await call("/api/businesses/update", { id: published.id, token: published.manage.token, business: {} }, env, "10.1.8.3");
    assert.equal(otherIp.status, 200, JSON.stringify(otherIp.body));

    // code requests: 2 per IP and 2 per (email, action, listing)
    const codeReq = (email, ip) => call("/api/businesses/verify/request", { id: "ir-27-tea-node-2", action: "edit", email }, env, ip);
    assert.equal((await codeReq("a@example.com", "10.1.8.4")).status, 200);
    assert.equal((await codeReq("b@example.com", "10.1.8.4")).status, 200);
    assert.equal((await codeReq("c@example.com", "10.1.8.4")).status, 429, "per-IP code limit");
    assert.equal((await codeReq("c@example.com", "10.1.8.5")).status, 200);
    assert.equal((await codeReq("c@example.com", "10.1.8.6")).status, 200);
    assert.equal((await codeReq("c@example.com", "10.1.8.7")).status, 429, "per-email code limit");

    // a failed email send is reported and writes nothing
    const failFake = createFakeGitHub(directFixture(), { failResend: true });
    const restoreFail = installFetch(failFake);
    try {
      const failed = await call("/api/businesses/verify/request", { id: "ir-27-tea-node-2", action: "edit", email: "d@example.com" }, env, "10.1.8.8");
      assert.equal(failed.status, 502);
      assert.equal(failFake.state.head, "head-0");
    } finally {
      restoreFail();
    }

    // missing server configuration
    const noGithub = { ...env, GITHUB_TOKEN: "" };
    assert.equal((await call("/api/businesses/owner/lookup", { id: published.id, token: published.manage.token }, noGithub, "10.1.8.9")).status, 503);
    assert.equal((await call("/api/businesses/public-lookup", { id: published.id }, noGithub, "10.1.8.14")).status, 503);
    assert.equal((await call("/api/businesses/verify/request", { id: "ir-27-tea-node-2", action: "edit", email: "e@example.com" }, noGithub, "10.1.8.10")).status, 503);
    const noEmail = { ...env, RESEND_API_KEY: "" };
    assert.equal((await call("/api/businesses/verify/request", { id: "ir-27-tea-node-2", action: "edit", email: "e@example.com" }, noEmail, "10.1.8.11")).status, 503);
    const noSecret = { ...env, ADMIN_TOKEN: "", VERIFY_SECRET: "" };
    assert.equal((await call("/api/businesses/verify/request", { id: "ir-27-tea-node-2", action: "edit", email: "e@example.com" }, noSecret, "10.1.8.12")).status, 503);
    const noMailbox = { ...env, CONTACT_REPO: "", CONTACT_REPO_TOKEN: "" };
    assert.equal((await call("/api/businesses/restore", { id: "ir-27-tea-node-2" }, noMailbox, "10.1.8.13", { Authorization: `Bearer ${env.ADMIN_TOKEN}` })).status, 503);
  } finally {
    restore();
  }
});
