const SYSTEM_PROMPT =
  "Bạn là một trợ lý AI thân thiện. Trả lời bằng tiếng Việt (trừ khi người dùng viết ngôn ngữ khác), " +
  "ngắn gọn, dễ hiểu, trả lời đúng trọng tâm câu hỏi.";

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }
  if (!process.env.GEMINI_API_KEY) {
    return { statusCode: 500, body: JSON.stringify({ error: "Chưa cài GEMINI_API_KEY trên Netlify." }) };
  }

  let messages;
  try {
    messages = JSON.parse(event.body).messages;
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Dữ liệu không hợp lệ." }) };
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    return { statusCode: 400, body: JSON.stringify({ error: "Thiếu tin nhắn." }) };
  }

  const contents = messages.slice(-20).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "").slice(0, 4000) }],
  }));

  try {
    const res = await fetch(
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
    const data = await res.json();
    if (!res.ok) {
      const msg = res.status === 429
        ? "Đã hết lượt dùng miễn phí tạm thời, thử lại sau ít phút."
        : data.error?.message || "Lỗi từ API.";
      return { statusCode: res.status, body: JSON.stringify({ error: msg }) };
    }
    const parts = data.candidates?.[0]?.content?.parts || [];
    const reply = parts.map((p) => p.text || "").join("\n").trim();
    if (!reply) {
      return { statusCode: 200, headers: { "content-type": "application/json" },
        body: JSON.stringify({ reply: "Mình không trả lời được câu này, bạn thử hỏi cách khác nhé." }) };
    }
    return { statusCode: 200, headers: { "content-type": "application/json" }, body: JSON.stringify({ reply }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: "Không kết nối được tới AI." }) };
  }
};
