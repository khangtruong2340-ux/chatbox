const SYSTEM_PROMPT =
  "Bạn là một trợ lý AI thân thiện. Trả lời bằng tiếng Việt (trừ khi người dùng viết ngôn ngữ khác), " +
  "ngắn gọn, dễ hiểu, trả lời đúng trọng tâm câu hỏi.";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "Chưa cài GEMINI_API_KEY." });
  }

  const messages = req.body && req.body.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Thiếu tin nhắn." });
  }

  const contents = messages.slice(-20).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "").slice(0, 4000) }],
  }));

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 1000 },
        }),
      }
    );
    const data = await r.json();
    if (!r.ok) {
      const msg = r.status === 429
        ? "Đã hết lượt dùng miễn phí tạm thời, thử lại sau ít phút."
        : (data.error && data.error.message) || "Lỗi từ API.";
      return res.status(r.status).json({ error: msg });
    }
    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const reply = parts.map((p) => p.text || "").join("\n").trim();
    return res.status(200).json({
      reply: reply || "Mình không trả lời được câu này, bạn thử hỏi cách khác nhé.",
    });
  } catch (e) {
    return res.status(500).json({ error: "Không kết nối được tới AI." });
  }
};
