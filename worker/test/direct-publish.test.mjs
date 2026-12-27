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
    mailboxFiles: new Map(), mailboxPrivate: options.mailboxPrivate !== false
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

// ---- Tests ------------------------------------------------------------------
test("direct publish appends the record to the last province part and updates the manifest in one commit", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload());
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.match(body.id, /^ir-27-manual-test-cafe-[0-9a-f]{6}$/);
    assert.equal(body.name, "کافه آزمایشی");
    assert.deepEqual(body.city, { fa: "گنبد کاووس", en: "Gonbad-e Qabus" });
    assert.equal(body.province.code, "IR-27");
    assert.equal(body.url, `https://zeitounli.github.io/local-business-directory/business.html?id=${body.id}`);
    assert.equal(body.logged, false, "audit log is skipped when CONTACT_REPO is not configured");
    assert.equal(body.regenerating, true);

    // first part untouched, record appended to last part
    const original = directFixture();
    assert.equal(fake.state.files.get("data/provinces/IR-27.json"), original["data/provinces/IR-27.json"]);
    const part2 = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json"));
    assert.equal(part2.length, 2);
    const record = part2[1];
    assert.equal(record.id, body.id);
    assert.equal(record.phone, "0937 090 6942");
    assert.equal(record.postal_code, "4971758766");
    assert.equal(record.lat, 37.2593);
    assert.equal(record.lng, 55.1725);
    assert.deepEqual(record.city, { fa: "گنبد کاووس", en: "Gonbad-e Qabus" });
    assert.equal(record.fa.category, "Café");
    assert.equal(record.en.category, "Café");
    assert.equal(record.fa.address, "گنبد کاووس", "blank address falls back to the city");
    assert.match(record.fa.description, /کافه آزمایشی در گنبد کاووس/);
    assert.match(record.en.description, /Test Cafe in Gonbad-e Qabus/);
    assert.deepEqual(record.fa.tags, ["تست", "کافه"]);
    assert.equal(record.source, "website-form");
    assert.ok(!Number.isNaN(Date.parse(record.submittedAt)));
    assert.ok(record.rating >= 3.8 && record.rating <= 4.8, "rating is deterministic and non-zero");
    assert.ok(!("website" in record));

    // manifest: count/total +1, city list unchanged, files untouched
    const index = JSON.parse(fake.state.files.get("data/provinces/index.json"));
    assert.equal(index.total, 3);
    assert.equal(index.provinces[0].count, 3);
    assert.deepEqual(index.provinces[0].files, ["IR-27.json", "IR-27.part2.json"]);
    assert.deepEqual(index.provinces[0].cities, ["Aghghala", "Gonbad-e Qabus"]);
    assert.notEqual(index.updatedAt, "2026-12-26T00:00:00.000Z");

    // exactly one new commit has our two files and our message
    const commit = fake.state.commits.get(fake.state.head);
    assert.equal(commit.parents[0], "head-0");
    assert.match(commit.message, /publish website submission "کافه آزمایشی" \(IR-27, Gonbad-e Qabus\)/);
    const tree = fake.state.trees.get(commit.tree);
    assert.equal(tree.size, 4, "only the province part and index.json change");

    // regeneration workflow dispatched once on main
    assert.deepEqual(fake.state.dispatches, [{ ref: "main" }]);
  } finally {
    restore();
  }
});

test("canonical city spelling and aliases are resolved before storing", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload({
      city: { fa: "گنبدکاووس", en: "Gonbad-e Kavus" },
      province: "golestan",
      fa: { name: "کافه دوم", category: "کافه", address: "", description: "", tags: [] },
      en: { name: "Second Cafe", category: "Fast Food", address: "", description: "", tags: [] }
    }), baseEnv, "198.51.100.11");
    assert.equal(status, 201, JSON.stringify(body));
    assert.deepEqual(body.city, { fa: "گنبد کاووس", en: "Gonbad-e Qabus" }, "existing province spelling wins");
    const record = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json")).at(-1);
    assert.equal(record.fa.category, "Restaurant");
    assert.equal(record.en.category, "Restaurant");
    assert.equal(record.fa.name, "کافه دوم");
    const index = JSON.parse(fake.state.files.get("data/provinces/index.json"));
    assert.deepEqual(index.provinces[0].cities, ["Aghghala", "Gonbad-e Qabus"]);
  } finally {
    restore();
  }
});

