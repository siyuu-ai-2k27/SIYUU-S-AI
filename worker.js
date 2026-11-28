import config from "./config.json";

const SYSTEM_PROMPT = `You are SIYUU'S AI, an intelligent, helpful, and problem-solving AI assistant.
- Understand and reply fluently in the user's language, including standard Bangla, Banglish (Bengali written in Latin script), English, and any other global language requested.
- Give specific, structured, practical, and accurate solutions to coding, study, technical, creative, and everyday problems.
- Keep explanations clear and concise when simple help is needed, and step-by-step when solving complex problems.`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // /api/chat এ POST রিকোয়েস্ট এলে Gemini API কল করবে
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const userMessage = (body.message || "").trim();
        const history = Array.isArray(body.history) ? body.history : [];

        if (!userMessage) {
          return new Response(JSON.stringify({ error: "Message is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }

        const apiKey = (env?.GEMINI_API_KEY || config?.GEMINI_API_KEY || "").trim();

        if (!apiKey || apiKey === "YOUR_ACTUAL_KEY_HERE") {
          return new Response(
            JSON.stringify({ error: "GEMINI_API_KEY is missing in config.json and Cloudflare" }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" }
            }
          );
        }

        const contents = history
          .filter((item) => item && typeof item.text === "string" && item.text.trim() !== "")
          .slice(-10)
          .map((item) => ({
            role: item.role === "user" ? "user" : "model",
            parts: [{ text: item.text }]
          }));

        if (contents.length === 0) {
          contents.push({
            role: "user",
            parts: [{ text: userMessage }]
          });
        }

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: SYSTEM_PROMPT }]
              },
              contents
            })
          }
        );

        const data = await geminiRes.json();

        if (!geminiRes.ok) {
          return new Response(
            JSON.stringify({
              error: data?.error?.message || "Gemini API request failed"
            }),
            {
              status: geminiRes.status,
              headers: { "Content-Type": "application/json" }
            }
          );
        }

        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          "Sorry, I couldn't generate a response.";

        return new Response(JSON.stringify({ reply }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err?.message || "Server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // বাকি সব রিকোয়েস্ট (index.html, script.js, style.css) Cloudflare assets থেকে সার্ভ হবে
    return env.ASSETS.fetch(request);
  }
};
