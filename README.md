# Tehran Local

**Discover neighborhood businesses in Persian and English. · کسب‌وکارهای محلی را به فارسی و انگلیسی پیدا کنید.**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-ready-brightgreen?logo=github)](https://pages.github.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Languages: 2](https://img.shields.io/badge/Languages-2%20(FA%20%7C%20EN)-blue)](#languages)
[![Live Demo](https://img.shields.io/badge/Live-Demo-success)](https://zeitounli.github.io/local-business-directory/)

An open-source, static local-business directory built with plain HTML, CSS, and JavaScript. No framework, backend, package install, or third-party runtime service is needed.

## Live demo

Browse the site on [GitHub Pages](https://zeitounli.github.io/local-business-directory/).

## Screenshots

Add real screenshots at the paths below. The `screenshots/` directory is intentionally kept image-free until screenshots are captured from the live site.

| View | Screenshot path |
| --- | --- |
| Persian homepage | `screenshots/home-fa.png` |
| English homepage | `screenshots/home-en.png` |
| City and category guide | `screenshots/city-category.png` |

## Features

- **Bilingual FA/EN** interface with consistent RTL/LTR layouts.
- **SEO-first pages:** JSON-LD, hreflang, sitemap, robots.txt, Open Graph, and Twitter Cards.
- **Programmatic SEO:** 12 city × category pages generated from business data.
- **Static and zero-dependency:** ready to publish with GitHub Pages.
- **Configuration:** site name is read at runtime from `config.json`; guide content and generation settings use the same config.
- **Persistent language choice:** the language switcher remembers your selection with `localStorage`.
- **Accessible responsive navigation:** 44px link tap targets and layouts tested from 320px wide.

## Quick start

```bash
git clone https://github.com/zeitounli/local-business-directory.git
cd local-business-directory
# Edit config.json and data/businesses.json
node scripts/generate-seo-pages.js
# Open index.html (serve the folder for fetch), or push to main for GitHub Pages
```

For local development, serve the directory so browser `fetch()` calls work:

```bash
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Languages

The interface and business records support **Persian (فارسی)** and **English**. Choose FA or EN in the header; the site updates its direction and saves the preference in your browser.

## Add or update listings

Edit `data/businesses.json` and follow the bilingual schema in [CONTRIBUTING.md](CONTRIBUTING.md). Add matching city/category entries to `config.json` when expanding guide coverage, then run:

```bash
node scripts/generate-seo-pages.js
```

To check that generated pages and sitemap are current without writing files:

```bash
node scripts/generate-seo-pages.js --check
```

Listings and ratings currently in the repository are illustrative examples, not verified recommendations. Replace them with permissioned, accurate data before publishing.

## GitHub Pages deployment

In repository **Settings → Pages**, select **Deploy from a branch**, choose `main` and `/ (root)`, then save. The site uses relative asset and page links and is configured for this repository's Pages URL; update `config.json` and absolute metadata if deploying to a different domain.

## Contributing

Bug reports, feature ideas, and proposed listings are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the issue templates. Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

## License

MIT. See [LICENSE](LICENSE).
