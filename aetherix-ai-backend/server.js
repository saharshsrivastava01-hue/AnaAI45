import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import { runAgentWorkflow } from "./agent-orchestrator.js";
import { timingSafeEqual } from "node:crypto";

const app = express();
const PORT = process.env.PORT || 10000;
const STORE_ORIGIN = process.env.STORE_ORIGIN || "https://aetherix-market-dev.onrender.com";
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === STORE_ORIGIN) return callback(null, true);
    return callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "12kb" }));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many messages. Please wait a minute and try again." }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "AETHERIX AI", storefrontProvider: "OpenAI", storefrontConfigured: Boolean(process.env.OPENAI_API_KEY), agentProvider: "Anthropic", agentConfigured: Boolean(process.env.ANTHROPIC_API_KEY && process.env.AGENT_API_TOKEN) });
});


app.post("/api/agents/run", limiter, async (req, res) => {
  const expectedToken = process.env.AGENT_API_TOKEN || "";
  const suppliedToken = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const expected = Buffer.from(expectedToken);
  const supplied = Buffer.from(suppliedToken);
  if (!expectedToken || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ error: "Unauthorized." });
  }
  const task = typeof req.body?.task === "string" ? req.body.task.trim() : "";
  if (!task || task.length > 2500) {
    return res.status(400).json({ error: "Please provide a task up to 2,500 characters." });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({
      error: "Anthropic is not configured. Add ANTHROPIC_API_KEY in the backend's private environment settings after approving API billing."
    });
  }

  try {
    const result = await runAgentWorkflow(task);
    return res.json(result);
  } catch (error) {
    console.error("AETHERIX agent workflow failed:", error?.status || error?.name || "unknown");
    const status = error?.status === 429 ? 429 : error?.status === 503 ? 503 : 502;
    return res.status(status).json({
      error: status === 429
        ? "Anthropic rate limit reached. Please try again later."
        : status === 503
          ? "Anthropic API is not configured."
          : "The agent workflow could not complete. Please try again later."
    });
  }
});

app.post("/api/ai/chat", limiter, async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

  if (!message || message.length > 2000) {
    return res.status(400).json({ error: "Please enter a message up to 2,000 characters." });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "The store assistant is not configured yet. The owner must add OPENAI_API_KEY in the backend's private environment settings." });
  }

  const safeHistory = history
    .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map(item => ({ role: item.role, content: item.content.slice(0, 1500) }));

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: MODEL,
      instructions: [
        "You are the AETHERIX online store shopping assistant.",
        "Be concise, friendly, honest, and helpful.",
        "The current storefront contains demonstration/sample listings, not verified inventory. Never claim an item is in stock, shipped, discounted, authentic, or available for purchase unless verified inventory data is explicitly supplied.",
        "The storefront checkout is currently a demo and cannot accept real orders or payments. Never claim an order or payment was placed.",
        "Do not invent shipping times, return policies, warranties, retailer relationships, prices, or product specifications.",
        "If asked to buy, explain that real checkout is not yet enabled. For unrelated questions, politely guide the conversation back to store shopping.",
        "Do not ask customers for payment card details, passwords, or sensitive personal information."
      ].join(" "),
      input: [
        ...safeHistory.map(item => ({ role: item.role, content: item.content })),
        { role: "user", content: message }
      ],
      max_output_tokens: 450
    });
    const answer = response.output_text?.trim();
    if (!answer) return res.status(502).json({ error: "The assistant returned an empty response. Please try again." });
    res.json({ answer, model: MODEL });
  } catch (error) {
    console.error("OpenAI request failed:", error?.status || error?.name || "unknown");
    const status = error?.status === 429 ? 429 : 502;
    res.status(status).json({
      error: status === 429
        ? "AI usage limit reached. Please try again later."
        : "The AI service is temporarily unavailable. Please try again shortly."
    });
  }
});

app.use((err, _req, res, _next) => {
  if (err?.message === "Origin not allowed") return res.status(403).json({ error: "Origin not allowed." });
  console.error("Request error:", err?.name || "unknown");
  res.status(400).json({ error: "Invalid request." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`AETHERIX AI backend listening on ${PORT}`));