test("a new city is added to the province manifest (sorted) and stored exactly as typed", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload({
      city: { fa: "بندر گز", en: "Bandar-e Gaz" },
      phone: "",
      postal_code: "",
      lat: null,
      lng: null
    }), baseEnv, "198.51.100.12");
    assert.equal(status, 201, JSON.stringify(body));
    const index = JSON.parse(fake.state.files.get("data/provinces/index.json"));
    assert.deepEqual(index.provinces[0].cities, ["Aghghala", "Bandar-e Gaz", "Gonbad-e Qabus"]);
    assert.equal(index.provinces[0].count, 3);
    const record = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json")).at(-1);
    assert.deepEqual(record.city, { fa: "بندر گز", en: "Bandar-e Gaz" });
    assert.equal(record.phone, "");
    assert.ok(!("lat" in record) && !("lng" in record) && !("postal_code" in record));
  } finally {
    restore();
  }
});

test("duplicate name+city, phone or postal code is rejected with 409 and writes nothing", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    // same name (different spacing/Yeh form) in the same city
    const byName = await submit(submitPayload({
      fa: { name: "کافه  قديمی", category: "Café", address: "", description: "", tags: [] },
      en: { name: "Other", category: "Café", address: "", description: "", tags: [] },
      phone: "",
      postal_code: ""
    }), baseEnv, "198.51.100.13");
    assert.equal(byName.status, 409, JSON.stringify(byName.body));
    assert.equal(byName.body.existingId, "ir-27-oldcafe-node-1");
    assert.equal(byName.body.field, "duplicate");

    // same phone in another city / name (stored as 017-3222 3344)
    const byPhone = await submit(submitPayload({ phone: "+98 173 222 3344" }), baseEnv, "198.51.100.14");
    assert.equal(byPhone.status, 409, JSON.stringify(byPhone.body));
    assert.equal(byPhone.body.existingId, "ir-27-tea-node-2");

    // same postal code
    const byPostal = await submit(submitPayload({ phone: "", postal_code: "4931811111" }), baseEnv, "198.51.100.15");
    assert.equal(byPostal.status, 409, JSON.stringify(byPostal.body));
    assert.equal(byPostal.body.existingId, "ir-27-tea-node-2");

    assert.equal(fake.state.patchCount, 0, "no commit is attempted for duplicates");
    assert.equal(fake.state.head, "head-0");
  } finally {
    restore();
  }
});

test("same name in a different city is allowed and the Persian name is checked too", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const other = await submit(submitPayload({
      name: undefined,
      city: { fa: "آق قلا", en: "Aghghala" },
      fa: { name: "کافه قدیمی", category: "Café", address: "", description: "", tags: [] },
      en: { name: "Old Cafe", category: "Café", address: "", description: "", tags: [] },
      phone: "",
      postal_code: ""
    }), baseEnv, "198.51.100.16");
    assert.equal(other.status, 201, JSON.stringify(other.body));
    const record = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json")).at(-1);
    assert.deepEqual(record.city, { fa: "آق قلا", en: "Aghghala" });
  } finally {
    restore();
  }
});

