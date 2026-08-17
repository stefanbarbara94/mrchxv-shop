/**
 * Feed field mapping — Makito JSON -> our shapes.
 *
 * CATALOGUE MAPPING CONFIRMED against a real sample (2026-07) — see the
 * shape notes below. PRICE-LIST and STOCK mapping are STILL GUESSES until
 * real samples are checked (run `npm run dump`, send price-list.json and
 * stock.json, and this file gets a second pass).
 *
 * Confirmed catalogue product shape (one row per product):
 *   ref, web_reference, name, type, description (HTML), material,
 *   length/height/width/diameter (mm), image (full URL), detail_images[],
 *   categories: string[] like
 *     "Production > PRODUCTS > Drinkware > Thermos > Thermos"
 *   variants: [{
 *     variant_reference,      <- this is the sellable SKU
 *     variant_image, variant_thumbnail,
 *     variant_name,           <- Spanish, e.g. "Termo Tancher Rojo"
 *     variant_colorcode,      <- e.g. "003" — mapped to English below
 *     variant_size,           <- "000" means "no size" (one-size item)
 *   }]
 */

const ASSET_BASE_MARKER = "/catalog/assets/";
const PRINT_ASSET_BASE_MARKER = "/print-config/assets/";

export type NormalisedVariant = {
  sku: string;
  colour?: string;
  size?: string;
  image?: string; // path fragment for /api/image, e.g. "15246/15246003000/principal/5246-003-P.jpg"
  /**
   * The stock feed keys on a DIFFERENT id than the sellable SKU: it's
   * `ref + colorcode + size` concatenated (e.g. "15246" + "003" + "000" ->
   * "15246003000") — the same code used in variant image folder paths.
   * Confirmed by cross-checking samples/stock.json against the catalogue.
   */
  stockKey?: string;
};

export type NormalisedProduct = {
  ref: string;
  name: string;
  description?: string;
  productType?: string;
  makitoCategory?: string;
  composition?: string;
  dimensions?: string;
  capacity?: string;
  mainImage?: string; // path fragment for /api/image
  variants: NormalisedVariant[];
  raw: unknown;
};

export type NormalisedCostTier = {
  ref: string;
  minQty: number;
  cost: number;
};

export type NormalisedStock = {
  stockKey: string;
  stock: number;
};

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Feeds sometimes arrive as {products:[...]} / bare array — handle both. */
function asArray(feed: any, ...containerKeys: string[]): any[] {
  if (Array.isArray(feed)) return feed;
  for (const k of containerKeys) {
    if (Array.isArray(feed?.[k])) return feed[k];
  }
  if (feed && typeof feed === "object") {
    for (const v of Object.values(feed)) {
      if (Array.isArray(v)) return v as any[];
    }
  }
  return [];
}

/** "https://apis.makito.es/catalog/assets/15246/principal/5246-W.jpg" -> "15246/principal/5246-W.jpg" */
function assetPath(url?: string | null): string | undefined {
  if (!url) return undefined;
  const i = url.indexOf(ASSET_BASE_MARKER);
  return i === -1 ? undefined : url.slice(i + ASSET_BASE_MARKER.length);
}

/** Same idea, but for print-config's own image URLs (different prefix). */
function printAssetPath(url?: string | null): string | undefined {
  if (!url) return undefined;
  const i = url.indexOf(PRINT_ASSET_BASE_MARKER);
  return i === -1 ? undefined : url.slice(i + PRINT_ASSET_BASE_MARKER.length);
}

function stripHtml(html?: string | null): string | undefined {
  if (!html) return undefined;
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#\d+;/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text || undefined;
}

function buildDimensions(row: any): string | undefined {
  const mm = (n: unknown) => (typeof n === "number" ? n : undefined);
  const l = mm(row.length);
  const h = mm(row.height);
  const w = mm(row.width);
  const d = mm(row.diameter);
  if (d && h) return `Ø${d} × ${h} mm`;
  if (l && h && w) return `${l} × ${h} × ${w} mm`;
  if (h) return `${h} mm (height)`;
  return undefined;
}

