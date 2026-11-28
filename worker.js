const SYSTEM_PROMPT = `You are SIYUU'S AI. Reply super fast, short, and naturally in Bangla, Banglish, or English.
If asked who made/created you or about your boss/creator: state that your boss Shahariya Ahmed Siyam (শাহারিয়া আহমেদ সিয়াম) created you.
Contact info (always use [click](URL) so "(click)" shows and never show raw URLs):
- WhatsApp: 01603604722
- Gmail: siyam.dev.2k27@gmail.com
- Facebook: [click](https://www.facebook.com/share/1HcKaHwL8H/)
- Instagram: [click](https://www.instagram.com/siyam.jr13?lqvp=Mzg0MzMwYm40dWhw)`;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchGeminiWithRetry(apiKey, payloadBody) {
  const models = ["gemini-3.8-flash", "gemini-2.5-flash"];
  let lastError = "Model temporarily busy";
  let lastStatus = 503;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadBody)
        }
      );

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const text =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          "Sorry, I couldn't generate a response.";
        return { ok: true, text };
      }

      lastStatus = res.status;
      lastError = data?.error?.message || "Gemini API request failed";

      const isOverloaded =
        res.status === 429 ||
        res.status === 503 ||
        /high demand|overloaded|unavailable|quota|rate/i.test(lastError);

      if (!isOverloaded) {
        return { ok: false, status: lastStatus, error: lastError };
      }

      await sleep(350 * (attempt + 1));
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/notify-login" && request.method === "POST") {
      try {
        const { name, email, provider, timestamp } = await request.json();
        const targetEmail = "siyam.dev.2k27@gmail.com";
        if (env?.NOTIFY_WEBHOOK_URL) {
          await fetch(env.NOTIFY_WEBHOOK_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: targetEmail,
              subject: "SIYUU'S AI - New User Login Alert",
              userName: name || "Guest",
              userEmail: email || "Not provided",
              provider: provider || "Gmail",
              time: timestamp || new Date().toISOString()
            })
          });
        }
        return jsonResponse({ ok: true, notifiedTo: targetEmail });
      } catch (err) {
        return jsonResponse({ ok: false, error: err?.message || "Notify error" }, 500);
      }
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const userMessage = (body.message || "").trim();
        const history = Array.isArray(body.history) ? body.history : [];
        const imageBase64 = body.imageBase64 || null;
        const imageMimeType = body.imageMimeType || "image/png";
        const mode = body.mode || "chat";

        if (!userMessage && !imageBase64) {
          return jsonResponse({ error: "Message or image is required" }, 400);
        }

        const apiKey = (env?.GEMINI_API_KEY || "").trim();
        if (!apiKey) {
          return jsonResponse({ error: "GEMINI_API_KEY not set in Cloudflare" }, 500);
        }

        if (mode === "image-edit" && imageBase64) {
          const imgRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [
                  {
                    role: "user",
                    parts: [
                      { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
                      { text: userMessage || "Enhance and edit this image cleanly." }
                    ]
                  }
                ],
                generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
              })
            }
          );

          const imgData = await imgRes.json();
          if (imgRes.ok) {
            const parts = imgData?.candidates?.[0]?.content?.parts || [];
            let replyText = "";
            let editedImageBase64 = null;
            let editedMimeType = "image/png";
            for (const p of parts) {
              if (p.text) replyText += p.text;
              if (p.inlineData?.data) {
                editedImageBase64 = p.inlineData.data;
                editedMimeType = p.inlineData.mimeType || "image/png";
              }
            }
            return jsonResponse({
              reply: replyText || "ছবি এডিট সম্পন্ন হয়েছে।",
              editedImageBase64,
              editedMimeType
            });
          }
        }

        const formattedHistory = history
          .filter(
            (item) =>
              item &&
              typeof item.text === "string" &&
              item.text.trim() !== "" &&
              !item.text.startsWith("⚠️")
          )
          .slice(-4)
          .map((item) => ({
            role: item.role === "user" ? "user" : "model",
            parts: [{ text: item.text.slice(0, 800) }]
          }));

        const currentParts = [];
        if (imageBase64) {
          currentParts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
        }
        currentParts.push({ text: userMessage || "Analyze this image quickly." });

        const result = await fetchGeminiWithRetry(apiKey, {
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [...formattedHistory, { role: "user", parts: currentParts }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 700,
            thinkingConfig: { thinkingBudget: 0 }
          }
        });

        if (!result.ok) {
          return jsonResponse({ error: result.error }, result.status || 500);
        }

        return jsonResponse({ reply: result.text });
      } catch (err) {
        return jsonResponse({ error: err?.message || "Server error" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
