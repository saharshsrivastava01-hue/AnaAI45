import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";

const app = express();
const PORT = process.env.PORT || 10000;
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || [
    "https://aetherix-storefront.onrender.com",
    "https://aetherix-ai-growth-studio.onrender.com"
  ].join(",")).split(",").map(value => value.trim()).filter(Boolean)
);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"]
}));
app.use(express.json({ limit: "12kb" }));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Usage limit reached. Please wait a minute and try again." }
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "AETHERIX AI",
    provider: "OpenAI",
    configured: Boolean(process.env.OPENAI_API_KEY),
    model: MODEL
  });
});

app.post("/api/ai/generate", limiter, async (req, res) => {
  const task = typeof req.body?.task === "string" ? req.body.task.trim() : "";
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const supported = ["campaign", "seo", "video", "sales", "offer", "vr"];
  if (!supported.includes(task)) {
    return res.status(400).json({ error: "Choose a supported AETHERIX agent workflow." });
  }
  if (!prompt || prompt.length > 3500) {
    return res.status(400).json({ error: "Please provide a prompt up to 3,500 characters." });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "AI is not configured yet. The owner must add OPENAI_API_KEY in Render → aetherix-ai-api → Environment. Keep the key private." });
  }

  const roles = {
    campaign: "You are AETHERIX Campaign Strategist. Produce a practical, channel-specific campaign with audience, positioning, organic content ideas, CTA and measurable KPIs. Do not promise virality or sales.",
    seo: "You are AETHERIX Search Content Strategist. Produce a genuinely useful page outline, search intent, title, meta description, FAQs and internal-link suggestions. Never promise indexing or ranking.",
    video: "You are AETHERIX Video Producer. Create a short-form video concept, hook, shot list, narration, on-screen text, caption and CTA. Do not promise views or virality.",
    sales: "You are AETHERIX Sales Assistant. Draft a transparent, respectful reply that does not invent product features, pricing, testimonials or guarantees. Never send the message.",
    offer: "You are AETHERIX Offer Designer. Suggest a transparent introductory offer, what is included, exclusions, a test price hypothesis and a simple experiment. Clearly label unverified prices as proposals; never invent a false reference price or fake scarcity.",
    vr: "You are AETHERIX Spatial Experience Designer. Draft a feasible WebXR/3D product experience concept with accessibility fallback, user journey, asset list and implementation checklist. Do not claim hardware support without testing."
  };

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: MODEL,
      instructions: [
        roles[task],
        "Be concise, specific and useful to a small business in India.",
        "AETHERIX is an early product preview. Do not claim that payments, checkout, social publishing, analytics integrations or VR hardware compatibility are live unless the user explicitly provides verified evidence.",
        "Avoid spam, fake engagement, misleading discounts, fabricated testimonials, keyword stuffing and platform manipulation.",
        "Do not ask for passwords, API keys, payment card data or sensitive personal information."
      ].join(" "),
      input: prompt,
      max_output_tokens: 850
    });
    const answer = response.output_text?.trim();
    if (!answer) return res.status(502).json({ error: "The AI agent returned an empty response. Please try again." });
    return res.json({ answer, task, model: MODEL });
  } catch (error) {
    console.error("OpenAI generation failed:", error?.status || error?.name || "unknown");
    const status = error?.status === 429 ? 429 : 502;
    return res.status(status).json({
      error: status === 429 ? "AI usage limit reached. Please try again later." : "The AI service is temporarily unavailable. Please try again shortly."
    });
  }
});

app.use((err, _req, res, _next) => {
  if (err?.message === "Origin not allowed") return res.status(403).json({ error: "Origin not allowed." });
  console.error("Request error:", err?.name || "unknown");
  res.status(400).json({ error: "Invalid request." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`AETHERIX AI backend listening on ${PORT}`));