/**
 * Colour comes from the LAST WORD of the Spanish variant_name — confirmed
 * pattern across the full catalogue (e.g. "Termo Tancher Rojo" -> Rojo,
 * "Bolígrafo Zardox Plateado" -> Plateado). This scales to every colour
 * automatically, instead of maintaining a lookup table per numeric code
 * (Makito uses 100+ codes — a fixed table would always be behind).
 * Unrecognised Spanish words still show up, just untranslated and
 * capitalised, rather than a cryptic "Colour 013".
 */
const SPANISH_COLOUR_WORDS: Record<string, string> = {
  blanco: "White",
  negro: "Black",
  rojo: "Red",
  verde: "Green",
  amarillo: "Yellow",
  naranja: "Orange",
  azul: "Blue",
  marino: "Navy",
  plateado: "Silver",
  plata: "Silver",
  dorado: "Gold",
  oro: "Gold",
  fucsia: "Fuchsia",
  gris: "Grey",
  rosa: "Pink",
  morado: "Purple",
  violeta: "Violet",
  turquesa: "Turquoise",
  beige: "Beige",
  marron: "Brown",
  "marrón": "Brown",
  lima: "Lime",
  coral: "Coral",
  granate: "Maroon",
  crema: "Cream",
  caqui: "Khaki",
  transparente: "Clear",
  multicolor: "Multicolour",
  natural: "Natural",
};

