/**
 * Price display helpers. The shop shows RANGES per piece (highest-qty tier
 * to lowest-qty tier), consistent with MRCHXV's "prices vary within a range"
 * FAQ. Supplier COST never leaves the server: these helpers only ever
 * receive the `price` column.
 */

export type DisplayTier = { minQty: number; price: number };

export const VAT_NOTE = process.env.VAT_NOTE ?? "excl. VAT";

export function formatEur(n: number): string {
  return new Intl.NumberFormat("en-MT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(n);
}

/** "€2.10 – €3.40 / piece" or "€2.10 / piece" when a single tier exists. */
export function priceRangeLabel(tiers: DisplayTier[]): string | null {
  const priced = tiers.filter((t) => Number.isFinite(t.price) && t.price > 0);
  if (priced.length === 0) return null;
  const prices = priced.map((t) => t.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return `${formatEur(min)} / piece`;
  return `${formatEur(min)} – ${formatEur(max)} / piece`;
}

/** Unit price applicable to a given quantity (highest tier ≤ qty). */
export function unitPriceForQty(tiers: DisplayTier[], qty: number): number | null {
  const sorted = [...tiers]
    .filter((t) => Number.isFinite(t.price) && t.price > 0)
    .sort((a, b) => a.minQty - b.minQty);
  let match: DisplayTier | null = null;
  for (const t of sorted) {
    if (qty >= t.minQty) match = t;
  }
  return match?.price ?? sorted[0]?.price ?? null;
}
