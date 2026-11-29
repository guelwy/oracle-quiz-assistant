import { Router } from "express";
import {
  askOpenRouter,
  getAllowedModels,
  getVisionModels
} from "../services/openrouter.js";
import { buildTutorMessages } from "../prompts/tutor.js";

const router = Router();
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function parseImages(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 1) {
    const error = new Error("Envie no máximo uma captura por análise.");
    error.status = 400;
    throw error;
  }

  return value.map((image) => {
    if (!image || !ALLOWED_IMAGE_TYPES.has(image.mimeType) || typeof image.data !== "string") {
      const error = new Error("Formato de imagem inválido. Use JPEG, PNG ou WEBP.");
      error.status = 400;
      throw error;
    }
    const data = image.data.replace(/^data:image\/(?:jpeg|png|webp);base64,/i, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      const error = new Error("A captura contém dados inválidos.");
      error.status = 400;
      throw error;
    }
    const bytes = Buffer.from(data, "base64");
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
      const error = new Error("A captura deve ter até 3 MB.");
      error.status = 413;
      throw error;
    }
    return { mimeType: image.mimeType, data: bytes.toString("base64") };
  });
}

router.get("/models", (_req, res) => {
  res.json({
    models: getAllowedModels(),
    visionModels: getVisionModels()
  });
});

router.post("/", async (req, res, next) => {
  try {
    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    const alternatives = Array.isArray(req.body?.alternatives)
      ? req.body.alternatives
          .filter((item) => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];
    const images = parseImages(req.body?.images);

    if (!question && images.length === 0) {
      return res.status(400).json({ error: "Escreva um contexto ou selecione uma captura para analisar." });
    }
    if (question.length > 8000 || alternatives.some((item) => item.length > 1000)) {
      return res.status(413).json({ error: "O texto excede o limite permitido." });
    }
    if (images.length && req.body?.practiceModeConfirmed !== true) {
      return res.status(403).json({
        error: "Confirme que a captura é material de estudo ou prática antes de enviar uma imagem."
      });
    }

    const allowedModels = images.length ? getVisionModels() : getAllowedModels();
    if (!allowedModels.length) {
      return res.status(400).json({
        error: images.length
          ? "Nenhum modelo com visão foi configurado em OPENROUTER_VISION_MODELS."
          : "Nenhum modelo foi configurado em OPENROUTER_MODELS."
      });
    }

    const compare = req.body?.mode === "compare";
    const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";
    const configuredDefault = process.env.DEFAULT_MODEL || allowedModels[0];
    const selectedModel = allowedModels.includes(requestedModel)
      ? requestedModel
      : (allowedModels.includes(configuredDefault) ? configuredDefault : allowedModels[0]);

    const messages = buildTutorMessages({
      question,
      alternatives,
      images,
      modelMode: compare ? "compare" : "tutor"
    });

    if (!compare) {
      // Single mode now fails over to the next configured compatible model.
      // This prevents one unavailable/empty model from blocking the whole analysis.
      const fallbackOrder = [
        selectedModel,
        ...allowedModels.filter((model) => model !== selectedModel)
      ];
      const failures = [];

      for (const model of fallbackOrder) {
        try {
          const result = await askOpenRouter({ model, messages });
          return res.json({
            mode: "single",
            model,
            answer: result.answer,
            usage: result.usage,
            disclaimer: "Use a explicação para estudar e confira o conteúdo com seu material didático."
          });
        } catch (error) {
          console.error(`[Oracle Quiz] Falha no modelo ${model}:`, error?.message || error);
          failures.push({ model, error: error?.message || "Falha ao consultar o modelo." });
        }
      }

      return res.status(502).json({
        error: "Nenhum dos modelos configurados conseguiu concluir a análise.",
        details: failures
      });
    }

    const modelsToRun = allowedModels.slice(0, 4);
    if (modelsToRun.length < 2) {
      return res.status(400).json({ error: "Configure pelo menos dois modelos compatíveis para comparar." });
    }

    const results = await Promise.allSettled(modelsToRun.map(async (model) => ({
      model,
      ...(await askOpenRouter({ model, messages }))
    })));

    const analyses = results.map((result, index) => result.status === "fulfilled"
      ? { model: result.value.model, answer: result.value.answer, usage: result.value.usage }
      : {
          model: modelsToRun[index],
          error: result.reason?.message || "Este modelo não conseguiu concluir a análise."
        });

    if (analyses.every((item) => item.error)) {
      return res.status(502).json({
        error: "Nenhum modelo concluiu a análise.",
        details: analyses.map(({ model, error }) => ({ model, error }))
      });
    }

    return res.json({ mode: "compare", analyses });
  } catch (error) {
    next(error);
  }
});

export default router;
