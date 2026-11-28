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

    if (question.length < 8) {
      return res.status(400).json({ error: "Insira um enunciado com pelo menos 8 caracteres." });
    }
    if (question.length > 8000 || alternatives.some((item) => item.length > 1000)) {
      return res.status(413).json({ error: "A questão excede o limite de texto permitido." });
    }

    const allowedModels = getAllowedModels();
    const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";
    const model = allowedModels.includes(requestedModel) ? requestedModel : (process.env.DEFAULT_MODEL || allowedModels[0]);

    if (!allowedModels.includes(model)) {
      return res.status(400).json({ error: "Modelo não permitido. Confira OPENROUTER_MODELS no servidor." });
    }

    const messages = buildTutorMessages({
      question,
      alternatives,
      modelMode: req.body?.mode === "compare" ? "compare" : "tutor"
    });

    const result = await askOpenRouter({ model, messages });
    res.json({
      model,
      answer: result.answer,
      usage: result.usage,
      disclaimer: "Use a explicação para estudar e confira o conteúdo com seu material didático."
    });
  } catch (error) {
    next(error);
  }
});

export default router;