function colourFromVariantName(variantName?: string): string | undefined {
  if (!variantName) return undefined;
  const words = variantName.trim().split(/\s+/);
  const lastRaw = words[words.length - 1];
  if (!lastRaw) return undefined;
  const key = lastRaw.toLowerCase().replace(/[^a-zà-ÿ]/gi, "");
  if (!key) return undefined;
  const translated = SPANISH_COLOUR_WORDS[key];
  if (translated) return translated;
  // Untranslated but still readable — better than a numeric code.
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/**
 * These aren't real product categories — they're Makito's own cross-cutting
 * tags (new arrivals, promo flags, printing technique, regional line).
 * Never let one of these become a product's PRIMARY category, or lots of
 * unrelated products silently end up mis-filed under a fake "category".
 */
const NON_CATEGORY_TAGS = new Set([
  "Marking Techniques",
  "News",
  "Unique Offers",
  "Sustainable Items",
  "Spain Line",
  "Sublimation",
]);

/** Categories look like "Production > PRODUCTS > Drinkware > Thermos > Thermos". */
function topCategory(categories: unknown): string | undefined {
  if (!Array.isArray(categories)) return undefined;
  for (const c of categories) {
    if (typeof c !== "string") continue;
    const parts = c.split(">").map((s) => s.trim());
    const idx = parts.indexOf("PRODUCTS");
    const candidate = idx !== -1 ? parts[idx + 1] : undefined;
    if (candidate && !NON_CATEGORY_TAGS.has(candidate)) return candidate;
  }
  return undefined;
}

export function mapCatalog(feed: unknown): NormalisedProduct[] {
  const rows = asArray(feed, "products");
  const products: NormalisedProduct[] = [];

  for (const row of rows) {
    const ref = String(row.ref ?? "").trim();
    const name = row.name;
    if (!ref || !name) continue;

    const variantRows: any[] = Array.isArray(row.variants) ? row.variants : [];
    const variants: NormalisedVariant[] = variantRows
      .map((v) => {
        const colorcode = v.variant_colorcode ? String(v.variant_colorcode) : undefined;
        const size = v.variant_size ? String(v.variant_size) : undefined;
        return {
          sku: String(v.variant_reference ?? "").trim(),
          colour: colourFromVariantName(v.variant_name),
          size: size && size !== "000" ? size : undefined,
          image: assetPath(v.variant_image),
          stockKey: colorcode && size ? `${ref}${colorcode}${size}` : undefined,
        };
      })
      .filter((v: NormalisedVariant) => v.sku);

    if (variants.length === 0) variants.push({ sku: ref, image: assetPath(row.image) });

    products.push({
      ref,
      name: String(name),
      description: stripHtml(row.description),
      productType: row.type ? String(row.type) : undefined,
      makitoCategory: topCategory(row.categories),
      composition: row.material ?? undefined,
      dimensions: buildDimensions(row),
      mainImage: assetPath(row.image),
      variants,
      raw: row,
    });
  }
  return products;
}

// ── Price list: CONFIRMED against a real sample (2026-07) ──────────────────
// Shape: { priceList: [{ material, currency, baseQuantity, scales: [{quantity, amount}] }] }
// `material` = product ref. Each scale's `amount` is the price for a whole
// batch of `baseQuantity` pieces at that quantity break — so the per-piece
// cost is amount ÷ baseQuantity. Confirmed by the numbers declining
// consistently at higher quantity breaks across every sample row.

export function mapPriceList(feed: unknown): NormalisedCostTier[] {
  const rows = asArray(feed, "priceList");
  const tiers: NormalisedCostTier[] = [];

  for (const row of rows) {
    const ref = String(row.material ?? "").trim();
    const baseQuantity = Number(row.baseQuantity);
    if (!ref || !Number.isFinite(baseQuantity) || baseQuantity <= 0) continue;

    const scales: any[] = Array.isArray(row.scales) ? row.scales : [];
    for (const s of scales) {
      const minQty = Number(s.quantity);
      const amount = Number(s.amount);
      if (!Number.isFinite(minQty) || !Number.isFinite(amount)) continue;
      tiers.push({ ref, minQty, cost: amount / baseQuantity });
    }
  }
  return tiers;
}

// ── Stock: CONFIRMED against a real sample (2026-07) ────────────────────────
// Shape: { stocks: [{ material, quantity, availableDate? }] }
// `material` here is the CONCATENATED code (ref+colorcode+size — see
// NormalisedVariant.stockKey above), NOT the sellable SKU.
// A material can appear more than once: a row with no `availableDate` is
// stock available NOW; rows WITH an availableDate are incoming/future stock
// (a shipment landing later). We only count current stock — deliberately
// conservative, so the shop never promises stock that isn't there yet.

export function mapStock(feed: unknown): NormalisedStock[] {
  const rows = asArray(feed, "stocks");
  const byKey = new Map<string, number>();
  for (const row of rows) {
    if (row.availableDate) continue; // future stock — not counted yet
    const stockKey = String(row.material ?? "").trim();
    const quantity = Number(row.quantity);
    if (!stockKey || !Number.isFinite(quantity)) continue;
    byKey.set(stockKey, (byKey.get(stockKey) ?? 0) + quantity);
  }
  return [...byKey.entries()].map(([stockKey, stock]) => ({ stockKey, stock }));
}

/**
 * Turns a Makito category name directly into a URL-safe slug — no
 * translation table, no merging into a fixed set. "Technology And
 * Accessories" -> "technology-and-accessories". This is deliberate: Martin
 * wants the shop's categories to be exactly Makito's, so there's no
 * second, invented taxonomy to keep in sync or get confused by.
 */
export function slugifyCategory(makitoCategory?: string): string {
  if (!makitoCategory) return "uncategorised";
  const slug = makitoCategory
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");
  return slug || "uncategorised";
}

// ── Print config & pricing: CONFIRMED against real samples (2026-08) ───────
// Two feeds, joined by a shared numeric technique id:
//
//   print-config:  { products: [{ id (=ref), areas: [{ id, position, image,
//                     width, height, techniques }] }],
//                     positions: [{ id, description }],
//                     techniques: [{ id, description, category,
//                       maximumColors, fullColor, tiers }] }
//
//   print-price-list: { printPriceList: [{ id, prices: { minPrice, setupFee,
//                        additionalSetupFee, tiers: [{ threshold, price,
//                        additionalPrice }] } }] }
//
// An area's `techniques` field is a compact comma-separated string, each
// token either "TECHID(MAXCOLOURS)" or a bare "TECHID" (bare = full-colour,
// e.g. digital print — no discrete colour count applies). Confirmed by
// cross-checking against the `fullColor` flag on matching technique
// definitions.

export type NormalisedPrintArea = {
  ref: string; // product ref
  areaCode: string;
  positionId?: string;
  widthMm?: number;
  heightMm?: number;
  image?: string; // path fragment for /api/print-image
  techniqueRefs: { techniqueId: string; maxColours: number | null }[];
};

export type NormalisedPrintTechnique = {
  techniqueId: string;
  description: string;
  maximumColours?: number;
  fullColour: boolean;
};

export type NormalisedPrintPriceTier = {
  techniqueId: string;
  minQty: number;
  price: number;
  additionalPrice: number | null;
};

export type NormalisedPrintTechniquePricing = {
  techniqueId: string;
  minPrice: number | null;
  setupFee: number | null;
  additionalSetupFee: number | null;
};

function parseTechniqueTokens(
  raw: unknown
): { techniqueId: string; maxColours: number | null }[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const match = token.match(/^(\d+)(?:\((\d+)\))?$/);
      if (!match) return null;
      return {
        techniqueId: match[1],
        maxColours: match[2] ? Number(match[2]) : null,
      };
    })
    .filter((t): t is { techniqueId: string; maxColours: number | null } => t !== null);
}

