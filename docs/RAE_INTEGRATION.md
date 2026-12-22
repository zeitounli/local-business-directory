# Reverse API Engineer integration guide

This guide describes a compliant workflow for using [Reverse API Engineer (RAE)](https://github.com/kalil0321/reverse-api-engineer) to collect permitted business information, generate clients for **official** location APIs, and research publicly available competitor SEO signals. RAE is not run by this repository's generator or deployment.

## Install

RAE supports Python 3.11+. Install it in an isolated tool environment:

```bash
uv tool install reverse-api-engineer
# Or: python -m pip install reverse-api-engineer
```

For browser-driven manual capture, install the optional extra and its browser:

```bash
uv tool install "reverse-api-engineer[manual]"
playwright install chromium
```

To install RAE's coding-agent skill, use:

```bash
npx skills add kalil0321/reverse-api-engineer
```

Run `reverse-api-engineer` to start a session, then describe one focused task. RAE captures browser network traffic and can generate a client from observed requests; review its output and the source site's terms before using it. It may require a configured model/provider and browser tooling depending on the selected mode.

## Fetch business information from permitted sources

Use public information only when the source's terms, applicable law, and privacy rules permit the intended use. Prefer first-party business websites, an authorized public dataset, or a licensed API. Respect robots.txt and rate limits; do not collect personal data, access restricted areas, evade bot controls, reuse private credentials, or republish copyrighted descriptions without permission. Confirm business details with owners before publishing and record the source and retrieval date for each listing.

Example RAE prompt for an explicitly permitted public directory:

> Review the public directory at [approved directory URL]. Check its terms and robots.txt first. If automated collection is permitted, capture only public business name, category, public business phone, address, city, and the source URL for businesses in [city]. Do not sign in, bypass controls, collect personal profiles, or copy descriptions. Generate a small client and a JSON sample with a retrieval timestamp; stop and report if permission is unclear.

## Generate clients for official location APIs

Use each provider's official developer documentation, API endpoints, authentication method, and current terms. Create provider accounts and API keys through the official console; keep keys in environment variables or a secret manager, never in this repository. Apply quotas, field masks, attribution, retention, and display rules required by the provider. RAE can help make a typed client, but it does not grant API access or change licensing obligations.

Example prompts (replace the documentation URLs with the current official docs):

> Using only Google's official Places API documentation at [Google Places API docs URL], generate a TypeScript client for the documented place search and place details endpoints. Read the API key from `GOOGLE_MAPS_API_KEY`, validate required fields, expose timeout and pagination handling, and include a usage example. Do not inspect or call undocumented Google endpoints.

> Using only the official Foursquare Places API documentation at [Foursquare Places API docs URL], generate a Python client for nearby place search. Read the token from `FOURSQUARE_API_KEY`, handle documented rate limits and errors, and return only fields allowed by the API terms. Do not use private or undocumented endpoints.

> Using only Yelp's official Fusion API documentation at [Yelp Fusion API docs URL], generate a small JavaScript client for business search and business details. Read the API key from `YELP_API_KEY`, include bounded retries for documented transient failures, and describe Yelp attribution and data-use constraints. Do not scrape Yelp pages or call undocumented endpoints.

Before importing results into `data/businesses.json`, normalize them into the repository's bilingual schema, verify that reuse is permitted, translate descriptions with editorial review, and retain source/provenance outside public output where appropriate. Do not treat generated example data or API ratings as independently verified endorsements.

## Competitor SEO research

Keep research to openly accessible pages and lawful, permitted methods. Prefer official sitemaps, public page metadata, and manually reviewed search results; follow site terms, robots.txt, applicable rate limits, and search-engine rules. Do not bypass login, paywalls, CAPTCHAs, or technical restrictions. Record source URLs, dates, and observations; summarize themes rather than copying page text, images, or proprietary data.

Example prompt:

> Compare the public title tags, headings, page types, city/category coverage, and internal-link patterns on these competitor URLs: [URL list]. Use only pages accessible without authentication and permitted public sitemaps. Do not bypass robots.txt, rate limits, or anti-bot controls, and do not copy their prose. Return a dated table of observed SEO patterns, source URLs, and original content opportunities for our Tehran, Isfahan, and Shiraz directory.

## Project integration

The static page generator reads `data/businesses.json`, `config.json`, and `templates/city-category.html`; it does not make network requests or execute RAE. Keep any API client, credentials, data license, source URLs, and refresh automation separate from this static generator. Review a proposed data refresh and generated diff before publishing.
