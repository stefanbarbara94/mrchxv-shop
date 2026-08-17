/**
 * Makito B2B API client.
 *
 * THE ONLY FILE THAT TALKS TO MAKITO. Everything else goes through this,
 * so when Makito changes something, one file changes.
 *
 * Endpoints confirmed from Makito's official Postman collection
 * (data.makito.es/apis_b2b/postman.json):
 *   POST /access/auth/login                      { clientId, clientSecret } -> { token }
 *   GET  /catalog/files?format=JSON&lang=..      full catalogue feed
 *   GET  /catalog/assets/{ref}/{type}/{file}     product images
 *   GET  /stock/files?format=JSON                stock feed
 *   GET  /price-list/files?format=JSON           cost price feed
 *   GET  /print-price-list/files?format=JSON     decoration price feed
 *   GET  /print-config/files?format=JSON&lang=.. decoration config
 *   POST /orders                                 place order (used later, admin-only)
 *   GET  /orders/sales-order | /deliveries | /billings
 */

const BASE = process.env.MAKITO_BASE_URL ?? "https://apis.makito.es";
const LANG = process.env.MAKITO_LANG ?? "en";

const TIMEOUT_MS = 60_000; // the file feeds are large
const MAX_RETRIES = 3; // idempotent GETs only — POSTs are never retried

type Token = { value: string; fetchedAt: number };
let cachedToken: Token | null = null;
// Makito's docs don't state token lifetime; re-login after 25 minutes to be
// safe. TODO: confirm expiry from the JWT `exp` claim on a real token.
const TOKEN_TTL_MS = 25 * 60 * 1000;

async function login(): Promise<string> {
  const clientId = process.env.MAKITO_CLIENT_ID;
  const clientSecret = process.env.MAKITO_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "MAKITO_CLIENT_ID / MAKITO_CLIENT_SECRET are not set. Add them to .env."
    );
  }
  const res = await fetchWithTimeout(`${BASE}/access/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!res.ok) {
    throw new Error(`Makito login failed: ${res.status} ${await safeText(res)}`);
  }
  const data = (await res.json()) as { token?: string };
  if (!data.token) throw new Error("Makito login returned no token.");
  cachedToken = { value: data.token, fetchedAt: Date.now() };
  return data.token;
}

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() - cachedToken.fetchedAt < TOKEN_TTL_MS) {
    return cachedToken.value;
  }
  return login();
}

function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  return fetch(url, { ...init, signal: controller.signal, cache: "no-store" }).finally(
    () => clearTimeout(timer)
  );
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "<unreadable body>";
  }
}

/** Authenticated GET with retry/backoff and one automatic re-login on 401. */
async function authedGet(path: string): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const token = await getToken();
      const res = await fetchWithTimeout(`${BASE}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        cachedToken = null; // token expired — re-login and retry
        continue;
      }
      if (res.ok) return res;
      // 5xx: worth retrying. 4xx (other than 401): not.
      if (res.status < 500) {
        throw new Error(`Makito ${path} -> ${res.status} ${await safeText(res)}`);
      }
      lastError = new Error(`Makito ${path} -> ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, attempt * 1500)); // backoff
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

// ── Feeds ────────────────────────────────────────────────────────────────────

export async function getCatalog(): Promise<unknown> {
  const res = await authedGet(`/catalog/files?format=JSON&lang=${LANG}`);
  return res.json();
}

export async function getStock(): Promise<unknown> {
  const res = await authedGet(`/stock/files?format=JSON`);
  return res.json();
}

export async function getPriceList(): Promise<unknown> {
  const res = await authedGet(`/price-list/files?format=JSON`);
  return res.json();
}

export async function getPrintPriceList(): Promise<unknown> {
  const res = await authedGet(`/print-price-list/files?format=JSON`);
  return res.json();
}

export async function getPrintConfig(): Promise<unknown> {
  const res = await authedGet(`/print-config/files?format=JSON&lang=${LANG}`);
  return res.json();
}

/**
 * Streams a product/variant image. Main-product images are 3 segments
 * (ref/type/file); variant images have an extra variant-id segment
 * (ref/variantId/type/file) — so this takes the path as-is rather than
 * assuming a fixed shape.
 */
export async function getCatalogAsset(pathSegments: string[]): Promise<Response> {
  return authedGet(`/catalog/assets/${pathSegments.map(encodeURIComponent).join("/")}`);
}

/** Same idea as getCatalogAsset, but print-config's images live under a different base path. */
export async function getPrintConfigAsset(pathSegments: string[]): Promise<Response> {
  return authedGet(`/print-config/assets/${pathSegments.map(encodeURIComponent).join("/")}`);
}

// ── Orders (admin-triggered only — a shop visitor can never reach this) ─────

export type MakitoOrderItem = {
  variant: string;
  quantity: number;
  printingJobs?: { area: string; technique: string; colors: string }[];
};

export async function createOrder(customerOrder: string, items: MakitoOrderItem[]) {
  const token = await getToken();
  // Deliberately NO retry: order creation is not idempotent.
  const res = await fetchWithTimeout(`${BASE}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ customerOrder, items }),
  });
  if (!res.ok) {
    throw new Error(`Makito order failed: ${res.status} ${await safeText(res)}`);
  }
  return res.json();
}
