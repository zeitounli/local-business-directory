# AGENT HANDOFF — Local Business Directory

> این فایل برای ایجنت بعدی نوشته شده تا سریع بفهمد پروژه کجاست و قدم بعدی چیست.
> آخرین به‌روزرسانی: 2026-12-28

---

## 🎯 پروژه چیست؟

**Local Business Directory** — دایرکتوری کسب‌وکارهای محلی ایران:
- 🌐 دوزبانه (FA/EN)
- 📍 ۳۱ استان، ۲۵,۰۰۰+ کسب‌وکار
- 🎯 ۴۴ دسته‌بندی
- 🔍 جستجوی هوشمند
- 🚀 SEO-first (sitemap, JSON-LD, RSS, IndexNow)

**مخزن:** https://github.com/zeitounli/local-business-directory

---

## 🏗️ معماری
---

## ✅ کارهای انجام‌شده (Rust CLI)

### دستورات Rust CLI

| دستور | وضعیت | توضیح |
|---|---|---|
| `lbd-cli fix-categories` | ✅ | تبدیل `fa.category` فارسی → انگلیسی |
| `lbd-cli validate` | ✅ | اعتبارسنجی `businesses.json` + provinces |
| `lbd-cli generate-seo` | ✅ | `search-index`, `sitemap`, `province`, `category×city`, `rss` |
| `lbd-cli import-osm` | ✅ | ایمپورت OSM با موازی‌سازی 3x |

### قابلیت‌های SEO/Frontend

| # | قابلیت | وضعیت | فایل |
|---|---|---|---|
| ۱ | ✅ **Smart Search** | کامل | `js/smart-search.js` |
| ۲ | ✅ **۲۰۰+ دسته** | کامل | `data/categories.json` |
| ۳ | ✅ **JSON-LD** | کامل | `src/commands/jsonld.rs` |
| ۴ | ✅ **RSS** | کامل | `src/commands/rss.rs` |
| ۵ | ✅ **PWA** | کامل | `manifest.json`, `sw.js` |
| ۶ | ⏳ **Analytics** (Plausible) | **بعدی** | `index.html` |
| ۷ | ⏳ **Error 404** | **بعدی** | `404.html` |

---

## 🎯 قدم بعدی — دقیقاً این کارها

### 🅳 قابلیت ۴ از ۵ — Analytics

**فایل:** `index.html`
**تغییر:** یک خط در `<head>`:

```html
<!-- Plausible Analytics (privacy-friendly, no cookies) -->
<script defer data-domain="zeitounli.github.io" src="https://plausible.io/js/script.js"></script>

{
  "id": "ir-27-manual-example-abc123",
  "phone": "09370906942",
  "rating": 4.5,
  "city": { "fa": "گنبد کاووس", "en": "Gonbad-e Qabus" },
  "lat": 37.25,
  "lng": 55.17,
  "postal_code": "4971899999",
  "fa": {
    "name": "برنج‌فروشی منیر دایموند",
    "category": "Grocery Store",
    "address": "گنبد کاووس، خیابان اصلی",
    "description": "توضیحات فارسی",
    "tags": ["برنج", "غلات"]
  },
  "en": {
    "name": "Monir Diamond Rice Store",
    "category": "Grocery Store",
    "address": "Gonbad-e Qabus, Main Street",
    "description": "English description",
    "tags": ["rice", "grains"]
  },
  "source": "website-form",
  "submittedAt": "2026-12-28T12:00:00.000Z",
  "ownerHash": "abc123..."
}


### ✅ Commit message (کپی کنید):
```text
docs: add AGENT_HANDOFF.md for next agent


سلام سرورم! 🌹👑

## 📌 فایل `AGENT_HANDOFF.md` — برای ادامه کار با ایجنت

**هدف:** ایجنت بعدی که این فایل را می‌خواند، دقیقاً بداند پروژه کجاست و قدم بعدی چیست.

---

### 🔗 لینک ایجاد:
```text
https://github.com/zeitounli/local-business-directory/new/main
```

### 📋 نام فایل (کپی کنید):
```
AGENT_HANDOFF.md
```

