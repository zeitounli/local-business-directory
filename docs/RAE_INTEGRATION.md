# Reverse API Engineer integration notes

[Reverse API Engineer (RAE)](https://github.com/kalil0321/reverse-api-engineer) captures browser network traffic and uses an AI coding backend to generate typed clients for observed APIs. It is an optional research and data-ingestion aid, not a runtime dependency of this static site. RAE is **not run by the site's page generator or build**.

## Install RAE

The upstream project currently documents Python 3.11+ and these installation options:

```sh
uv tool install reverse-api-engineer
# or
pip install reverse-api-engineer
```

For RAE's manual Playwright browser mode, use its optional extra and install Chromium:

```sh
uv tool install "reverse-api-engineer[manual]"
playwright install chromium
```

To install the upstream agent skill for a supported coding agent:

```sh
npx skills add kalil0321/reverse-api-engineer
```

After installation, start the interactive CLI with `reverse-api-engineer`. RAE's agent mode may require a configured model/provider and browser tooling; consult the upstream README for current setup, supported providers, and platform requirements.

## Collect data from public, lawful sources

Use sources whose terms permit the intended access and reuse: for example, an official city/open-data portal, a public business registry with an API license, or a business's own published contact page. Check the source's terms, attribution requirements, retention rules, robots guidance, and rate limits first. Do not bypass login controls, CAPTCHAs, paywalls, rate limits, or other access restrictions. Prefer documented APIs and bulk/open datasets over scraping pages.

Example RAE prompt:

> Inspect this public city open-data API documentation and generate a small Python client that retrieves business name, category, address, city, phone, source URL, and last-updated timestamp for records where the license allows reuse. Respect documented pagination and rate limits. Do not access private endpoints or bypass restrictions. Save the client and a sample response separately; do not write to this repository's production data file.

Review the generated client and source terms manually. Normalize and validate records against the bilingual schema in `data/businesses.json`, obtain accurate Persian translations, deduplicate listings, and retain source/provenance details during editorial review. Do not publish ratings, opening hours, phone numbers, or prices unless they are supported and current.

## Official Google Places, Foursquare, and Yelp APIs

Use each provider's official developer documentation and approved API product. RAE can help generate a client from documented endpoints or from traffic captured while using an account and API key that you are authorized to use. API access, caching, display, attribution, and retention rules differ by provider and may prohibit storing or republishing some fields; check current terms before collecting or displaying data.

Example prompts:

> Using the official Google Places API documentation and the API key supplied through an environment variable, generate a minimal TypeScript client for a text search limited to [city] and [category]. Include pagination only when allowed, document the field mask and billing implications, and return source IDs and attribution metadata. Do not place credentials in source files or call undocumented endpoints.

> Generate a small client for the official Foursquare Places API using its published search endpoint. Read the credential from an environment variable, request only fields allowed for display and storage, obey the documented quota, and produce a sample normalized record without committing or printing the API key.

> Generate a client for Yelp's official Fusion API from its current documentation. Use an environment-provided key, implement the documented business search for [city] and [category], and note attribution, rate limits, and any restrictions on caching or republishing returned fields.

Never expose provider credentials in browser JavaScript, `config.json`, generated static HTML, or committed examples. If a provider requires a protected key, call it through a server-side integration; this repository currently has no backend.

## Competitor SEO research

Limit research to public pages and permitted API access. Compare observable SEO elements such as page titles, descriptions, headings, canonical URLs, structured-data types, city/category landing-page coverage, and internal-link patterns. Record the page URL and observation date, summarize patterns rather than copying text, images, listings, or proprietary datasets, and respect applicable site terms and crawl limits.

Example RAE prompt:

> For these publicly accessible competitor URLs, inspect only pages I am permitted to access and summarize title tags, meta descriptions, H1/H2 topics, canonical URLs, JSON-LD types, and internal city/category links. Do not sign in, evade bot protections, or reproduce their page copy. Save a concise comparison table with source URLs and today's observation date, then suggest original content opportunities for our Tehran, Isfahan, and Shiraz guides.

Treat generated research as a lead for human review, not as verified business data or legal advice. Keep research artifacts separate from `data/businesses.json` until each record and reuse right has been checked.
