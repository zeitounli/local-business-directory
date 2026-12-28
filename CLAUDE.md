# CLAUDE.md — local-business-directory

Static site + Cloudflare Worker for an Iran-wide local business directory (31 provinces).
Every page is plain HTML at the repo root, data is JSON under `data/`, the API/worker lives in `worker/`.

## Hard rules

- **No Python.** All tooling/validation scripts must be written in **Java 17** (single-file source launch is fine: `java scripts/ValidateSite.java`).
- Browser code and the Cloudflare Worker stay **JavaScript** (the worker runtime only runs JS).
- Never commit secrets. `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` live in GitHub Actions secrets only.
- Do not publish personal data (national ID, private phone numbers, emails) of anyone.
- Never promise income or profit to listed businesses; only visibility benefits.

## Data model

- `data/businesses.json` — sample/featured records.
- `data/provinces/IR-XX*.json` — one file per province, ~102k OSM-derived records total, loaded lazily.
- Record id shape: `ir-XX-<slug>-node|way|relation-<n>` or `ir-XX-manual-<slug>`.
- `en` block and `fa` block each need non-empty `name`, `category`, `address`, `description`; `fa.category` must equal `en.category`.
- `category` must be one of the allowed categories in the validator.
- `lat` and `lng`: either both numbers inside range, or both absent.

## Checks before every commit

1. Validation passes (Java validator, exit code 0).
2. Generated SEO pages stay in sync (city/category pages + sitemaps).
3. JSON files are valid UTF-8 and unchanged records are not reformatted.

## Workflow

- Small, independent commits: one change per commit, then push.
- After pushing data changes, let the `regenerate SEO pages` workflow run.
