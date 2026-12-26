# Cloudflare Worker API

This Worker backs the static site's admin page and the contact form. It reads and updates `data/businesses.json` through the GitHub Contents API. Large files (over 1 MB, where the Contents API omits `content`) are read through the Git Data API using the file's blob SHA, so a cached raw URL can never be committed back over newer data. Keep all API tokens in Cloudflare secrets; never add them to this repository or the browser.

## Deploy

1. Install Wrangler using Cloudflare's official instructions and authenticate with `npx wrangler login`.
2. From this directory, set the GitHub and admin tokens:

   ```sh
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put ADMIN_TOKEN
   ```

   Use a fine-grained personal access token limited to `zeitounli/local-business-directory` with **Contents: Read and write** permission.
   `ADMIN_TOKEN` should be a separate high-entropy secret. The admin page asks for it and sends it as a bearer token; it is never stored in the public site.
3. For contact-form email notifications, set the Resend API key as a secret:

   ```sh
   npx wrangler secret put RESEND_API_KEY
   ```

   Create the key in the [Resend dashboard](https://resend.com/api-keys) (Sending access is enough) and paste it only into the Wrangler prompt or the Cloudflare dashboard, never into this repository, a commit, or chat. Without `RESEND_API_KEY` the contact form still stores messages in `data/contact-messages.json`; only the email is skipped. To set it without Wrangler, open **Cloudflare dashboard → Workers & Pages → local-business-api → Settings → Variables and Secrets → Add** and add a secret named `RESEND_API_KEY`.

   The notification is sent to `CONTACT_TO_EMAIL` (default `zeitounli@gmail.com`) from `CONTACT_FROM_EMAIL` (default `onboarding@resend.dev`) and uses the sender's email as `Reply-To`. Both are plain variables in `wrangler.toml`; after verifying a domain in Resend, change `CONTACT_FROM_EMAIL` to an address on that domain so mail can reach recipients other than the Resend account owner.
4. Optionally set provider secrets:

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
5. Deploy from `worker/`:

   ```sh
   npx wrangler deploy
   ```

6. Copy the deployed `https://<worker-name>.<account>.workers.dev` URL into `WORKER_URL` in [`../js/admin.js`](../js/admin.js), commit that public URL, and publish the site on GitHub Pages.

The configured GitHub repository and branch default to `zeitounli/local-business-directory` and `main` in `wrangler.toml`; change them with Worker variables if needed. Requests are restricted to the site's GitHub Pages origin, and write/provider endpoints require `ADMIN_TOKEN`. `ALLOW_ALL=1` disables the origin restriction and should only be used for local testing; it does not disable admin-token validation.

## Endpoints

- `GET /api/businesses/list` — return the current business array.
- `POST /api/businesses/add` — validate and append a bilingual business record via GitHub's Contents API. Both `fa.description` and `en.description` must be non-empty and `city.fa` must be the Persian city name (e.g. `تهران`). Concurrent-edit conflicts (HTTP 409/422) are retried up to three times against fresh data.
- `POST /api/contact` — validate a contact-form message and append it to `data/contact-messages.json` via the same fresh-read + SHA + retry pattern as `/add`. Name 2–100 characters, valid email, optional phone, and message 2–3000 characters are required. A filled hidden `website` honeypot gets a silent success, and each client IP is limited to `CONTACT_RATE_LIMIT` (default 5) submissions per 10 minutes in Worker memory. No admin token is required, but `GITHUB_TOKEN` is. After the message is stored, the Worker emails it through Resend (`POST https://api.resend.com/emails`) to `CONTACT_TO_EMAIL` from `CONTACT_FROM_EMAIL`, with `Reply-To` set to the sender and all fields HTML-escaped. Responses include `emailSent`; a missing `RESEND_API_KEY` skips the email, and a Resend error or timeout is logged with `console.error` without failing the request (the stored message stays).
- `POST /api/businesses/fetch` — return search results from `manual`, `google_places`, or `foursquare`; imported records are returned for review and are not saved until submitted to `/add`.
- `POST /api/businesses/generate-content` — optionally generate Persian and English descriptions using an OpenAI-compatible chat completions endpoint. This endpoint returns descriptions for review and does not save them.
- `OPTIONS *` — handle browser CORS preflight requests.

Provider keys are optional. The manual source works without a search provider key and returns an empty list.

## Contact messages

The contact page posts to `/api/contact`, and the Worker stores each message in `data/contact-messages.json` and, when `RESEND_API_KEY` is set, emails a notification to `CONTACT_TO_EMAIL`. The email body has a Persian subject (`پیام جدید از فرم تماس سایت — <name>`) and lists name, email, phone (if given), form language, message ID, timestamp, and the message text. Resend only delivers from `onboarding@resend.dev` to the Resend account owner's address, so for other recipients verify a domain on resend.com and update `CONTACT_FROM_EMAIL`. Because this repository is public, those messages are readable by anyone; use a private repository (or change `CONTACT_PATH` and the repository settings) if messages must stay confidential. Rate limiting is per Worker isolate and best-effort; add Cloudflare WAF/Turnstile rules if stronger spam protection is needed. Deploy the Worker again (`npx wrangler deploy`) after pulling changes — the live Worker does not serve `/api/contact` until it is redeployed.
