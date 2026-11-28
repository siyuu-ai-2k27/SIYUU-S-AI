export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // /api/chat এ POST রিকোয়েস্ট এলে Gemini API কল করবে
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const userMessage = body.message;

        if (!userMessage) {
          return new Response(JSON.stringify({ error: "Message is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }

        if (!env.GEMINI_API_KEY) {
          return new Response(JSON.stringify({ error: "GEMINI_API_KEY not set in Cloudflare" }), {
            status: 500,
            headers: { "Content-Type": "application/json" }
          });
        }

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: userMessage }]
                }
              ]
            })
          }
        );

        const data = await geminiRes.json();
        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          "Sorry, I couldn't generate a response.";

        return new Response(JSON.stringify({ reply }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "Server error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // বাকি সব রিকোয়েস্ট (index.html, script.js, style.css) Cloudflare assets থেকে সার্ভ হবে
    return env.ASSETS.fetch(request);
  }
};
