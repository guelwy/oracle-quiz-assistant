const BASE_URL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";

export function getAllowedModels() {
  return (process.env.OPENROUTER_MODELS || "openai/gpt-4o-mini")
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
}

export async function askOpenRouter({ model, messages }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    const error = new Error("OPENROUTER_API_KEY não configurada no servidor.");
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL || "http://localhost:8787",
      "X-Title": process.env.APP_NAME || "Oracle Quiz Assistant"
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: 1400
    }),
    signal: AbortSignal.timeout(60000)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `OpenRouter respondeu com HTTP ${response.status}.`);
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }

  const answer = payload?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) {
    const error = new Error("O modelo não retornou uma resposta textual.");
    error.status = 502;
    throw error;
  }

  return { answer: answer.trim(), usage: payload.usage || null };
}
