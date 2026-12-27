# Local Business Directory · فهرست کسب‌وکارهای محلی

**Discover neighborhood businesses in Persian and English. · کسب‌وکارهای محلی را به فارسی و انگلیسی پیدا کنید.**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-live-brightgreen?logo=github)](https://zeitounli.github.io/local-business-directory/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Languages: 2](https://img.shields.io/badge/Languages-2%20(FA%20%7C%20EN)-blue)](#languages)
[![Live Demo](https://img.shields.io/badge/Live-Demo-success)](https://zeitounli.github.io/local-business-directory/)

A bilingual, static directory for discovering neighborhood businesses across ten Iranian cities—Tehran, Isfahan, Shiraz, Mashhad, Tabriz, Karaj, Ahvaz, Qom, Rasht, and Yazd—covering 44 everyday categories. Built with HTML, CSS, and JavaScript, it runs on GitHub Pages without a framework, backend, package installation, or third-party runtime service.

## Live demo

Explore the [live directory](https://zeitounli.github.io/local-business-directory/). The production URL, localized site name, and contact information are maintained in [`config.json`](config.json).

## Screenshots

See [`screenshots/README.md`](screenshots/README.md) for bilingual captions.

![Persian homepage · صفحهٔ اصلی فارسی](screenshots/home-fa.png)

![English homepage · صفحهٔ اصلی انگلیسی](screenshots/home-en.png)

![City/category guide · راهنمای شهر و دسته‌بندی](screenshots/city-category.png)

![City/category guide, alternate view · نمای دیگر راهنمای شهر و دسته‌بندی](screenshots/city-category1.png)

## Features

- **Persian and English:** RTL/LTR layouts with a remembered language preference.
- **Local discovery:** Search and filter businesses by city and category.
- **Search-friendly pages:** Generated city/category guides, sitemap, robots file, JSON-LD, hreflang, Open Graph, and Twitter Cards.
- **Fast indexing:** Pushes to `main` submit every page URL in the sitemap to Bing and Yandex through IndexNow; the verification key is in the repository-root [`indexnow.txt`](indexnow.txt).
- **Map-based submission:** [`advertise.html`](advertise.html) uses Leaflet + OpenStreetMap tiles with province/city recentring, address search and reverse geocoding through Nominatim (queued to ≥1 request/second, honours `Retry-After`, 5-minute cache), a draggable/keyboard-nudgeable marker, editable `lat`/`lng`, and an optional 10-digit `postal_code` field. A keyless 10-digit Iranian postal-code lookup is attempted via OSM and, when it finds nothing, the form explains that full lookup needs a keyed server proxy (`POSTAL_LOOKUP_URL`; keep provider keys such as `GNAF_KEY` as Worker secrets, never in the page).
- **Static and lightweight:** Publish directly with GitHub Pages; no build dependencies or backend.
- **Configurable identity:** Site name, demo URL, guide year, and contact details live in `config.json`.
- **Accessible and responsive:** Keyboard-friendly navigation, visible focus, and mobile layouts.

## Quick start

```bash
git clone https://github.com/zeitounli/local-business-directory.git
cd local-business-directory
python3 -m http.server 8000
```

Open <http://localhost:8000>. Serving the folder is needed because the site loads its JSON configuration and business data with `fetch()`.

To regenerate static guides after editing source data or templates:

```bash
node scripts/generate-seo-pages.js
node scripts/generate-seo-pages.js --check
python3 scripts/validate-site.py
```

The `--check` option verifies generated pages and configured static metadata without writing files.

## Languages

The interface and business records support **Persian (فارسی)** and **English**. Use the language switch in the header; the selection is saved in the browser.

## Province data

Business listings are split by province: `data/provinces/IR-XX.json` (one file per province, or `IR-XX.part2.json`, `IR-XX.part3.json`… for large provinces) plus `data/provinces/index.json`, which lists every province's record count, files and cities for the lazy-loaded directory. `data/search-index.json` is the manifest for the compact cross-province search index; its items live in `data/search-index-N.json` parts. `data/businesses.json` holds only the curated sample listings shown on the homepage.

To fetch or refresh province data from OpenStreetMap (Overpass API), run:

```bash
node scripts/fetch-provinces-osm.mjs --provinces=IR-23,IR-10 --delay=5000
```

Use `--provinces=all` for every province. Existing files are merged and de-duplicated by OSM id: only OSM ids that are not on disk yet are added; existing records — including hand-edited and generated descriptions — are never overwritten.

### Automatic OSM refresh

The **Fetch province businesses (OSM)** workflow (`.github/workflows/fetch-provinces.yml`) also runs on a schedule: **daily at 00:30 UTC = 04:00 Iran time (Asia/Tehran)**. GitHub may start a scheduled run a few minutes, occasionally an hour, late.

Each scheduled run fetches a small rotating batch instead of all 31 provinces, to stay well inside the public Overpass API's fair-use quota:

- `--provinces=auto --batch=5 --delay=5000 --min-interval-hours=12 --tolerant=1`
- It picks the **5 provinces whose last successful fetch is oldest** (never-fetched first), so the whole country is refreshed roughly every **7 days** (31 provinces ÷ 5 per day).
- `data/provinces/fetch-state.json` stores per-province `lastAttempt`, `lastSuccess`, `added`, `total`, `cities` and `status`. A province attempted within the last 12 hours is skipped, so repeated or late runs never hammer the same province. A rate-limited (HTTP 429) or timed-out province is recorded as `failed` without a new `lastSuccess`: the run still succeeds (`--tolerant=1`), the other provinces continue, and that province is first in line again on the next run.
- Queries are spread over several public Overpass mirrors with back-off retries; the script splits a large province into bounding-box tiles on timeout and writes big provinces as part files.
- After fetching, the workflow regenerates the SEO pages, search index and sitemaps, runs `scripts/validate-site.py` and `generate-seo-pages.js --check`, and commits the result (data files, `data/provinces/fetch-state.json`, generated pages) with a message like `chore(osm): auto-fetch +N new records (IR-... , ...)`. It pushes only when something actually changed.
- Because commits made with `GITHUB_TOKEN` do not trigger other workflows, the workflow then dispatches the **Submit sitemap to IndexNow** workflow and requests a **GitHub Pages build** itself (only when new records were added).
- Every run appends a Persian summary (provinces, `+N` new records, totals, failures and duration) to the **OSM auto-fetch log** issue (label `osm-fetch-log`) and to the Actions step summary. The issue is created on the first run.

Limits to keep in mind: Overpass is a shared free service — do not raise the batch far above 5 provinces/day or drop the delay below ~4 s, or mirrors will answer 429 and the run will simply add less. 31 provinces with a 7-day cycle is roughly 4–5 provinces of queries per day, far below the quota. Scheduled runs on GitHub Actions can be delayed (or skipped under load) and are disabled after 60 days without repository activity, which the commits from this workflow keep alive. Repository growth is modest (each run rewrites only its province files and generated pages), but the repository should stay under GitHub's 1 GB soft guidance.

Manual runs are still available from the Actions tab: dispatch the workflow with `provinces` set to a code list (e.g. `IR-23,IR-10`), `all`, or `auto` (rotation), plus optional `batch` and `delay` inputs. Running the script locally with `--provinces=auto --batch=5 --list-only=1` prints which provinces the next scheduled run would pick without calling Overpass.

## Add a business

Add a bilingual record to [`data/businesses.json`](data/businesses.json), following the schema and sourcing guidance in [`CONTRIBUTING.md`](CONTRIBUTING.md). Keep IDs unique and provide accurate business details with permission to publish. Listings and ratings currently in the repository are illustrative examples, not verified recommendations.

## Data Management (Admin)

The bilingual admin UI is available at [`/admin.html`](https://zeitounli.github.io/local-business-directory/admin.html). It submits approved listings to a Cloudflare Worker, which updates `data/businesses.json` through the GitHub Contents API. The admin page is public, so protect write and provider operations with the Worker `ADMIN_TOKEN`; enter that token into the page when managing listings. Do not put the token or any provider key in client-side files.

To deploy the API, install Wrangler, run `npx wrangler login`, and from `worker/` configure the required secrets and deploy:

```sh
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

`GITHUB_TOKEN` must be a fine-grained PAT scoped to this repository with **Contents: Read and write** permission. `ADMIN_TOKEN` should be a separate high-entropy secret; the admin UI sends it in an Authorization header and does not save it. After deploying, set `WORKER_URL` in [`js/admin.js`](js/admin.js) to the Worker `workers.dev` URL and publish that change.

No computer at hand? The **Deploy Worker** workflow ([`.github/workflows/deploy-worker.yml`](.github/workflows/deploy-worker.yml)) runs the Worker tests and `wrangler deploy` on GitHub Actions, so a phone browser can deploy: store `CLOUDFLARE_API_TOKEN` (Cloudflare API token with **Workers Scripts: Edit**) and `CLOUDFLARE_ACCOUNT_ID` as repository secrets under **Settings → Secrets and variables → Actions**, then run **Actions → Deploy Worker → Run workflow**. Pushes that change `worker/**` deploy automatically once those secrets exist. The step-by-step phone guide (plus the Cloudflare dashboard "Edit code" fallback) is in [`worker/README.md`](worker/README.md#deploy-from-a-phone-github-actions-no-computer-needed).

Optional Worker configuration:

- `GITHUB_REPO` and `GITHUB_BRANCH` default to `zeitounli/local-business-directory` and `main`.
- `GOOGLE_PLACES_KEY` enables the admin page's Google Places fetch button.
- `FOURSQUARE_KEY` enables the `/api/businesses/fetch` Foursquare source for API clients.
- `LLM_API_KEY`, `LLM_URL`, and `LLM_MODEL` enable the OpenAI-compatible `/api/businesses/generate-content` endpoint. Generated Persian and English descriptions are returned for review and are not saved automatically.
- `ALLOW_ALL=1` disables the Worker origin restriction for local testing only.

Importing from Google Places or Foursquare returns normalized records for review; only submitting a reviewed record writes it to the repository. See [`worker/README.md`](worker/README.md) for endpoint details and deployment notes.

## Add a city or category

1. Add the bilingual city/category data to `data/businesses.json`.
2. Add the city's slug, localized label, and neighborhood content—or category's slug and labels—in `scripts/generate-seo-pages.js`.
3. Add a city cost factor in `cityCostFactors` and an illustrative price range (explicit override in `priceRanges`, or an entry in `categoryPriceBases`) so the city/category guide can be generated. Categories without any price guide are skipped rather than failing the build.
4. Run the generator and validation commands above, then review the generated guides, homepage/directory links, and sitemap.

## Deploy on GitHub Pages

In repository **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save. The validation workflow runs on pushes and pull requests. If deploying under a different URL, update `siteUrl` in `config.json` and regenerate the static pages and metadata.

## Project structure

```text
.
├── .github/                 # Issue/PR templates and validation workflow
├── config.json              # Site identity, URL, guide year, contact
├── data/businesses.json     # Curated bilingual sample businesses
├── data/provinces/          # One JSON file per province plus index.json
├── data/search-index.json   # Compact cross-province search index
├── worker/                  # Cloudflare Worker API and deployment guide
├── scripts/                 # SEO page generator, OSM fetch script and site validator
├── templates/               # City/category page template
├── screenshots/             # Real homepage and city/category screenshots
├── *.html                   # Static site pages and generated guides
├── css/                     # Site styles
└── js/                      # Directory, language, and SEO behavior
```

## Roadmap

- Replace illustrative listings and ratings with verified business information.
- Expand city and category coverage as sourced bilingual data becomes available.
- Continue improving accessibility and the contributor workflow.

## Contributing

Bug reports, feature ideas, and proposed listings are welcome. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md), then use the repository's issue templates or open a focused pull request.

## License

MIT. See [`LICENSE`](LICENSE).

## Contact

For project questions, use the email address shown on the [contact page](contact.html). That address and the site's other contact details are configured in [`config.json`](config.json). The contact form posts to the Cloudflare Worker at `/api/contact`, which validates the message, appends it to `contact-messages.json` in a separate private repository (configured with the `CONTACT_REPO` variable and the `CONTACT_REPO_TOKEN` secret), and emails a notification through Resend. Messages are never saved in this public repository. Deploy the Worker (`cd worker && npx wrangler deploy`); see [`worker/README.md`](worker/README.md) for the private-mailbox and Resend setup.
