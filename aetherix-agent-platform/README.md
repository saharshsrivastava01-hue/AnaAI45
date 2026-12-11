# AETHERIX Agent Studio

A global-facing MVP for creating, configuring, and testing task-specific AI agents. Built for AETHERIX / Infocomm Solutions.

## Included in v0.1
- Dark responsive agent-studio interface.
- Create, list, select, and delete agent configurations.
- Per-agent instructions and test chat using the OpenAI Responses API.
- Server-side provider key; no API key is shipped to the browser.
- Bearer-token gate for all workspace and AI endpoints.
- Helmet, request size limits, CORS configuration, and rate limiting.
- Health endpoint for service checks.

## Run locally
Requires Node.js 20+.

```bash
cd aetherix-agent-platform
npm install
APP_ACCESS_TOKEN="replace-with-a-long-random-secret" OPENAI_API_KEY="your-api-key" npm start
```

Open http://localhost:10000 and enter the same APP_ACCESS_TOKEN in the connection field. Set OPENAI_MODEL to a model available to your API account. API usage may incur charges.

## Environment variables
- `APP_ACCESS_TOKEN` — required private owner access token. Generate a long random value; do not commit it.
- `OPENAI_API_KEY` — required for model responses; set only in private server environment settings.
- `OPENAI_MODEL` — optional; defaults to `gpt-4.1-mini`.
- `PORT` — optional; defaults to 10000.
- `DATA_DIR` — optional; defaults to the app's data directory.
- `CORS_ORIGIN` — optional comma-separated allowed origins. Configure before exposing the service publicly.

## Important MVP limitations
- JSON-file persistence is for local evaluation only. Ephemeral hosting filesystems can lose data on restart/redeploy; production needs a managed database and backups.
- This is a single-owner prototype, not a multi-tenant SaaS. Do not expose it to public customers as a finished product.
- No billing, subscriptions, external tools, Gmail sending, customer outreach, or autonomous actions are enabled.
- No deployment has been triggered by this source commit. Owner approval is required before deployment, paid API usage, public marketing, or contacting prospects.
- Before commercial launch: implement account authentication, tenant isolation, durable database, audit logs, quotas, abuse controls, privacy/terms, data retention controls, automated tests, and security review.

## Render deployment (not triggered)
If the owner later approves deployment, create a separate Render web service using this repository and set:
- Root Directory: `aetherix-agent-platform`
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`
- Environment: `APP_ACCESS_TOKEN`, `OPENAI_API_KEY`, and optionally `OPENAI_MODEL`, `CORS_ORIGIN`.

Do not reuse the existing storefront service or overwrite its deployment configuration.
