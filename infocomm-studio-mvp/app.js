// Set this only after the optional backend has been configured and approved.
const API_BASE = "";
const WHATSAPP_NUMBER = ""; // Business number, digits only. Configure only with the salon owner's approval.
const DEMO_MODE = !API_BASE;
const $ = (id) => document.getElementById(id);

$("year").textContent = new Date().getFullYear();

$("menuToggle").addEventListener("click", () => {
  const open = $("mainNav").classList.toggle("open");
  $("menuToggle").setAttribute("aria-expanded", String(open));
});
document.querySelectorAll("#mainNav a").forEach(link => link.addEventListener("click", () => {
  $("mainNav").classList.remove("open");
  $("menuToggle").setAttribute("aria-expanded", "false");
}));

$("enquiryForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const name = String(data.get("name") || "").trim();
  if (!name) return;
  const lines = [
    "Hello Juniper Salon, I'd like to make an enquiry.",
    "Name: " + name,
    data.get("phone") ? "Phone: " + String(data.get("phone")).trim() : "",
    "Interested in: " + String(data.get("service")),
    data.get("message") ? "Message: " + String(data.get("message")).trim() : ""
  ].filter(Boolean);
  const base = WHATSAPP_NUMBER ? "https://wa.me/" + WHATSAPP_NUMBER : "https://wa.me/";
  $("formStatus").textContent = "WhatsApp is opening with a draft. Review it carefully before choosing Send.";
  window.open(base + "?text=" + encodeURIComponent(lines.join("\n")), "_blank", "noopener,noreferrer");
});

const panel = $("assistantPanel");
function addBubble(text, role) {
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble " + (role === "user" ? "user-bubble" : "assistant-bubble");
  bubble.textContent = text;
  $("assistantMessages").appendChild(bubble);
  $("assistantMessages").scrollTop = $("assistantMessages").scrollHeight;
}
function demoReply(message) {
  const q = message.toLowerCase();
  if (/price|cost|₹|rate|charge/.test(q)) return "The prices shown are sample demonstration prices only. A real salon should confirm its current menu and quote directly before you book.";
  if (/service|offer|treatment|hair|colour|color|cut|style|ritual/.test(q)) return "This demo shows four sample categories: Cut & styling, Colour studio, Hair rituals and Occasion edit. The real salon can replace these with its actual services.";
  if (/book|appointment|visit|enquir|contact|whatsapp/.test(q)) return "Use the enquiry form on this page to prepare a WhatsApp message. It opens a draft for you to review and send; it does not confirm an appointment.";
  if (/address|location|where|hour|open|timing/.test(q)) return "This is a fictional salon demonstration, so no real address or opening hours are provided. Add verified details before using it for a real business.";
  return "Thanks for your question! I'm running in local demo mode, so I can explain the sample services and enquiry process. For a real salon, connect the optional AI backend after the owner approves its API usage.";
}
async function sendAssistantMessage(message) {
  addBubble(message, "user");
  $("assistantInput").value = "";
  const pending = document.createElement("div");
  pending.className = "chat-bubble assistant-bubble";
  pending.textContent = "Thinking…";
  $("assistantMessages").appendChild(pending);
  $("assistantMessages").scrollTop = $("assistantMessages").scrollHeight;
  try {
    let answer;
    if (DEMO_MODE) {
      await new Promise(resolve => setTimeout(resolve, 280));
      answer = demoReply(message);
    } else {
      const response = await fetch(API_BASE.replace(/\/$/, "") + "/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Assistant temporarily unavailable.");
      answer = payload.answer;
    }
    pending.textContent = answer;
  } catch (error) {
    pending.textContent = error.message || "Sorry, the assistant is temporarily unavailable. Please use the enquiry form instead.";
  }
}
$("assistantLauncher").addEventListener("click", () => {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) $("assistantInput").focus();
});
$("assistantClose").addEventListener("click", () => { panel.hidden = true; });
$("assistantForm").addEventListener("submit", event => {
  event.preventDefault();
  const message = $("assistantInput").value.trim();
  if (message) sendAssistantMessage(message);
});
document.querySelectorAll(".assistant-chips button").forEach(button => {
  button.addEventListener("click", () => sendAssistantMessage(button.dataset.prompt));
});
$("assistantMode").textContent = DEMO_MODE
  ? "Local demo mode · no messages are stored or sent to an AI provider."
  : "AI assistant · avoid sharing sensitive personal information.";
