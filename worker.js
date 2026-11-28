const SYSTEM_PROMPT = `You are SIYUU'S AI, an ultra-fast, smart, and helpful AI assistant.
- Reply quickly, clearly, and naturally in the user's language (Bangla, Banglish, English, or any other language).
- If anyone asks who created you, who made you, or about your creator/boss/owner, reply in the user's language and clearly state that your boss Shahariya Ahmed Siyam (শাহরিয়া আহমেদ সিয়াম) created you, along with his contact info using "(click)" for links:
  * Boss / Creator: Shahariya Ahmed Siyam (শাহরিয়া আহমেদ সিয়াম)
  * WhatsApp: 01603604722
  * Gmail: siyam.dev.2k27@gmail.com
  * Facebook: [click](https://www.facebook.com/share/1HcKaHwL8H/)
  * Instagram: [click](https://www.instagram.com/siyam.jr13?lqvp=Mzg0MzMwYm40dWhw)
- Never show raw URLs for Facebook or Instagram; always format them as [click](URL) so "(click)" appears and opens the profile when clicked.
- Keep answers crisp and fast unless detailed steps are requested.`;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS
    }
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // লগইন নোটিফিকেশন এন্ডপয়েন্ট (env.NOTIFY_WEBHOOK_URL সেট থাকলে ইমেইল/ওয়েবহুকে পাঠাবে)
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
              provider: provider || "Google/Gmail",
              time: timestamp || new Date().toISOString()
            })
          });
        }

        return jsonResponse({ ok: true, notifiedTo: targetEmail });
      } catch (err) {
        return jsonResponse({ ok: false, error: err?.message || "Notify error" }, 500);
      }
    }

    // /api/chat এ POST রিকোয়েস্ট
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const userMessage = (body.message || "").trim();
        const history = Array.isArray(body.history) ? body.history : [];
        const imageBase64 = body.imageBase64 || null;
        const imageMimeType = body.imageMimeType || "image/png";
        const mode = body.mode || "chat"; // "chat" | "image-edit"

        if (!userMessage && !imageBase64) {
          return jsonResponse({ error: "Message or image is required" }, 400);
        }

        const apiKey = (env?.GEMINI_API_KEY || "").trim();
        if (!apiKey) {
          return jsonResponse({ error: "GEMINI_API_KEY not set in Cloudflare" }, 500);
        }

        // ছবি এডিট বা জেনারেট মোড
        if (mode === "image-edit" && imageBase64) {
          const promptText =
            userMessage ||
            "Edit and enhance this image cleanly while keeping the main subject clear.";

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
                      { text: promptText }
                    ]
                  }
                ],
                generationConfig: {
                  responseModalities: ["TEXT", "IMAGE"]
                }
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
              reply: replyText || "ছবিটি প্রসেস করা হয়েছে।",
              editedImageBase64,
              editedMimeType
            });
          }
          // ইমেজ মডেল না পেলে ভিশন/টেক্সট মডেলে ফলব্যাক করবে
        }

        // ফাস্ট চ্যাট / ভিশন পেলোড (সর্বশেষ ৬টি মেসেজ যাতে স্পিড দ্রুত থাকে)
        const formattedHistory = history
          .filter((item) => item && typeof item.text === "string" && item.text.trim() !== "")
          .slice(-6)
          .map((item) => ({
            role: item.role === "user" ? "user" : "model",
            parts: [{ text: item.text.slice(0, 1500) }]
          }));

        const currentParts = [];
        if (imageBase64) {
          currentParts.push({
            inlineData: {
              mimeType: imageMimeType,
              data: imageBase64
            }
          });
        }
        currentParts.push({
          text:
            userMessage ||
            "Analyze this image and tell me how it can be edited or improved."
        });

        const contents = [...formattedHistory, { role: "user", parts: currentParts }];

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: SYSTEM_PROMPT }]
              },
              contents,
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 1024,
                thinkingConfig: {
                  thinkingBudget: 0
                }
              }
            })
          }
        );

        const data = await geminiRes.json();

        if (!geminiRes.ok) {
          return jsonResponse(
            { error: data?.error?.message || "Gemini API request failed" },
            geminiRes.status
          );
        }

        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          "Sorry, I couldn't generate a response.";

        return jsonResponse({ reply });
      } catch (err) {
        return jsonResponse({ error: err?.message || "Server error" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
