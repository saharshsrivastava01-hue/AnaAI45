# Infocomm Studio — Salon Website + AI Enquiry Assistant (MVP)

A responsive, fictional salon website demo built as the first Infocomm Studio sales demonstration.

## Included
- Responsive salon landing page with services, sample prices, gallery placeholders, testimonials and enquiry CTA.
- Enquiry form that prepares a WhatsApp message. It does **not** send automatically; the visitor must review and press Send in WhatsApp.
- AI assistant UI. Without a configured backend it uses clearly labelled local demo responses. With the optional API server and an OpenAI API key it uses the OpenAI Responses API.
- No payments, booking confirmations, analytics trackers, external font dependencies or automatic customer contact.

## Run the static demo
Open `index.html` in a browser. For best results use a local static server, for example:
```bash
python -m http.server 8080
```
Then visit http://localhost:8080/infocomm-studio-mvp/ (or serve this folder directly).

## Optional AI backend
Requires Node.js 20+ and an OpenAI API key. API usage may incur charges; do not add a key or deploy without owner approval.

```bash
cd api
npm install
# Windows PowerShell:
$env:OPENAI_API_KEY="YOUR_KEY"
$env:ALLOWED_ORIGINS="http://localhost:8080"
$env:WHATSAPP_NUMBER=""
npm start
```

Then edit `app.js` and set `API_BASE` to `http://localhost:8787`. Never put an API key in frontend JavaScript or commit it to Git.

Optional environment variables:
- `PORT` (default 8787)
- `OPENAI_API_KEY` (optional; absent means API returns a safe configuration message)
- `OPENAI_MODEL` (default gpt-4.1-mini)
- `ALLOWED_ORIGINS` (comma-separated exact origins; default localhost:8080)
- `WHATSAPP_NUMBER` (digits only; not currently used to send anything)

## Before real client use
Replace the fictional salon name, address, services, prices, photos, hours, policies and WhatsApp number with client-approved details. Confirm all prices and availability. Add a privacy notice and obtain consent before storing personal data. The current form only creates a message for the visitor to send themselves.

## Status
Development MVP only. Not deployed, not connected to a real salon, and not accepting payments or confirmed appointments.
