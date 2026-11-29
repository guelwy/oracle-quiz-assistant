import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import analyzeRouter from "./routes/analyze.js";
import browserRouter from "./routes/browser.js";

const app = express();
const port = Number(process.env.PORT || 8787);

// Vercel terminates TLS and forwards the original client address.
app.set("trust proxy", process.env.VERCEL ? 1 : false);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      origin === "null" ||
      origin.startsWith("chrome-extension://") ||
      origin.startsWith("moz-extension://") ||
      origin.startsWith("http://localhost") ||
      origin.startsWith("http://127.0.0.1") ||
      (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`)
    ) {
      return callback(null, true);
    }
    return callback(new Error("Origem não permitida."));
  }
}));
app.use(express.json({ limit: "5mb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/", (_req, res) => {
  res.type("html").send(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#090b10">
  <title>Oracle Quiz Assistant</title>
</head>
<body style="margin:0;padding:48px 24px;background:#090b10;color:#f4f6fb;font-family:Arial,sans-serif">
  <main style="max-width:640px;margin:8vh auto;padding:32px;border:1px solid #252b38;border-radius:16px;background:#11151e">
    <p style="color:#8b9bb4;letter-spacing:.16em;font-size:12px">ORACLE QUIZ ASSISTANT</p>
    <h1 style="margin-bottom:8px">API em execução</h1>
    <p style="color:#b7c0d0;line-height:1.6">O servidor está ativo. A interface flutuante do Oracle é iniciada pelo aplicativo desktop.</p>
    <p><a href="/health" style="color:#91baff">Verificar status do servidor</a></p>
  </main>
</body>
</html>`);
});

app.get("/health", (_req, res) => res.json({ status: "ok", version: "0.2.0" }));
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

// Vercel imports the Express app as a serverless function. Local desktop mode
// starts a persistent HTTP server so the Electron app can call localhost.
if (!process.env.VERCEL) {
  app.listen(port, "127.0.0.1", () => {
    console.log(`Oracle Quiz Assistant API ativa em http://127.0.0.1:${port}`);
  });
}

export default app;
