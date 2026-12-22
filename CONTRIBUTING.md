# Contributing

Thanks for helping improve Tehran Local. Contributions should keep the site lightweight, bilingual, accessible, and usable as a static GitHub Pages site.

## Report a bug

Open a GitHub issue using the **Bug report** template. Include the page URL, browser/device, steps to reproduce, expected behavior, and what happened instead. Remove personal information from screenshots and logs.

## Suggest a feature

Use the **Feature request** template. Describe the user need, the proposed behavior, and any impact on Persian/English content, RTL/LTR layout, accessibility, or static hosting. For larger changes, open an issue for discussion before sending a pull request.

## Propose a business listing

Use the **New business listing** issue template or submit a pull request that updates `data/businesses.json`. Include permission to publish the submitted business contact details and verify the information with the business. Do not submit private personal information or unlicensed/copy-pasted descriptions.

Each record uses this schema:

```json
{
  "id": "tehran-example-cafe",
  "phone": "02100000000",
  "rating": 4.5,
  "city": { "fa": "تهران", "en": "Tehran" },
  "fa": {
    "name": "کافه نمونه",
    "category": "کافه",
    "address": "تهران، خیابان نمونه",
    "description": "توضیح کوتاه و بازنویسی‌شده درباره کسب‌وکار.",
    "tags": ["قهوه", "خوراک سبک"]
  },
  "en": {
    "name": "Example Cafe",
    "category": "Café",
    "address": "Example Street, Tehran",
    "description": "A concise, original description of the business.",
    "tags": ["Coffee", "Light bites"]
  }
}
```

Keep IDs unique and URL-friendly. Use city and category values supported by `cityContent` and `categories` in `scripts/generate-seo-pages.js`; update those definitions when introducing a new city or category. Provide accurate, reviewed translations in both language objects. Ratings and phone numbers must be real, public business details with permission to publish; never use illustrative sample ratings as verified claims.

## Generate and validate pages

After changing the data, city/category definitions, or page template, regenerate the static pages and sitemap:

```bash
node scripts/generate-seo-pages.js
```

Check that committed output is current without changing files:

```bash
node scripts/generate-seo-pages.js --check
python3 scripts/validate-site.py
```

The project has no npm dependencies or build step.

## Coding style

- Use plain JavaScript, HTML, CSS, JSON, and Python standard library unless a dependency is discussed and justified first.
- Follow existing formatting and naming; keep changes focused and readable.
- Preserve keyboard access, visible focus, responsive behavior from 320px, and 44px minimum navigation tap targets.
- Keep Persian text right-to-left and use proper Persian characters and ZWNJ where appropriate.
- Escape untrusted content before inserting it into generated HTML. Do not add secrets, API keys, or private business data.
- Update generator outputs whenever their source data or template changes.

## Pull request process

1. Open an issue first for substantial changes; small fixes can go directly to a PR.
2. Branch from `main` and keep the PR focused. Explain the user-facing change and link related issues.
3. Run the generator, `node scripts/generate-seo-pages.js --check`, and `python3 scripts/validate-site.py` as applicable.
4. Review the generated diff, verify both languages and mobile layouts, and replace any temporary content.
5. Complete the pull request checklist. A maintainer may request changes before merging.
