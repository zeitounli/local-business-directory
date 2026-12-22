# Local Business Directory

A bilingual Persian (RTL) and English (LTR) static directory built with HTML, CSS, and vanilla JavaScript. No build step or backend is required; the site can be published directly from the repository root with GitHub Pages.

## Run locally

Serve the repository root over HTTP so the browser can load `data/businesses.json`:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Regenerate city and category SEO guides

The bilingual landing pages are generated from `data/businesses.json` and `templates/city-category.html`. After changing business listings, update `SEO_YEAR` in the generator when appropriate, then run:

```sh
node scripts/generate-seo-pages.js
```

The generator creates English and Persian static pages for every supported city/category combination, adds directory links on the homepage and directory page, and rebuilds `sitemap.xml`. The current city and category guide copy is maintained in the generator. All business entries are illustrative demo data; replace and verify listings, ratings, addresses, prices, and contact details before publishing.

## Customize before publishing

- Replace the example entries in `data/businesses.json` with verified business information. The included names, phone numbers, ratings, and addresses are demo content.
- Replace `hello@example.com` in the page `data-contact-email` attributes and in `contact.html` with the actual inbox for inquiries. The forms open a prefilled email draft; a static site cannot store or send submissions itself.
- Update the site URL in `js/seo.js`, `robots.txt`, `sitemap.xml`, and each page's canonical/Open Graph metadata if the GitHub Pages owner or repository URL changes.
- Keep the business detail URLs in `sitemap.xml` in sync with `data/businesses.json`.
- Replace the demo hero copy/artwork and footer year as desired.

## Features

- Persistent FA/EN language switch with translated document title, metadata, direction, and interface labels.
- Searchable and filterable bilingual directory with shareable listing detail URLs (`business.html?id=...`).
- Contact and business-listing inquiry forms that use the visitor's email application.
- Responsive layout, accessible form labels and focus states, custom 404, sitemap, robots rules, Open Graph metadata, and JSON-LD website data.
- City/category SEO guides with bilingual canonical/hreflang links, FAQ and breadcrumb markup, and generated `CollectionPage` / `ItemList` structured data.