export function mapPrintConfig(feed: unknown): {
  areas: NormalisedPrintArea[];
  techniques: NormalisedPrintTechnique[];
  positionLabels: Map<string, string>;
} {
  const productRows = asArray(feed, "products");
  const areas: NormalisedPrintArea[] = [];

  for (const row of productRows) {
    const ref = String(row.id ?? "").trim();
    if (!ref) continue;
    const areaRows: any[] = Array.isArray(row.areas) ? row.areas : [];
    for (const a of areaRows) {
      const areaCode = String(a.id ?? "").trim();
      if (!areaCode) continue;
      areas.push({
        ref,
        areaCode,
        positionId: a.position ? String(a.position) : undefined,
        widthMm: typeof a.width === "number" ? a.width : undefined,
        heightMm: typeof a.height === "number" ? a.height : undefined,
        image: printAssetPath(a.image),
        techniqueRefs: parseTechniqueTokens(a.techniques),
      });
    }
  }

  const techniqueRows = asArray(feed, "techniques");
  const techniques: NormalisedPrintTechnique[] = techniqueRows
    .map((t) => ({
      techniqueId: String(t.id ?? "").trim(),
      description: String(t.description ?? "").trim(),
      maximumColours: typeof t.maximumColors === "number" ? t.maximumColors : undefined,
      // Makito sends this as the STRING "true"/"false", not a real boolean.
      fullColour: String(t.fullColor).toLowerCase() === "true",
    }))
    .filter((t) => t.techniqueId && t.description);

  const positionRows = asArray(feed, "positions");
  const positionLabels = new Map<string, string>();
  for (const p of positionRows) {
    if (p.id && p.description) positionLabels.set(String(p.id), String(p.description));
  }

  return { areas, techniques, positionLabels };
}

export function mapPrintPriceList(feed: unknown): {
  pricing: NormalisedPrintTechniquePricing[];
  tiers: NormalisedPrintPriceTier[];
} {
  const rows = asArray(feed, "printPriceList");
  const pricing: NormalisedPrintTechniquePricing[] = [];
  const tiers: NormalisedPrintPriceTier[] = [];

  for (const row of rows) {
    const techniqueId = String(row.id ?? "").trim();
    if (!techniqueId) continue;
    const prices = row.prices ?? {};

    pricing.push({
      techniqueId,
      minPrice: typeof prices.minPrice === "number" ? prices.minPrice : null,
      setupFee: typeof prices.setupFee === "number" ? prices.setupFee : null,
      additionalSetupFee:
        typeof prices.additionalSetupFee === "number" ? prices.additionalSetupFee : null,
    });

    const tierRows: any[] = Array.isArray(prices.tiers) ? prices.tiers : [];
    for (const t of tierRows) {
      const minQty = Number(t.threshold);
      const price = Number(t.price);
      if (!Number.isFinite(minQty) || !Number.isFinite(price)) continue;
      tiers.push({
        techniqueId,
        minQty,
        price,
        additionalPrice: typeof t.additionalPrice === "number" ? t.additionalPrice : null,
      });
    }
  }

  return { pricing, tiers };
}
