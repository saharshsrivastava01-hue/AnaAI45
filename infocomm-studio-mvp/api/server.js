import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";

const app = express();
const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:8080")
  .split(",").map(value => value.trim()).filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"]
}));
app.use(express.json({ limit: "8kb" }));
app.use(rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "Infocomm Studio Salon Assistant", aiConfigured: Boolean(process.env.OPENAI_API_KEY) });
});

app.post("/api/assistant", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 500) {
    return res.status(400).json({ error: "Please enter a message up to 500 characters." });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "AI is not configured. Use the local demo assistant or ask the owner to configure the private API key." });
  }
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const result = await client.responses.create({
      model: MODEL,
      instructions: [
        "You are the friendly enquiry assistant for Juniper Salon, a fictional salon website demonstration.",
        "Be concise, warm and honest. This is demo content, not a real salon.",
        "The displayed services and prices are illustrative only. Never confirm real prices, availability, opening hours, address, appointments or policies.",
        "Explain that the visitor can prepare an enquiry using the form and must review and send the WhatsApp message themselves.",
        "Never claim an appointment is booked. Never request payment details, passwords, government identifiers or sensitive personal information.",
        "For questions about medical conditions, allergies or treatment suitability, advise the visitor to consult an appropriately qualified professional and contact the actual salon directly."
      ].join(" "),
      input: message,
      max_output_tokens: 220
    });
    const answer = result.output_text?.trim();
    if (!answer) return res.status(502).json({ error: "The assistant returned no answer. Please try again." });
    res.json({ answer, model: MODEL });
  } catch (error) {
    console.error("AI request failed:", error?.status || error?.name || "unknown");
    res.status(error?.status === 429 ? 429 : 502).json({
      error: error?.status === 429 ? "AI usage limit reached. Please try again later." : "The AI assistant is temporarily unavailable."
    });
  }
});

app.use((error, _req, res, _next) => {
  if (error?.message === "Origin not allowed") return res.status(403).json({ error: "Origin not allowed." });
  res.status(400).json({ error: "Invalid request." });
});

app.listen(PORT, "0.0.0.0", () => console.log("Infocomm salon assistant listening on " + PORT));
