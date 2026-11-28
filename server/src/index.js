import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import analyzeRouter from "./routes/analyze.js";

const app = express();
const port = Number(process.env.PORT || 8787);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      origin === "null" ||
      origin.startsWith("chrome-extension://") ||
      origin.startsWith("moz-extension://") ||
      origin.startsWith("http://localhost") ||
      origin.startsWith("http://127.0.0.1")
    ) {
      return callback(null, true);
    }
    return callback(new Error("Origem não permitida."));
  }
}));
app.use(express.json({ limit: "5mb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/health", (_req, res) => res.json({ status: "ok", version: "0.2.0" }));
app.use("/api/analyze", analyzeRouter);

app.use((error, _req, res, _next) => {
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error("[server]", error.message);
  res.status(status).json({
    error: status >= 500
      ? "Não foi possível concluir a análise. Verifique o servidor e tente novamente."
      : error.message
  });
});

app.listen(port, "127.0.0.1", () => {
  console.log(\`Oracle Quiz Assistant API ativa em http://127.0.0.1:\${port}\`);
});
