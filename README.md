# Local Business Directory

A lightweight, bilingual directory of local businesses in Tehran, built with plain HTML, CSS, and JavaScript. It has no build step, framework, backend, or third-party runtime dependency, and can be hosted directly on GitHub Pages.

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
- `advertise.html`, `about.html`, `contact.html`, `404.html`: informational and support pages.
- Language preference is saved in the browser. Choose FA or EN in the header to switch between Persian RTL and English LTR.
- `data/businesses.json` is the editable sample directory. Each listing has Persian and English content; sample contact details and ratings are illustrative placeholders and must be replaced with verified information before publication.
- City/category guide pages are generated from `data/businesses.json`, `config.json`, and `templates/city-category.html`. Update the data and guide configuration, then run `node scripts/generate-seo-pages.js` to rebuild the guides, sitemap, and browse links.

This is a static demonstration: contact and advertising forms validate locally and do not send or store submissions. Replace the sample listings, contact details, and canonical site URL as appropriate before launch.

## SEO and accessibility

Every page includes localized metadata, semantic landmarks, responsive layouts, and keyboard-friendly controls. Business pages generate `LocalBusiness` JSON-LD at runtime. `robots.txt` and `sitemap.xml` are included; update the sitemap host if deploying to a custom domain.
