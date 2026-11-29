import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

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

function isNonPublicIpv4(address) {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b, c] = octets;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 168))
    || (a === 198 && (b === 18 || b === 19 || b === 51))
    || (a === 203 && b === 0 && c === 113);
}

function isNonPublicIpv6(address) {
  const value = address.toLowerCase().split("%")[0];
  if (value.startsWith("::ffff:")) {
    const mapped = value.slice(7);
    if (isIP(mapped) === 4) return isNonPublicIpv4(mapped);
    return true;
  }
  return value === "::" || value === "::1"
    || value.startsWith("fc") || value.startsWith("fd")
    || /^fe[89ab]/.test(value) || value.startsWith("ff")
    || value.startsWith("2001:db8");
}

export async function validateRequestTarget(value, allowedOrigins, resolver = lookup) {
  let url;
  try { url = new URL(value); } catch { throw createHttpError("Destino de rede inválido.", 403); }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw createHttpError("O navegador só pode acessar destinos HTTP/HTTPS.", 403);
  }

  // A private literal address is allowed only when its exact origin was explicitly allowlisted.
  if (allowedOrigins.has(url.origin) && isIP(url.hostname)) return true;
  if (url.hostname === "localhost" && allowedOrigins.has(url.origin)) return true;

  if (isIP(url.hostname)) {
    const blocked = isIP(url.hostname) === 4
      ? isNonPublicIpv4(url.hostname)
      : isNonPublicIpv6(url.hostname);
    if (blocked) throw createHttpError("Acesso a endereços de rede privados ou reservados foi bloqueado.", 403);
    return true;
  }

  let addresses;
  try { addresses = await resolver(url.hostname, { all: true, verbatim: true }); }
  catch { throw createHttpError("Não foi possível validar o endereço de rede do destino.", 403); }
  if (!addresses.length || addresses.some(({ address }) => (
    isIP(address) === 4 ? isNonPublicIpv4(address) : isNonPublicIpv6(address)
  ))) {
    throw createHttpError("O domínio resolve para um endereço privado ou reservado. Use um IP explícito autorizado para ambientes locais.", 403);
  }
  return true;
}

export class BrowserManager {
  constructor({ chromium = null, allowedOrigins = parseAllowedOrigins(), resolver = lookup } = {}) {
    this.chromium = chromium;
    this.allowedOrigins = allowedOrigins;
    this.resolver = resolver;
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
        try {
          const requestUrl = request.url();
          const parsed = new URL(requestUrl);
          if (request.isNavigationRequest() && request.resourceType() === "document") {
            validateNavigationUrl(requestUrl, this.allowedOrigins);
          }
          await validateRequestTarget(requestUrl, this.allowedOrigins, this.resolver);
        } catch {
          return route.abort("blockedbyclient");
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
    await validateRequestTarget(url, this.allowedOrigins, this.resolver);
    await this.page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    const finalUrl = this.page.url();
    if (finalUrl !== "about:blank") {
      validateNavigationUrl(finalUrl, this.allowedOrigins);
      await validateRequestTarget(finalUrl, this.allowedOrigins, this.resolver);
    }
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
