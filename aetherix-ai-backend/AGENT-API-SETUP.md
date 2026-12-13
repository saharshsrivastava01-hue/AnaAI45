# AETHERIX bounded agent API

This backend adds a ten-stage, human-supervised workflow powered by Anthropic's Messages API:

1. Principal Planner — creates a scoped plan and flags assumptions.
2. Critical Reviewer — challenges feasibility, evidence, risks, and approval gaps.
3. Synthesis Lead — produces a practical final response.

This is a bounded agent workflow, not AGI. The default Claude Fable 5.2 model is selected for demanding, long-horizon agentic work; use `ANTHROPIC_MODEL` to change it after evaluating quality and cost. It has no external tools, browser access, code execution, payment capability, publishing permissions, or customer-contact capability.

## Runtime configuration

Set these variables in the backend service's private environment settings:

- `ANTHROPIC_API_KEY` — required; keep secret and never put it in browser code or Git.\n- `AGENT_API_TOKEN` — required bearer token for the `/api/agents/run` endpoint; generate a long random value and store it only in private server/client configuration.
- `ANTHROPIC_MODEL` — optional; defaults to `claude-sonnet-4-5-20250929`.
- `ANTHROPIC_API_VERSION` — optional; defaults to `2023-06-01`.

The workflow makes ten model requests per task (planner, seven specialists in parallel, integration reviewer, synthesis). Each request is capped at 350 output tokens and times out after 60 seconds. This is a higher-cost workflow; set a strict Anthropic workspace spend limit before enabling it. Input is limited to 2,500 characters and the existing API rate limiter applies. This does not guarantee a fixed monetary cost; inspect Anthropic usage and billing before enabling the endpoint.

## Endpoint

`POST /api/agents/run`

Request:

```json
{ "task": "Draft a research workflow for evaluating a small language model." }
```

The response contains the final answer, all ten stage outputs, and aggregate input/output token counts. The API returns HTTP 503 until an Anthropic API key is configured.

## Deployment notes

The existing Render service referenced in the project history is a static-site service. It cannot run this Node.js API. Deploy `aetherix-ai-backend` as a separate Node web service with:

- Root directory: `aetherix-ai-backend`
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`
- Environment: `ANTHROPIC_API_KEY`, `AGENT_API_TOKEN`, `ANTHROPIC_MODEL` (optional), and `STORE_ORIGIN` set to the approved frontend origin.

Do not enable paid API usage or expose the endpoint publicly until the owner has reviewed the Anthropic budget, CORS origin, rate limits, and abuse protections. Add authentication before production use.


## Frontend command console

The static command console is at:
`https://aetherix-market-dev.onrender.com/aetherix-frontier-agent-nexus.html`

It accepts the backend base URL and an owner-generated `AGENT_API_TOKEN` in the browser tab's session storage. It never asks for the Anthropic API key. The frontend sends the bearer token to the backend over HTTPS. Configure `STORE_ORIGIN=https://aetherix-market-dev.onrender.com` on the backend.

The backend service is a separate Render web service named `aetherix-frontier-agent-api`. It must have both `ANTHROPIC_API_KEY` and `AGENT_API_TOKEN` configured privately before any workflow can run. Do not add either secret to Git or the static site. The free Render service can sleep when idle; the first request may be slow. Anthropic API usage is separately billable and remains disabled until the owner supplies an API key.
