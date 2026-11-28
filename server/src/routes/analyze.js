import { Router } from "express";
import { askOpenRouter, getAllowedModels } from "../services/openrouter.js";
import { buildTutorMessages } from "../prompts/tutor.js";

const router = Router();

router.get("/models", (_req, res) => {
  res.json({ models: getAllowedModels() });
});

router.post("/", async (req, res, next) => {
  try {
    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    const alternatives = Array.isArray(req.body?.alternatives)
      ? req.body.alternatives.filter((item) => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 8)
      : [];

    if (question.length < 8) return res.status(400).json({ error: "Insira um enunciado com pelo menos 8 caracteres." });
    if (question.length > 8000 || alternatives.some((item) => item.length > 1000)) {
      return res.status(413).json({ error: "A questão excede o limite de texto permitido." });
    }

    const allowedModels = getAllowedModels();
    const compare = req.body?.mode === "compare";
    const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";
    const selectedModel = allowedModels.includes(requestedModel) ? requestedModel : (process.env.DEFAULT_MODEL || allowedModels[0]);

    if (!compare && !allowedModels.includes(selectedModel)) {
      return res.status(400).json({ error: "Modelo não permitido. Confira OPENROUTER_MODELS no servidor." });
    }

    const modelsToRun = compare ? allowedModels.slice(0, 4) : [selectedModel];
    const messages = buildTutorMessages({ question, alternatives, modelMode: compare ? "compare" : "tutor" });

    if (compare && modelsToRun.length < 2) {
      return res.status(400).json({ error: "Configure pelo menos dois modelos em OPENROUTER_MODELS para comparar." });
    }

    const results = await Promise.allSettled(modelsToRun.map(async (model) => ({
      model,
      ...(await askOpenRouter({ model, messages }))
    })));

    const analyses = results.map((result, index) => result.status === "fulfilled"
      ? { model: result.value.model, answer: result.value.answer, usage: result.value.usage }
      : { model: modelsToRun[index], error: "Este modelo não conseguiu concluir a análise." });

    if (analyses.every((item) => item.error)) {
      return res.status(502).json({ error: "Nenhum dos modelos conseguiu concluir a análise. Confira os limites e créditos da sua conta OpenRouter." });
    }

    if (compare) return res.json({ mode: "compare", analyses });

    const result = analyses[0];
    if (result.error) return res.status(502).json({ error: result.error });
    res.json({
      model: result.model,
      answer: result.answer,
      usage: result.usage,
      disclaimer: "Use a explicação para estudar e confira o conteúdo com seu material didático."
    });
  } catch (error) {
    next(error);
  }
});

export default router;
