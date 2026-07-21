/**
 * Sync: Makito feeds -> our Postgres.
 * Runs nightly via Vercel Cron (/api/sync) or manually (`npm run sync`).
 *
 * Pricing rules applied here, in priority order:
 *   1. product.manualPricing = true  -> tiers untouched, Martin owns them
 *   2. tier.priceIsManual = true     -> that tier untouched
 *   3. MarkupRule for the category   -> price = cost × rule.multiplier
 *   4. DEFAULT_MARKUP env            -> price = cost × default
 */
import { revalidateTag } from "next/cache";
import { prisma } from "../db";
import { getCatalog, getPriceList, getStock } from "./client";
import { mapCatalog, mapPriceList, mapStock, slugifyCategory } from "./mapping";

const DEFAULT_MARKUP = Number(process.env.DEFAULT_MARKUP ?? "1.8");

export async function runSync(): Promise<{ products: number; variants: number }> {
  const log = await prisma.syncLog.create({ data: {} });
  try {
    // 1. Pull all three feeds first — if any fails, we change nothing.
    const [catalogRaw, pricesRaw, stockRaw] = await Promise.all([
      getCatalog(),
      getPriceList(),
      getStock(),
    ]);

    const products = mapCatalog(catalogRaw);
    const costTiers = mapPriceList(pricesRaw);
    const stock = mapStock(stockRaw);

    console.log(
      `Fetched feeds: ${products.length} products, ${costTiers.length} cost tiers, ${stock.length} stock rows. Starting import…`
    );

    if (products.length === 0) {
      throw new Error(
        "Catalogue feed mapped to 0 products — field mapping in mapping.ts " +
          "almost certainly needs adjusting. Run `npm run dump` and compare."
      );
    }

    const markupRules = await prisma.markupRule.findMany();
    const markupByCategory = new Map(
      markupRules.map((r) => [r.category, Number(r.multiplier)])
    );

    const costByRef = new Map<string, { minQty: number; cost: number }[]>();
    for (const t of costTiers) {
      const list = costByRef.get(t.ref) ?? [];
      list.push({ minQty: t.minQty, cost: t.cost });
      costByRef.set(t.ref, list);
    }
    const stockByKey = new Map(stock.map((s) => [s.stockKey, s.stock]));

    // Preload everything we'd otherwise have to check per-product, so the
    // main loop below does writes only — no per-item read-then-write.
    const existingProducts = await prisma.product.findMany({
      select: { ref: true, manualPricing: true, categoryIsManual: true },
    });
    const manualPricingByRef = new Map(existingProducts.map((p) => [p.ref, p.manualPricing]));
    const manualCategoryRefs = new Set(
      existingProducts.filter((p) => p.categoryIsManual).map((p) => p.ref)
    );

    const existingTiers = await prisma.priceTier.findMany({
      select: { productId: true, minQty: true, priceIsManual: true },
    });
    const manualTierKeys = new Set(
      existingTiers
        .filter((t) => t.priceIsManual)
        .map((t) => `${t.productId}|${t.minQty}`)
    );

    let productCount = 0;
    let variantCount = 0;
    const CHUNK_SIZE = 8; // parallel products per batch — gentle on a free-tier DB connection limit

    async function importOneProduct(p: (typeof products)[number]) {
      const category = slugifyCategory(p.makitoCategory);
      const isManualCategory = manualCategoryRefs.has(p.ref);
      // Products with no real category are hidden from the shop entirely
      // (never deleted — just not shown) until Makito gives them a proper
      // one, at which point they reappear automatically on the next sync.
      const published = category !== "uncategorised";

      await prisma.product.upsert({
        where: { ref: p.ref },
        create: {
          ref: p.ref,
          name: p.name,
          description: p.description,
          productType: p.productType,
          category,
          categoryIsManual: false,
          published,
          makitoCategory: p.makitoCategory,
          composition: p.composition,
          dimensions: p.dimensions,
          capacity: p.capacity,
          mainImage: p.mainImage,
          raw: p.raw as object,
        },
        update: {
          name: p.name,
          description: p.description,
          productType: p.productType,
          // Only touch category/published if the category was auto-assigned
          // — a manual re-file (categoryIsManual: true) is never overwritten
          // by a sync, visibility included.
          ...(isManualCategory ? {} : { category, published }),
          makitoCategory: p.makitoCategory,
          composition: p.composition,
          dimensions: p.dimensions,
          capacity: p.capacity,
          mainImage: p.mainImage,
          raw: p.raw as object,
        },
      });

      await Promise.all(
        p.variants.map((v) => {
          const stockQty = v.stockKey ? stockByKey.get(v.stockKey) ?? 0 : 0;
          return prisma.variant.upsert({
            where: { sku: v.sku },
            create: {
              sku: v.sku,
              productId: p.ref,
              colour: v.colour,
              size: v.size,
              stock: stockQty,
            },
            update: { colour: v.colour, size: v.size, stock: stockQty },
          });
        })
      );
      variantCount += p.variants.length;

      if (manualPricingByRef.get(p.ref)) return; // Martin owns all pricing for this product

      const tiers = costByRef.get(p.ref) ?? [];
      const multiplier = markupByCategory.get(category) ?? DEFAULT_MARKUP;

      await Promise.all(
        tiers.map((t) => {
          const isManual = manualTierKeys.has(`${p.ref}|${t.minQty}`);
          const sellingPrice = round2(t.cost * multiplier);
          return prisma.priceTier.upsert({
            where: { productId_minQty: { productId: p.ref, minQty: t.minQty } },
            create: { productId: p.ref, minQty: t.minQty, cost: t.cost, price: sellingPrice },
            update: isManual
              ? { cost: t.cost } // keep Martin's price, refresh cost only
              : { cost: t.cost, price: sellingPrice },
          });
        })
      );
    }

    for (let i = 0; i < products.length; i += CHUNK_SIZE) {
      const chunk = products.slice(i, i + CHUNK_SIZE);
      await Promise.all(chunk.map(importOneProduct));
      productCount += chunk.length;
      console.log(`Imported ${productCount} / ${products.length} products…`);
    }

    await prisma.syncLog.update({
      where: { id: log.id },
      data: {
        finishedAt: new Date(),
        status: "ok",
        products: productCount,
        variants: variantCount,
        message: `Mapped ${products.length} products, ${costTiers.length} cost tiers, ${stock.length} stock rows.`,
      },
    });
    // Only works inside a live Next.js request (e.g. the /api/sync route);
    // harmless no-op when sync runs as a standalone script (`npm run sync`)
    // outside that context — that path is covered instead by clearing the
    // .next cache manually, or the site's own periodic revalidate.
    try {
      revalidateTag("shop-categories");
    } catch {
      /* not in a Next.js request context — fine, see comment above */
    }
    return { products: productCount, variants: variantCount };
  } catch (err) {
    await prisma.syncLog.update({
      where: { id: log.id },
      data: {
        finishedAt: new Date(),
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      },
    });
    throw err;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