test("invalid submissions are rejected with 400 before GitHub is called", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  let ip = 30;
  const nextIp = () => `198.51.100.${ip++}`;
  try {
    const cases = [
      [{ fa: { name: "تست", category: "Made Up", address: "", description: "", tags: [] }, en: { name: "Test", category: "Made Up", address: "", description: "", tags: [] } }, "category"],
      [{ fa: { name: "تست", category: "", address: "", description: "", tags: [] }, en: { name: "Test", category: "", address: "", description: "", tags: [] } }, "category"],
      [{ city: { fa: "Tehran", en: "Tehran" } }, "city_fa"],
      [{ city: { fa: "گنبد کاووس", en: "گنبد" } }, "city_en"],
      [{ province: "" }, "province"],
      [{ fa: { name: "تست", category: "Café", address: "", description: "ت".repeat(1501), tags: [] } }, "description_fa"],
      [{ fa: { name: "تست", category: "Café", address: "آ".repeat(301), description: "", tags: [] } }, "address_fa"],
      [{ fa: { name: "تست", category: "Café", address: "", description: "", tags: [] }, en: { name: "Test", category: "Café", address: "", description: "", tags: [] }, phone: "abc" }, "phone"],
      [{ postal_code: "12345" }, "postal_code"],
      [{ lat: 37.2, lng: null }, "lat"],
      [{ lat: 10, lng: 55 }, "lat"],
      [{ lat: 35.7, lng: 51.4, tags: "not-a-list" }, "tags"]
    ];
    for (const [overrides, field] of cases) {
      const payload = submitPayload(overrides);
      const { status, body } = await submit(payload, baseEnv, nextIp());
      assert.equal(status, 400, `${field}: ${JSON.stringify(body)}`);
      assert.equal(body.field, field);
      assert.ok(body.error && typeof body.error === "string");
    }
    assert.equal(fake.state.requests.filter((r) => r.method !== "GET" || r.pathname.includes("git/")).length, 0, "GitHub must not be called for invalid payloads");
    assert.equal(fake.state.head, "head-0");
  } finally {
    restore();
  }
});

test("honeypot field gives a fake success and never touches GitHub", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit({ ...submitPayload(), website: "https://spam.example" }, baseEnv, "198.51.100.17");
    assert.equal(status, 201);
    assert.deepEqual(body, { ok: true });
    assert.equal(fake.state.requests.length, 0);
  } finally {
    restore();
  }
});

test("per-IP rate limit allows SUBMIT_RATE_LIMIT submissions per window", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = { ...baseEnv, SUBMIT_RATE_LIMIT: "2" };
  try {
    const first = await submit(submitPayload(), env, "198.51.100.20");
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const second = await submit(submitPayload({
      fa: { name: "کافه دوم", category: "Café", address: "", description: "", tags: [] },
      en: { name: "Second", category: "Café", address: "", description: "", tags: [] },
      phone: "09121112233",
      postal_code: ""
    }), env, "198.51.100.20");
    assert.equal(second.status, 201, JSON.stringify(second.body));
    const third = await submit(submitPayload({ phone: "09121112244", postal_code: "", fa: { name: "کافه سوم", category: "Café", address: "", description: "", tags: [] }, en: { name: "Third", category: "Café", address: "", description: "", tags: [] } }), env, "198.51.100.20");
    assert.equal(third.status, 429);
    assert.match(third.body.error, /زیاد/);
    assert.equal(third.headers.get("Retry-After"), "600");
    // another IP still gets through
    const otherIp = await submit(submitPayload({ phone: "09121112244", postal_code: "", fa: { name: "کافه چهارم", category: "Café", address: "", description: "", tags: [] }, en: { name: "Fourth", category: "Café", address: "", description: "", tags: [] } }), env, "198.51.100.21");
    assert.equal(otherIp.status, 201, JSON.stringify(otherIp.body));
  } finally {
    restore();
  }
});

test("submitting without a configured GitHub token returns 503", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status } = await submit(submitPayload(), { GITHUB_REPO: SITE_REPO }, "198.51.100.22");
    assert.equal(status, 503);
    assert.equal(fake.state.requests.length, 0);
  } finally {
    restore();
  }
});

test("an unknown province is rejected with 400", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload({ province: "تهران", city: { fa: "تهران", en: "Tehran" } }), baseEnv, "198.51.100.23");
    assert.equal(status, 400, JSON.stringify(body));
    assert.equal(body.field, "province");
    assert.equal(fake.state.patchCount, 0);
  } finally {
    restore();
  }
});

