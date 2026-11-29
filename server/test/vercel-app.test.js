import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

test("serverless app serves health and rejects persistent Chromium startup", async (t) => {
  const previousVercel = process.env.VERCEL;
  const previousToken = process.env.ORACLE_LOCAL_API_TOKEN;
  process.env.VERCEL = "1";

  const { default: app } = await import("../src/index.js");
  assert.equal(app.get("trust proxy"), 1);

  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousToken === undefined) delete process.env.ORACLE_LOCAL_API_TOKEN;
    else process.env.ORACLE_LOCAL_API_TOKEN = previousToken;
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const health = await fetch(`${baseUrl}/health`, {
    headers: { "x-forwarded-for": "203.0.113.10" }
  });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok", version: "0.2.0" });

  delete process.env.ORACLE_LOCAL_API_TOKEN;
  const unconfigured = await fetch(`${baseUrl}/api/browser/status`);
  assert.equal(unconfigured.status, 503);

  const blockedOrigin = await fetch(`${baseUrl}/api/browser/status`, {
    headers: { origin: "https://attacker.example" }
  });
  assert.equal(blockedOrigin.status, 403);

  process.env.ORACLE_LOCAL_API_TOKEN = "test-local-token";
  const unauthorized = await fetch(`${baseUrl}/api/browser/status`);
  assert.equal(unauthorized.status, 401);

  const browserStatus = await fetch(`${baseUrl}/api/browser/status`, {
    headers: { "x-oracle-api-token": "test-local-token" }
  });
  assert.equal(browserStatus.status, 200);
  assert.equal((await browserStatus.json()).running, false);

  const browserStart = await fetch(`${baseUrl}/api/browser/start`, {
    method: "POST",
    headers: { "x-oracle-api-token": "test-local-token" }
  });
  assert.equal(browserStart.status, 501);

});
