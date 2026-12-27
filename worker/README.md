# Cloudflare Worker API

This Worker backs the static site's admin page, the public advertise form (direct publishing, no manual review queue), and the contact form. It reads and updates `data/businesses.json` through the GitHub Contents API. Large files (over 1 MB, where the Contents API omits `content`) are read through the Git Data API using the file's blob SHA, so a cached raw URL can never be committed back over newer data. Contact-form messages are stored in a separate **private** GitHub repository, never in this public repository. Keep all API tokens in Cloudflare secrets; never add them to this repository or the browser.

## Deploy

1. Install Wrangler using Cloudflare's official instructions and authenticate with `npx wrangler login`.
2. From this directory, set the GitHub and admin tokens:

   ```sh
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put ADMIN_TOKEN
   ```

   Use a fine-grained personal access token limited to `zeitounli/local-business-directory` with **Contents: Read and write** permission. Add **Actions: Read and write** as well so public submissions can dispatch the `regenerate-seo.yml` workflow right after committing; without it the commit still succeeds and the site picks it up on the workflow's next scheduled run.
   `ADMIN_TOKEN` should be a separate high-entropy secret. The admin page asks for it and sends it as a bearer token; it is never stored in the public site.
3. Set up the private contact mailbox repository:

   - Create a separate **private** GitHub repository for contact-form messages (for example `zeitounli/lbd-contact-messages`).
   - Create a second fine-grained personal access token limited to that repository with **Contents: Read and write** (repository metadata read is included by default and is used to verify the repository is private).
   - Store it as a Worker secret:

     ```sh
     npx wrangler secret put CONTACT_REPO_TOKEN
     ```

   - Set `CONTACT_REPO` to `owner/name` of the private repository in [`wrangler.toml`](wrangler.toml) (already `zeitounli/lbd-contact-messages`; change it if you pick another name). `CONTACT_REPO_BRANCH` is optional and defaults to `main`.

   The Worker appends messages to `contact-messages.json` in that repository. It refuses to write when the repository is missing, is not private, or the token lacks access, and it never falls back to the public site repository. Until `CONTACT_REPO` and `CONTACT_REPO_TOKEN` are both configured, messages are only emailed and a clear `[Contact storage]` error is logged; make sure `RESEND_API_KEY` is configured while the mailbox is not ready.