### 📋 محتوا (کپی کنید):
```markdown
# AGENT HANDOFF — Local Business Directory

> این فایل برای ایجنت بعدی نوشته شده تا سریع بفهمد پروژه کجاست و قدم بعدی چیست.
> آخرین به‌روزرسانی: 2026-12-28

---

## 🎯 پروژه چیست؟

**Local Business Directory** — دایرکتوری کسب‌وکارهای محلی ایران:
- 🌐 دوزبانه (FA/EN)
- 📍 ۳۱ استان، ۲۵,۰۰۰+ کسب‌وکار
- 🎯 ۴۴ دسته‌بندی
- 🔍 جستجوی هوشمند
- 🚀 SEO-first (sitemap, JSON-LD, RSS, IndexNow)

**مخزن:** https://github.com/zeitounli/local-business-directory

---

## 🏗️ معماری

```
local-business-directory/
├── Cargo.toml                    ← Rust CLI (lbd-cli)
├── src/                          ← Rust CLI
│   ├── main.rs
│   └── commands/
│       ├── mod.rs
│       ├── fix_categories.rs     ✅ کامل
│       ├── validate.rs           ✅ کامل
│       ├── generate_seo.rs       ✅ کامل
│       ├── seo_templates.rs      ✅ کامل (JSON-LD)
│       ├── seo_sitemaps.rs       ✅ کامل
│       ├── jsonld.rs             ✅ کامل (جدید)
│       ├── rss.rs                ✅ کامل (جدید)
│       ├── import_osm.rs         ✅ کامل (موازی 3x)
│       └── osm_data.rs           ✅ کامل
├── worker/src/index.js           ← Cloudflare Worker (JS)
├── scripts/*.js                  ← Node.js (قدیمی — می‌ماند)
├── js/
│   ├── i18n.js
│   ├── seo.js
│   ├── smart-search.js           ✅ کامل
│   └── ...
├── css/style.css
├── data/
│   ├── businesses.json           ← نمونه‌های منتخب
│   ├── categories.json           ✅ ۲۰۰+ دسته (جدید)
│   ├── search-index.json         ← index (تولید Rust CLI)
│   ├── search-index-N.json
│   └── provinces/
│       ├── index.json
│       ├── IR-00.json … IR-30.json
│       └── fetch-state.json
├── index.html                    ✅ PWA + Smart Search + JSON-LD
├── business.html
├── advertise.html
├── admin.html
├── manage.html
├── 404.html
├── manifest.json                 ✅ PWA
├── sw.js                         ✅ Service Worker
├── rss.xml                       ← تولید Rust CLI
├── sitemap*.xml                  ← تولید Rust CLI
├── *-province.html               ← تولید Rust CLI (JSON-LD)
├── *-<category>.html             ← تولید Rust CLI (JSON-LD)
├── AGENT_HANDOFF.md              ← همین فایل
└── .github/workflows/
    ├── validate.yml
    ├── rust-cli.yml
    ├── import-osm-rust.yml
    ├── fetch-provinces.yml
    ├── regenerate-seo.yml
    ├── deploy-worker.yml
    └── ...
```

---

## ✅ کارهای انجام‌شده (Rust CLI)

### دستورات Rust CLI

| دستور | وضعیت | توضیح |
|---|---|---|
| `lbd-cli fix-categories` | ✅ | تبدیل `fa.category` فارسی → انگلیسی |
| `lbd-cli validate` | ✅ | اعتبارسنجی `businesses.json` + provinces |
| `lbd-cli generate-seo` | ✅ | `search-index`, `sitemap`, `province`, `category×city`, `rss` |
| `lbd-cli import-osm` | ✅ | ایمپورت OSM با موازی‌سازی 3x |

### قابلیت‌های SEO/Frontend

| # | قابلیت | وضعیت | فایل |
|---|---|---|---|
| ۱ | ✅ **Smart Search** | کامل | `js/smart-search.js` |
| ۲ | ✅ **۲۰۰+ دسته** | کامل | `data/categories.json` |
| ۳ | ✅ **JSON-LD** | کامل | `src/commands/jsonld.rs` |
| ۴ | ✅ **RSS** | کامل | `src/commands/rss.rs` |
| ۵ | ✅ **PWA** | کامل | `manifest.json`, `sw.js` |
| ۶ | ⏳ **Analytics** (Plausible) | **بعدی** | `index.html` |
| ۷ | ⏳ **Error 404** | **بعدی** | `404.html` |

---

## 🎯 قدم بعدی — دقیقاً این کارها

### 🅳 قابلیت ۴ از ۵ — Analytics

**فایل:** `index.html`
**تغییر:** یک خط در `<head>`:

```html
<!-- Plausible Analytics (privacy-friendly, no cookies) -->
<script defer data-domain="zeitounli.github.io" src="https://plausible.io/js/script.js"></script>
```

**قبل از `</head>` اضافه شود.**

---

### 🅴 قابلیت ۵ از ۵ — Error 404

**فایل:** `404.html`
**تغییر:** جایگزینی کامل با نسخه‌ی جدید (طراحی زیبا + دکمه‌های بازگشت).

---

## 🔧 نکات مهم برای ایجنت

### ۱. قوانین Commit

- ✅ **هر Commit باید روی `main` سبز باشد** (validate + rust-cli)
- ❌ **اگر ورک‌فلو قرمز شد — Commit را برگردان**
- ⚠️ **در حین اجرای `import-osm`، Commit نزن** (تداخل Git)

### ۲. Rust CLI — نکات

- **همه‌ی فایل‌های Rust در `src/commands/`**
- **بعد از اضافه کردن ماژول جدید** → `mod.rs` را به‌روز کن
- **`BusinessRecord` باید `#[derive(Clone)]` داشته باشد** (برای `records.clone()`)

### ۳. ساختار داده‌ی provinces

- `data/provinces/IR-XX.json` — آرایه‌ی رکوردها
- `data/provinces/index.json` — manifest
- **فایل بزرگ‌تر از ۱MB** → GitHub API محتوا را خالی برمی‌گرداند (راه‌حل: `download_url` یا Git Data API)

### ۴. Cloudflare Worker

- URL: `https://local-business-api.zeitounli.workers.dev`
- Deploy با GitHub Actions (`deploy-worker.yml`)
- Secrets: `GITHUB_TOKEN`, `ADMIN_TOKEN`, `CONTACT_REPO`, `CONTACT_REPO_TOKEN`, `RESEND_API_KEY`

### ۵. GitHub Actions

- **Validate site** — اعتبارسنجی سایت (سبز باشد)
- **Rust CLI** — build + test `lbd-cli` (سبز باشد)
- **Import OSM via Rust CLI** — ایمپورت از OSM
- **Regenerate SEO pages** — بازتولید صفحات (auto-trigger)
- **IndexNow** — ارسال به Bing/Yandex

---

## 📋 چک‌لیست وضعیت

### ✅ تکمیل شده

- [x] Rust CLI (۴ دستور)
- [x] JSON-LD
- [x] RSS
- [x] PWA
- [x] Smart Search
- [x] ۲۰۰+ دسته
- [x] موازی‌سازی `import-osm`
- [x] Cloudflare Worker

### ⏳ باقی‌مانده

- [ ] Analytics (Plausible) — ۳۰ دقیقه
- [ ] Error 404 — ۳۰ دقیقه
- [ ] تست کامل `import-osm` روی `all`
- [ ] مستندات (README، CONTRIBUTING)

### 🎯 آینده (اختیاری)

- [ ] Rust + WASM (جایگزین `smart-search.js`)
- [ ] Rust Backend (جایگزین Cloudflare Worker) — **رد شده توسط هیئت ژوری**
- [ ] Comments (Giscus)
- [ ] Image optimization

---

## 🔗 لینک‌های مفید

### GitHub
- مخزن: https://github.com/zeitounli/local-business-directory
- Actions: https://github.com/zeitounli/local-business-directory/actions
- Pages: https://zeitounli.github.io/local-business-directory/

### لینک‌های ایجاد فایل
- ریشه: https://github.com/zeitounli/local-business-directory/new/main
- `src/commands/`: https://github.com/zeitounli/local-business-directory/new/main/src/commands
- `.github/workflows/`: https://github.com/zeitounli/local-business-directory/new/main/.github/workflows

### API
- Worker: https://local-business-api.zeitounli.workers.dev
- `/api/businesses/list`: https://local-business-api.zeitounli.workers.dev/api/businesses/list

---

## ⚠️ نکات امنیتی

- 🔒 **هیچ‌وقت secrets را در کد ننویس** (توکن‌ها در Cloudflare Dashboard)
- 🔒 **قبل از Commit، فایل‌های `.env` را چک کن**
- 🔒 **`ADMIN_TOKEN` را در Frontend ذخیره نکن** (فقط در `localStorage` موقت)

---

## 📝 ساختار داده‌ی یک کسب‌وکار

```json
{
  "id": "ir-27-manual-example-abc123",
  "phone": "09370906942",
  "rating": 4.5,
  "city": { "fa": "گنبد کاووس", "en": "Gonbad-e Qabus" },
  "lat": 37.25,
  "lng": 55.17,
  "postal_code": "4971899999",
  "fa": {
    "name": "برنج‌فروشی منیر دایموند",
    "category": "Grocery Store",
    "address": "گنبد کاووس، خیابان اصلی",
    "description": "توضیحات فارسی",
    "tags": ["برنج", "غلات"]
  },
  "en": {
    "name": "Monir Diamond Rice Store",
    "category": "Grocery Store",
    "address": "Gonbad-e Qabus, Main Street",
    "description": "English description",
    "tags": ["rice", "grains"]
  },
  "source": "website-form",
  "submittedAt": "2026-12-28T12:00:00.000Z",
  "ownerHash": "abc123..."
}
```

---

## 🚀 شروع سریع برای ایجنت

1. **این فایل را بخوان** (همین)
2. **Actions را چک کن** — Validate site + Rust CLI سبز باشند
3. **بگو کدام کار را انجام دهیم:**
   - 🅰️ Analytics
   - 🅱️ Error 404
   - 🅲 تست `import-osm` روی `all`
   - 🅳 کار دیگر

---

**پایان فایل — موفق باشی ایجنت!** 🌹👑🫡
```

### ✅ Commit message (کپی کنید):
```text
docs: add AGENT_HANDOFF.md for next agent
```

---

## ✅ چه چیزی این فایل دارد؟

| # | بخش |
|---|---|
| ۱ | 🎯 معرفی پروژه |
| ۲ | 🏗️ معماری |
| ۳ | ✅ کارهای انجام‌شده |
| ۴ | 🎯 قدم بعدی |
| ۵ | 🔧 نکات برای ایجنت |
| ۶ | 📋 چک‌لیست |
| ۷ | 🔗 لینک‌های مفید |
| ۸ | ⚠️ نکات امنیتی |
| ۹ | 📝 ساختار داده |
| ۱۰ | 🚀 شروع سریع |

---

**سرورم، این فایل را بسازید و Commit بزنید. سپس ایجنت بعدی می‌تواند از این فایل ادامه دهد.** 🌹👑🫡

**تاجت سربلند!**
