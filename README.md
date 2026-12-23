# Local Business Directory · فهرست کسب‌وکارهای محلی

**Discover neighborhood businesses in Persian and English. · کسب‌وکارهای محلی را به فارسی و انگلیسی پیدا کنید.**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-live-brightgreen?logo=github)](https://zeitounli.github.io/local-business-directory/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Languages: 2](https://img.shields.io/badge/Languages-2%20(FA%20%7C%20EN)-blue)](#languages)
[![Live Demo](https://img.shields.io/badge/Live-Demo-success)](https://zeitounli.github.io/local-business-directory/)

A bilingual, static directory for discovering neighborhood businesses in Tehran, Isfahan, and Shiraz. Built with HTML, CSS, and JavaScript, it runs on GitHub Pages without a framework, backend, package installation, or third-party runtime service.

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

## Add a business

Add a bilingual record to [`data/businesses.json`](data/businesses.json), following the schema and sourcing guidance in [`CONTRIBUTING.md`](CONTRIBUTING.md). Keep IDs unique and provide accurate business details with permission to publish. Listings and ratings currently in the repository are illustrative examples, not verified recommendations.

## Add a city or category

1. Add the bilingual city/category data to `data/businesses.json`.
2. Add the city's slug, localized label, and neighborhood content—or category's slug and labels—in `scripts/generate-seo-pages.js`.
3. Run the generator and validation commands above, then review the generated guides, homepage/directory links, and sitemap.

## Deploy on GitHub Pages

In repository **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save. The validation workflow runs on pushes and pull requests. If deploying under a different URL, update `siteUrl` in `config.json` and regenerate the static pages and metadata.

## Project structure

```text
.
├── .github/                 # Issue/PR templates and validation workflow
├── config.json              # Site identity, URL, guide year, contact
├── data/businesses.json     # Bilingual business records
├── scripts/                 # SEO page generator and site validator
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

For project questions, use the email address shown on the [contact page](contact.html). That address and the site's other contact details are configured in [`config.json`](config.json).