4. For contact-form email notifications, set the Resend API key as a secret:

   ```sh
   npx wrangler secret put RESEND_API_KEY
   ```

   Create the key in the [Resend dashboard](https://resend.com/api-keys) (Sending access is enough) and paste it only into the Wrangler prompt or Cloudflare dashboard, never into this repository, a commit, or chat. Without `RESEND_API_KEY` the contact form still stores messages in the private mailbox; only the email is skipped. To set it without Wrangler, open **Cloudflare dashboard → Workers & Pages → local-business-api → Settings → Variables and Secrets → Add** and add a secret named `RESEND_API_KEY`.

   The notification is sent to `CONTACT_TO_EMAIL` (default `zeitounli@gmail.com`) from `CONTACT_FROM_EMAIL` (default `onboarding@resend.dev`) and uses the sender's email as `Reply-To`. Both are plain variables in `wrangler.toml`; after verifying a domain in Resend, change `CONTACT_FROM_EMAIL` to an address on that domain so mail can reach recipients other than the Resend account owner.
5. Optionally set provider secrets:

   ```sh
   npx wrangler secret put GOOGLE_PLACES_KEY
   npx wrangler secret put FOURSQUARE_KEY
   npx wrangler secret put LLM_API_KEY
   ```

   For an OpenAI-compatible LLM provider, set its HTTPS URL and model as Worker variables:

   ```sh
   npx wrangler secret put LLM_URL
   npx wrangler secret put LLM_MODEL
   ```

   `LLM_URL` and `LLM_MODEL` are treated as secrets by these commands, although they are provider configuration, not credentials.
6. Deploy from `worker/` (on a computer), **or** use the `Deploy Worker` workflow from a phone — see [Deploy from a phone](#deploy-from-a-phone-github-actions-no-computer-needed) below:

   ```sh
   npx wrangler deploy
   ```

   The form's `POST /api/businesses/submit` publishes directly only after this deploy. Until then the live Worker still runs the old code, which queues submissions in `data/pending-submissions.json` for manual review. No new secret is required for direct publishing: it reuses `GITHUB_TOKEN` (and, when configured, appends an audit entry to `business-submissions-log.json` in the private `CONTACT_REPO` via `CONTACT_REPO_TOKEN`).

7. Copy the deployed `https://<worker-name>.<account>.workers.dev` URL into `WORKER_URL` in [`../js/admin.js`](../js/admin.js), commit that public URL, and publish the site on GitHub Pages.

### Deploy from a phone (GitHub Actions, no computer needed)

The [Deploy Worker](../.github/workflows/deploy-worker.yml) workflow runs on GitHub's runner: `npm test` in `worker/` (43 tests), `wrangler deploy --dry-run` as a bundle check, then `cloudflare/wrangler-action` (`wrangler deploy`). Nothing has to be installed on the phone, so this is the route to use when `npx wrangler deploy` cannot be run on the device you have (or from Termux with `gh workflow run deploy-worker.yml`).

One-time setup (a phone browser is enough):

1. **Create a Cloudflare API token.** Open <https://dash.cloudflare.com/profile/api-tokens> (phone menu → My Profile → API Tokens) → **Create Token** → use the **Edit Cloudflare Workers** template, or **Create Custom Token** with **Account → Workers Scripts → Edit** (optionally **Account → Account Settings → Read**) → Create → copy the token (it is shown only once). This is the deploy credential: never paste it into the repository, an issue, or chat.
2. **Find the account ID.** Open <https://dash.cloudflare.com/> → **Workers & Pages**; the **Account ID** is shown in the right-hand sidebar and in the dashboard URL (`dash.cloudflare.com/<ACCOUNT_ID>/...`).
3. **Store both as GitHub repository secrets.** In the GitHub browser view of the repository go to **Settings → Secrets and variables → Actions → New repository secret** (if the Settings tab is hard to reach on a phone, switch the browser to "Desktop site"):
   - `CLOUDFLARE_API_TOKEN` = the token from step 1
   - `CLOUDFLARE_ACCOUNT_ID` = the id from step 2
4. **Run the workflow.** Repository → **Actions** → **Deploy Worker** → **Run workflow** → branch `main` → **Run workflow**. Wait for the green check on **Test and deploy local-business-api**.

After this, a push that touches anything under `worker/**` (or the workflow file) redeploys the Worker automatically. If either secret is missing, the run stops at **Check Cloudflare secrets** with a clear English/Persian error naming the missing secret(s), and nothing is deployed. After deploying, **Smoke check the deployed Worker** calls `https://local-business-api.zeitounli.workers.dev/api/businesses/list` and expects `200` JSON.

The workflow does **not** touch secrets already stored on the Worker in Cloudflare (`GITHUB_TOKEN`, `ADMIN_TOKEN`, `CONTACT_REPO_TOKEN`, `RESEND_API_KEY`, provider keys): deploying only updates the code and the plain `[vars]` from `wrangler.toml`. To add or rotate a Worker secret from a phone, use **Cloudflare dashboard → Workers & Pages → local-business-api → Settings → Variables and Secrets → Add** (type Secret), or `npx wrangler secret put NAME` from a computer.

Fallback without GitHub Actions: **Cloudflare dashboard → Workers & Pages → local-business-api → Edit code**, replace the editor contents with [`worker/src/index.js`](src/index.js) (open the raw file on GitHub and copy all of it), then **Deploy**. It works from a phone browser, but the file is about 2,000 lines and easy to truncate while copying, so the workflow is the safer route.

The configured GitHub repository and branch default to `zeitounli/local-business-directory` and `main` in `wrangler.toml`; change them with Worker variables if needed. Requests are restricted to the site's GitHub Pages origin, and write/provider endpoints require `ADMIN_TOKEN`. `ALLOW_ALL=1` disables the origin restriction and should only be used for local testing; it does not disable admin-token validation.

## Endpoints

- `GET /api/businesses/list` — return the current business array.
- `POST /api/businesses/add` — validate and append a bilingual business record via GitHub's Contents API. Both `fa.description` and `en.description` must be non-empty and `city.fa` must be the Persian city name (e.g. `تهران`). Optional map coordinates `lat`/`lng` are kept together only when both are finite numbers (`lat` −90..90, `lng` −180..180), and an optional `postal_code` is normalized (Persian digits accepted) and must be exactly 10 digits; invalid values are rejected with `400` before GitHub is called, and absent/blank values are omitted from the stored record. `POST /api/businesses/submit` is the public direct-publish endpoint: it validates the same fields, resolves the category to one of the 44 allowed canonical English names (Persian aliases accepted) and the city to the province's existing Persian/English spelling, rejects duplicates (same normalized name in the same city, same phone, or same 10-digit postal code) with `409` and `existingId`, applies a per-IP limit of `SUBMIT_RATE_LIMIT` (default 3) submissions per 10 minutes (`429` with `Retry-After`), and silently accepts a filled `website` honeypot without writing anything. A valid submission becomes one atomic Git Data API commit on `GITHUB_BRANCH` (no force push) that appends the record to the province's last part file and updates `data/provinces/index.json` (count, total, `updatedAt`, and the city list if the city is new); the record gets `id` `ir-XX-manual-<slug>-<hex6>`, `source: "website-form"`, and `submittedAt`. Conflicts (HTTP 409/422 on the ref update) are retried up to three times against fresh data. The response is `201` with `{ ok, id, name, city, province, url, commit, logged, regenerating }`. Best-effort after the commit: the Worker appends an audit entry to `business-submissions-log.json` in the private `CONTACT_REPO` (only when it is private) so a bad record can be rolled back, and dispatches `.github/workflows/regenerate-seo.yml` so the SEO pages, search index and sitemap are rebuilt and Pages redeployed. Because commits made with `GITHUB_TOKEN` do not trigger `push` workflows, that explicit dispatch is what refreshes the public pages; `--check`, `validate-site.py`, and the deploy run inside the workflow (and in `validate.yml`) on every publication. Redeploy the Worker (`npx wrangler deploy`) so the live `/submit` and `/add` endpoints keep `lat`, `lng`, and `postal_code`.
- `POST /api/contact` — validate a contact-form message, store it in `contact-messages.json` in the private mailbox repository (`CONTACT_REPO` using the `CONTACT_REPO_TOKEN` secret) via the same fresh-read + SHA + retry pattern as `/add`, and email it through Resend. Name 2–100 characters, valid email, optional phone, and message 2–3000 characters are required. A filled hidden `website` honeypot gets a silent success, and each client IP is limited to `CONTACT_RATE_LIMIT` (default 5) submissions per 10 minutes in Worker memory. No admin token is required. Storage and email are independent: the Worker first verifies the mailbox repository is private, never writes to the public site repository, and never uses it as a fallback. Responses include `stored` and `emailSent`; when one channel works the request still returns `201` (missing mailbox configuration is logged as `[Contact storage]`, a missing `RESEND_API_KEY` skips the email, and a Resend or storage error is logged with `console.error` without undoing the other channel). If both channels fail it returns `502`. The mailbox is read with the Git Data API blob for large files so a cached `download_url` is never used.
- `POST /api/businesses/fetch` — return search results from `manual`, `google_places`, or `foursquare`; imported records are returned for review and are not saved until submitted to `/add`.
- `POST /api/businesses/generate-content` — optionally generate Persian and English descriptions using an OpenAI-compatible chat completions endpoint. This endpoint returns descriptions for review and does not save them.
- `OPTIONS *` — handle browser CORS preflight requests.

Provider keys are optional. The manual source works without a search provider key and returns an empty list.

## Contact messages

The contact page posts to `/api/contact`. The Worker validates the message, appends it to `contact-messages.json` in the separate private repository named by `CONTACT_REPO`, and — when `RESEND_API_KEY` is set — emails a notification to `CONTACT_TO_EMAIL`. Storage uses a fresh read, the current file SHA, and up to three attempts on GitHub 409/422 conflicts. Before writing, the Worker checks the repository's metadata and refuses to continue unless it is private; `CONTACT_REPO` is also rejected if it equals the public site repository (`GITHUB_REPO`). The mailbox has its own fine-grained `CONTACT_REPO_TOKEN` secret; the public `GITHUB_TOKEN` is scoped to the public site repository and is not used for contact messages.

Missing or unusable mailbox configuration is not an error for the visitor: the message is emailed, a clear `[Contact storage]` error (not including any token) is logged, and the public repository is never used as a fallback. Similarly, a missing `RESEND_API_KEY` skips the email, and a Resend failure is logged as `[Contact email]` while the stored message stays. As long as at least one channel succeeds the response is `201` with `{ ok: true, id, stored, emailSent }`; if both fail it is `502`. The email body has a Persian subject (`پیام جدید از فرم تماس سایت — <name>`) and lists name, email, phone (if given), form language, message ID, timestamp, and the message text, with the sender's address as `Reply-To`. Resend only delivers from `onboarding@resend.dev` to the Resend account owner's address, so for other recipients verify a domain on resend.com and update `CONTACT_FROM_EMAIL`. Rate limiting is per Worker isolate and best-effort; add Cloudflare WAF/Turnstile rules if stronger spam protection is needed. Deploy the Worker again (`npx wrangler deploy`) after pulling changes — the live Worker does not serve the updated `/api/contact` until it is redeployed.
