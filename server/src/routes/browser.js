import { Router } from "express";
import browserManager from "../services/browser/browser-manager.js";

const router = Router();

router.get("/status", async (_req, res, next) => {
  try {
    res.json(await browserManager.getStatus());
  } catch (error) {
    next(error);
  }
});

router.post("/start", async (_req, res, next) => {
  try {
    res.status(200).json(await browserManager.start());
  } catch (error) {
    next(error);
  }
});

router.post("/navigate", async (req, res, next) => {
  try {
    res.json(await browserManager.navigate(req.body?.url));
  } catch (error) {
    next(error);
  }
});

router.post("/stop", async (_req, res, next) => {
  try {
    res.json(await browserManager.stop());
  } catch (error) {
    next(error);
  }
});

export default router;
