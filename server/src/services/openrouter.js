const BASE_URL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";
const MAX_OUTPUT_TOKENS = Number.parseInt(process.env.OPENROUTER_MAX_TOKENS || "512", 10);

function parseModelList(value, fallback = []) {
  return (value || fallback.join(","))
    .split(",")
    .map((model) => model.trim())
    .filter(Boolean);
}

export function getAllowedModels() {
  return [...new Set(parseModelList(process.env.OPENROUTER_MODELS, [
    "google/gemma-4-26b-a4b-it:free",
    "openrouter/free",
    "google/gemini-3.1-flash-lite"
  ]))];
}

export function getVisionModels() {
  const allowed = new Set(getAllowedModels());
  return [...new Set(parseModelList(process.env.OPENROUTER_VISION_MODELS, [
    "google/gemma-4-26b-a4b-it:free",
    "openrouter/free",
    "google/gemini-3.1-flash-lite"
  ]))]
    .filter((model) => allowed.has(model));
}

export async function askOpenRouter({ model, messages }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey === "coloque_sua_chave_aqui") {
    const error = new Error("OPENROUTER_API_KEY não configurada no servidor.");
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL || "http://127.0.0.1:8787",
      "X-Title": process.env.APP_NAME || "Oracle Quiz Assistant"
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: Number.isInteger(MAX_OUTPUT_TOKENS) && MAX_OUTPUT_TOKENS > 0
        ? Math.min(MAX_OUTPUT_TOKENS, 512)
        : 512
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
  const normalizedAnswer = Array.isArray(answer)
    ? answer.map((part) => part?.text || "").join("\n")
    : answer;

  if (typeof normalizedAnswer !== "string" || !normalizedAnswer.trim()) {
    const error = new Error("O modelo não retornou uma resposta textual.");
    error.status = 502;
    throw error;
  }

  return { answer: normalizedAnswer.trim(), usage: payload.usage || null };
}
