import fs from "node:fs";

const DATA_PATH = "data/businesses.json";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// --- Multiple API keys (rotation) ---
const GROQ_KEYS = (process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || "")
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);

// --- Multiple models (fallback) ---
const MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b"
];

if (!GROQ_KEYS.length) {
  console.error("No GROQ_API_KEYS or GROQ_API_KEY set.");
  process.exit(1);
}

function needsDescription(business) {
  const fa = String(business.fa?.description || "").trim();
  const en = String(business.en?.description || "").trim();
  return fa.length < 30 || en.length < 30;
}

function buildPrompt(business) {
  return `You are writing concise local-business descriptions in Persian (fa) and English (en).

Business data:
- Name (fa): ${business.fa.name}
- Name (en): ${business.en.name}
- Category (fa): ${business.fa.category}
- Category (en): ${business.en.category}
- City (fa): ${business.city.fa}
- City (en): ${business.city.en}
- Address (fa): ${business.fa.address}
- Address (en): ${business.en.address}

Write TWO short, factual, non-promotional descriptions (each 1-2 sentences, max 200 characters):
- fa: Persian description
- en: English description

Do not invent facts. Do not include contact info or prices. Return ONLY valid JSON:
{"fa": "...", "en": "..."}`;
}

let keyIndex = 0;

function nextKey() {
  const key = GROQ_KEYS[keyIndex];
  keyIndex = (keyIndex + 1) % GROQ_KEYS.length;
  return key;
}

async function callOne(key, model, prompt) {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You write short, factual local-business descriptions in Persian and English. Always return valid JSON with keys fa and en." },
        { role: "user", content: prompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 300
    })
  });

  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content || "";
  const parsed = JSON.parse(content);
  if (typeof parsed.fa !== "string" || typeof parsed.en !== "string") {
    throw new Error("Invalid JSON structure from Groq");
  }
  return {
    fa: parsed.fa.trim().slice(0, 2000),
    en: parsed.en.trim().slice(0, 2000)
  };
}

async function callGroqWithRotation(business) {
  const prompt = buildPrompt(business);
  let lastError = null;

  for (let attempt = 0; attempt < GROQ_KEYS.length * MODELS.length; attempt++) {
    const key = nextKey();
    const model = MODELS[attempt % MODELS.length];
    try {
      return await callOne(key, model, prompt);
    } catch (err) {
      lastError = err;
      if (err.status === 429) {
        await sleep(2000);
      } else {
        await sleep(500);
      }
    }
  }
  throw lastError || new Error("All keys/models failed");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : 20;

  if (!fs.existsSync(DATA_PATH)) {
    console.error("data/businesses.json not found");
    process.exit(1);
  }

  const businesses = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const targets = businesses.filter(needsDescription).slice(0, limit);

  console.log(`Keys: ${GROQ_KEYS.length}, Models: ${MODELS.length}, Targets: ${targets.length}`);

  let updated = 0;
  let failed = 0;

  for (const business of targets) {
    try {
      console.log(`Processing ${business.id} (${business.fa.name})...`);
      const result = await callGroqWithRotation(business);
      if (!dryRun) {
        business.fa.description = result.fa;
        business.en.description = result.en;
      }
      updated++;
      await sleep(1500);
    } catch (err) {
      console.error(`Failed for ${business.id}: ${err.message}`);
      failed++;
      await sleep(3000);
    }
  }

  console.log(`Done: ${updated} updated, ${failed} failed.`);
  if (dryRun || updated === 0) return;

  fs.writeFileSync(DATA_PATH, JSON.stringify(businesses, null, 2) + "\n", "utf8");
  console.log(`Wrote ${DATA_PATH}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
