import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { BrowserManager, parseAllowedOrigins, validateNavigationUrl, validateRequestTarget } from "../src/services/browser/browser-manager.js";

test("parseAllowedOrigins accepts exact HTTP and HTTPS origins", () => {
  assert.deepEqual([...parseAllowedOrigins("http://127.0.0.1:3000,https://practice.example")],
    ["http://127.0.0.1:3000", "https://practice.example"]);
});
test("parseAllowedOrigins rejects paths and unsupported protocols", () => {
  assert.throws(() => parseAllowedOrigins("https://practice.example/path"));
  assert.throws(() => parseAllowedOrigins("file:///tmp/test"));
});
test("navigation only accepts explicitly allowed origins", () => {
  const allowed = new Set(["http://127.0.0.1:3000"]);
  assert.equal(validateNavigationUrl("http://127.0.0.1:3000/lesson/1", allowed), "http://127.0.0.1:3000/lesson/1");
  assert.throws(() => validateNavigationUrl("https://example.com", allowed), { status: 403 });
  assert.throws(() => validateNavigationUrl("http://127.0.0.1.attacker.example", allowed), { status: 403 });
  assert.throws(() => validateNavigationUrl("javascript:alert(1)", allowed), { status: 400 });
});
test("request target validation blocks DNS rebinding and private network destinations", async () => {
  const allowed = new Set(["http://127.0.0.1:3000"]);
  await assert.doesNotReject(() => validateRequestTarget("http://127.0.0.1:3000/", allowed));
  await assert.rejects(() => validateRequestTarget("http://private.attacker.example/", allowed,
    async () => [{ address: "10.0.0.8", family: 4 }]));
  await assert.rejects(() => validateRequestTarget("http://192.168.1.1/", allowed));
  await assert.rejects(() => validateRequestTarget("https://private-v6.example/", allowed,
    async () => [{ address: "fd00::1", family: 6 }]));
  await assert.doesNotReject(() => validateRequestTarget("https://public-v6.example/", allowed,
    async () => [{ address: "2606:4700:4700::1111", family: 6 }]));
  await assert.doesNotReject(() => validateRequestTarget("https://cdn.example/assets.js", allowed,
    async () => [{ address: "8.8.8.8", family: 4 }]));
});
test("manager enforces allowlist on browser document requests", async () => {
  const events = new EventEmitter();
  let handler;
  let currentUrl = "about:blank";
  const page = { isClosed: () => false, title: async () => "Test", url: () => currentUrl,
    goto: async (url) => { currentUrl = url; } };
  const context = { newPage: async () => page, route: async (_pattern, callback) => { handler = callback; } };
  const browser = { newContext: async () => context, on: events.on.bind(events), close: async () => events.emit("disconnected") };
  const manager = new BrowserManager({ allowedOrigins: new Set(["http://127.0.0.1:3000"]),
    chromium: { launch: async () => browser } });
  await manager.start();
  let aborted = false;
  await handler({ request: () => ({ isNavigationRequest: () => true, resourceType: () => "document",
    url: () => "https://outside.example/" }), abort: async () => { aborted = true; }, continue: async () => {} });
  assert.equal(aborted, true);
  await manager.stop();
});
test("manager starts a visible browser, navigates and stops", async () => {
  const events = new EventEmitter(); let currentUrl = "about:blank";
  const page = { isClosed: () => false, title: async () => "Test page", url: () => currentUrl,
    goto: async (url) => { currentUrl = url; } };
  const context = { newPage: async () => page, route: async () => {} };
  const browser = { newContext: async () => context, on: events.on.bind(events), close: async () => events.emit("disconnected") };
  let launchOptions;
  const manager = new BrowserManager({ allowedOrigins: new Set(["http://127.0.0.1:3000"]),
    chromium: { launch: async (options) => { launchOptions = options; return browser; } } });
  const started = await manager.start();
  assert.equal(started.running, true); assert.equal(launchOptions.headless, false);
  const navigated = await manager.navigate("http://127.0.0.1:3000/");
  assert.equal(navigated.pageUrl, "http://127.0.0.1:3000/");
  assert.equal(navigated.pageTitle, "Test page");
  assert.equal((await manager.stop()).running, false);
});