test("a concurrent commit (422 on ref update) is retried against fresh data", async () => {
  const fake = createFakeGitHub(directFixture(), { conflictOnce: true });
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload(), baseEnv, "198.51.100.24");
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(fake.state.patchCount, 2);
    const part2 = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json"));
    assert.equal(part2.length, 3, "concurrent record + submitted record both kept");
    assert.deepEqual(part2.map((r) => r.id), ["ir-27-tea-node-2", "ir-27-concurrent-node-9", body.id]);
    const index = JSON.parse(fake.state.files.get("data/provinces/index.json"));
    assert.equal(index.total, 4);
    assert.equal(index.provinces[0].count, 4);
    const commit = fake.state.commits.get(fake.state.head);
    assert.match(commit.message, /publish website submission/);
    assert.equal(fake.state.dispatches.length, 1, "workflow dispatched once after the successful retry");
  } finally {
    restore();
  }
});

test("audit log is appended to the private repo and a failed log never blocks publishing", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  const env = { ...baseEnv, CONTACT_REPO: MAILBOX_REPO, CONTACT_REPO_TOKEN: "mailbox-token" };
  try {
    const { status, body } = await submit(submitPayload(), env, "198.51.100.25");
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.logged, true);
    assert.equal(fake.state.logWrites.length, 1);
    const write = fake.state.logWrites[0];
    assert.equal(write.path, "business-submissions-log.json");
    assert.equal(write.records.length, 1);
    assert.equal(write.records[0].id, body.id);
    assert.equal(write.records[0].action, "published");
    assert.equal(write.records[0].commit, body.commit);
    assert.equal(write.records[0].record.fa.name, "کافه آزمایشی");
    assert.equal(write.records[0].ip, "198.51.100.25");

    // second submission appends after the first log entry
    const second = await submit(submitPayload({
      fa: { name: "کافه دوم", category: "Café", address: "", description: "", tags: [] },
      en: { name: "Second", category: "Café", address: "", description: "", tags: [] },
      phone: "09121112255", postal_code: ""
    }), env, "198.51.100.26");
    assert.equal(second.status, 201, JSON.stringify(second.body));
    assert.equal(fake.state.logWrites.length, 2);
    assert.equal(fake.state.logWrites[1].records.length, 2);
  } finally {
    restore();
  }

  // public mailbox repo → worker refuses to log, but the submission still publishes
  const fake2 = createFakeGitHub(directFixture(), { mailboxPrivate: false });
  const restore2 = installFetch(fake2);
  try {
    const { status, body } = await submit(submitPayload(), env, "198.51.100.27");
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.logged, false);
    assert.equal(fake2.state.logWrites.length, 0);
    assert.equal(fake2.state.head.startsWith("commit-"), true);
  } finally {
    restore2();
  }
});

test("the published part file stays valid for the site validators (ids, manifest counts, city set)", async () => {
  const fake = createFakeGitHub(directFixture());
  const restore = installFetch(fake);
  try {
    const { status, body } = await submit(submitPayload({
      city: { fa: "بندر گز", en: "Bandar-e Gaz" },
      fa: { name: "نانوایی آزمایشی", category: "Bakery", address: "خیابان اصلی", description: "", tags: [] },
      en: { name: "Test Bakery", category: "Bakery", address: "Main St", description: "", tags: [] }
    }), baseEnv, "198.51.100.28");
    assert.equal(status, 201, JSON.stringify(body));
    const records = JSON.parse(fake.state.files.get("data/provinces/IR-27.part2.json"));
    const record = records.at(-1);
    for (const item of records) {
      assert.match(item.id, /^ir-27-(manual-[a-z0-9]+(?:-[a-z0-9]+)*|[a-z0-9-]*-(?:node|way|relation)-\d+)$/);
      assert.equal(item.fa.category, item.en.category, "category is identical in both languages");
      assert.ok(item.fa.name && item.en.name && item.fa.address && item.en.address && item.fa.description && item.en.description);
      assert.ok(Number.isFinite(item.rating) && item.rating >= 1 && item.rating <= 5);
    }
    const index = JSON.parse(fake.state.files.get("data/provinces/index.json"));
    const province = index.provinces[0];
    assert.equal(index.total, province.count);
    assert.equal(province.count, records.length + JSON.parse(fake.state.files.get("data/provinces/IR-27.json")).length);
    assert.deepEqual([...province.cities].sort(), [...new Set([...records, ...JSON.parse(fake.state.files.get("data/provinces/IR-27.json"))].map((item) => item.city.en))].sort());
  } finally {
    restore();
  }
});
