function createHttpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function parseAllowedOrigins(value = process.env.ORACLE_ALLOWED_ORIGINS || "") {
  return new Set(value.split(",").map((item) => item.trim()).filter(Boolean).map((item) => {
    let url;
    try { url = new URL(item); } catch {
      throw createHttpError(`Origem inválida em ORACLE_ALLOWED_ORIGINS: ${item}`, 500);
    }
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== item.replace(/\/$/, "")) {
      throw createHttpError(`Informe somente origens HTTP/HTTPS, sem caminhos: ${item}`, 500);
    }
    return url.origin;
  }));
}

export function validateNavigationUrl(value, allowedOrigins) {
  if (typeof value !== "string" || !value.trim()) throw createHttpError("Informe uma URL para abrir.");
  let url;
  try { url = new URL(value); } catch { throw createHttpError("A URL informada é inválida."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw createHttpError("Use uma URL HTTP ou HTTPS sem credenciais.");
  }
  if (!allowedOrigins.has(url.origin)) {
    throw createHttpError("Este endereço não está na lista de origens de teste autorizadas.", 403);
  }
  return url.toString();
}

export class BrowserManager {
  constructor({ chromium = null, allowedOrigins = parseAllowedOrigins() } = {}) {
    this.chromium = chromium;
    this.allowedOrigins = allowedOrigins;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.starting = false;
  }

  async loadChromium() {
    if (this.chromium) return this.chromium;
    if (process.env.VERCEL) throw createHttpError(
      "O Chromium persistente funciona no aplicativo desktop/local, não no ambiente serverless da Vercel.", 501
    );
    const { chromium } = await import("playwright");
    this.chromium = chromium;
    return chromium;
  }

  async start() {
    if (this.browser) return this.getStatus();
    if (this.starting) throw createHttpError("O Chromium já está iniciando.", 409);
    this.starting = true;
    try {
      const chromium = await this.loadChromium();
      this.browser = await chromium.launch({ headless: false, args: ["--no-first-run"] });
      this.context = await this.browser.newContext();
      await this.context.route("**/*", async (route) => {
        const request = route.request();
        if (request.isNavigationRequest() && request.resourceType() === "document") {
          try { validateNavigationUrl(request.url(), this.allowedOrigins); }
          catch { return route.abort("blockedbyclient"); }
        }
        return route.continue();
      });
      this.page = await this.context.newPage();
      this.browser.on("disconnected", () => this.reset());
      return this.getStatus();
    } catch (error) {
      const browser = this.browser;
      await this.reset();
      if (browser) await browser.close().catch(() => {});
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async navigate(value) {
    if (!this.page || !this.browser) throw createHttpError("Inicie o navegador antes de abrir uma página.", 409);
    const url = validateNavigationUrl(value, this.allowedOrigins);
    await this.page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    const finalUrl = this.page.url();
    if (finalUrl !== "about:blank") validateNavigationUrl(finalUrl, this.allowedOrigins);
    return this.getStatus();
  }

  async getStatus() {
    let title = null;
    if (this.page && !this.page.isClosed()) {
      try { title = await this.page.title(); } catch { title = null; }
    }
    return {
      running: Boolean(this.browser),
      pageUrl: this.page && !this.page.isClosed() ? this.page.url() : null,
      pageTitle: title
    };
  }

  async stop() {
    const browser = this.browser;
    await this.reset();
    if (browser) await browser.close().catch(() => {});
    return this.getStatus();
  }

  async reset() {
    this.page = null;
    this.context = null;
    this.browser = null;
  }
}
const browserManager = new BrowserManager();
export default browserManager;
