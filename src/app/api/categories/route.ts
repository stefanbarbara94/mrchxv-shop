import { NextResponse } from "next/server";
import { getCategories } from "@/lib/categories";

export const runtime = "nodejs";

/**
 * Public, read-only. Returns the shop's live category list — names and
 * slugs sourced directly from Makito's own catalogue, not an invented
 * scheme. Intended for the main site (mrchxv.vercel.app, separate
 * developer/codebase) to fetch from, so its nav/footer always matches the
 * shop without anyone having to hand-copy a category list that will drift
 * out of date as the Makito catalogue changes.
 *
 * Example response:
 *   [
 *     { "slug": "technology-and-accessories", "label": "Technology And Accessories", "count": 555 },
 *     { "slug": "drinkware", "label": "Drinkware", "count": 525 },
 *     ...
 *   ]
 *
 * No auth — this is just category names and counts, nothing sensitive
 * (no cost prices, no customer data).
 */
export async function GET() {
  const categories = await getCategories();
  return NextResponse.json(categories, {
    headers: {
      // Matches the 1hr cache on getCategories() itself.
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
