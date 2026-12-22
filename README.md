# Local Business Directory

A lightweight, bilingual local business directory built with plain HTML, CSS, and JavaScript. It has no build step, framework, backend, or third-party runtime dependency, and can be hosted directly on GitHub Pages.

## Configuration

Edit `config.json` before launch:

```json
{
  "siteName": { "fa": "ویترین محلی", "en": "Local Directory" },
  "contactEmail": "YOUR_REAL_EMAIL@example.com",
  "contactPhone": "+98...",
  "siteUrl": "https://zeitounli.github.io/local-business-directory",
  "defaultCity": "tehran",
  "defaultLang": "fa"
}
```

- `siteName` controls the localized brand name.
- `contactEmail` and `contactPhone` provide the public contact details.
- `siteUrl` is used as the canonical site origin.
- `defaultCity` and `defaultLang` define the default directory context and language.
- Browser language preferences override `defaultLang`.

## Run locally

Open `index.html` in a browser, or serve this folder with any static web server (recommended because browsers may restrict `fetch()` when opening files directly):

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Publish with GitHub Pages

In the repository settings, enable GitHub Pages and deploy from the `main` branch and `/ (root)`. The site uses relative asset and page links, so it also works under the repository path on GitHub Pages.

## Pages and features

- `index.html`: search entry point and featured businesses.
- `businesses.html`: searchable, filterable directory.
- `business.html?id=...`: business profile, contact links, and local-business structured data.
- City/category guides such as `tehran-cafes.html` are generated from the directory data.
- `advertise.html`, `about.html`, `contact.html`, `404.html`: informational and support pages.
- Language preference is saved in the browser. Choose FA or EN in the header to switch between Persian RTL and English LTR.
- `data/businesses.json` is the editable directory. Each listing has Persian and English content. Current directory records, ratings, and 2025 price ranges are illustrative examples, not verified business information or live prices.

## Generate city/category SEO pages

Run the dependency-free Node.js generator from any working directory:

```sh
node scripts/generate-seo-pages.js
```

It reads `config.json`, `data/businesses.json`, and `templates/city-category.html`, generates one root-level page per populated city/category pair, updates the city/category links on the home and directory pages, and rebuilds `sitemap.xml`. Review generated content and verify the business details and price guidance before publishing.

This is a static demonstration: contact and advertising forms validate locally and do not send or store submissions. Replace the sample listings and placeholder contact details before launch.

## SEO and accessibility

Every page includes localized metadata, semantic landmarks, responsive layouts, and keyboard-friendly controls. Business pages generate `LocalBusiness` JSON-LD at runtime. `robots.txt` and `sitemap.xml` are included; update the sitemap host if deploying to a custom domain.
