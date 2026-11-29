import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import analyzeRouter from "./routes/analyze.js";
import browserRouter from "./routes/browser.js";

const app = express();
const port = Number(process.env.PORT || 8787);
app.set("trust proxy", process.env.VERCEL ? 1 : false);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (origin === "null") return true; // Electron file:// origin; protected by local API token below.
  let parsed;
  try { parsed = new URL(origin); } catch { return false; }
  if (parsed.origin !== origin) return false;
  if (parsed.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) return true;
  return Boolean(process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`);
}

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    const error = new Error("Origem não permitida.");
    error.status = 403;
    return callback(error);
  }
}));
app.use(express.json({ limit: "5mb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));

function requireLocalApiToken(req, res, next) {
  const expected = process.env.ORACLE_LOCAL_API_TOKEN;
  if (!expected) return res.status(503).json({
    error: process.env.VERCEL
      ? "API protegida: configure ORACLE_LOCAL_API_TOKEN no ambiente da Vercel."
      : "Token local da API não foi inicializado."
  });
  const provided = req.get("x-oracle-api-token") || "";
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return res.status(401).json({ error: "Autenticação local inválida." });
  }
  return next();
}

app.get("/", (_req, res) => res.json({ name: "Oracle Quiz Assistant API", status: "ok" }));
app.get("/health", (_req, res) => res.json({ status: "ok", version: "0.2.0" }));
app.use("/api", requireLocalApiToken);
app.use("/api/analyze", analyzeRouter);
app.use("/api/browser", browserRouter);

app.use((error, _req, res, _next) => {
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error("[server]", error.message);
  res.status(status).json({
    error: status >= 500
      ? "Não foi possível concluir a solicitação. Verifique o servidor e tente novamente."
      : error.message
  });
});

if (!process.env.VERCEL) {
  app.listen(port, "127.0.0.1", () => {
    console.log(`Oracle Quiz Assistant API ativa em http://127.0.0.1:${port}`);
  });
}
export default app;
