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
import { getCatalog, getPriceList, getStock, getPrintConfig, getPrintPriceList } from "./client";
import {
  mapCatalog,
  mapPriceList,
  mapStock,
  mapPrintConfig,
  mapPrintPriceList,
  slugifyCategory,
} from "./mapping";
import { randomUUID } from "node:crypto";

const DEFAULT_MARKUP = Number(process.env.DEFAULT_MARKUP ?? "1.8");

export async function runSync(): Promise<{ products: number; variants: number }> {
  const log = await prisma.syncLog.create({ data: {} });
  try {
    // 1. Pull the three feeds the shop depends on — if any fails, we
    //    change nothing about products/prices/stock.
    const [catalogRaw, pricesRaw, stockRaw] = await Promise.all([
      getCatalog(),
      getPriceList(),
      getStock(),
    ]);

    const products = mapCatalog(catalogRaw);
    const costTiers = mapPriceList(pricesRaw);
    const stock = mapStock(stockRaw);

    // Print/decoration data is fetched separately and is NOT allowed to
    // fail the whole sync — print-price-list has broken on Makito's own
    // side before (a malformed character in their file). If either feed
    // is unavailable this run, we just skip updating decoration data and
    // keep whatever was there from the last successful run.
    let printConfig: ReturnType<typeof mapPrintConfig> | null = null;
    let printPricing: ReturnType<typeof mapPrintPriceList> | null = null;
    try {
      const [printConfigRaw, printPriceListRaw] = await Promise.all([
        getPrintConfig(),
        getPrintPriceList(),
      ]);
      printConfig = mapPrintConfig(printConfigRaw);
      printPricing = mapPrintPriceList(printPriceListRaw);
    } catch (err) {
      console.warn(
        "Print/decoration feeds unavailable this sync — skipping decoration data update:",
        err instanceof Error ? err.message : err
      );
    }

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

    // 4. Print/decoration data — only if this run's fetch succeeded.
    if (printConfig && printPricing) {
      await syncPrintData(printConfig, printPricing, new Set(products.map((p) => p.ref)));
      console.log(
        `Synced decoration data: ${printConfig.techniques.length} techniques, ${printConfig.areas.length} print areas.`
      );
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

/**
 * Writes the decoration/print catalogue: the global technique list (merged
 * from print-config's descriptions with print-price-list's pricing), and
 * per-product print areas. Areas are wiped and recreated wholesale each run
 * — far simpler than diffing, and areas change rarely enough that this is
 * cheap relative to the main product loop.
 */
async function syncPrintData(
  printConfig: NonNullable<ReturnType<typeof mapPrintConfig>>,
  printPricing: NonNullable<ReturnType<typeof mapPrintPriceList>>,
  knownRefs: Set<string>
) {
  const pricingById = new Map(printPricing.pricing.map((p) => [p.techniqueId, p]));

  // Techniques: merge description/colours (print-config) with pricing
  // (print-price-list). Only keep ones we actually have a description for
  // — a bare pricing row with no description isn't useful to show anyone.
  await Promise.all(
    printConfig.techniques.map((t) => {
      const pricing = pricingById.get(t.techniqueId);
      return prisma.printTechnique.upsert({
        where: { techniqueId: t.techniqueId },
        create: {
          techniqueId: t.techniqueId,
          description: t.description,
          maximumColors: t.maximumColours,
          fullColour: t.fullColour,
          minPrice: pricing?.minPrice ?? null,
          setupFee: pricing?.setupFee ?? null,
          additionalSetupFee: pricing?.additionalSetupFee ?? null,
        },
        update: {
          description: t.description,
          maximumColors: t.maximumColours,
          fullColour: t.fullColour,
          minPrice: pricing?.minPrice ?? null,
          setupFee: pricing?.setupFee ?? null,
          additionalSetupFee: pricing?.additionalSetupFee ?? null,
        },
      });
    })
  );

  // Only techniques print-config actually defines get a row — price-list
  // can reference technique ids print-config doesn't (e.g. techniques not
  // used on any current product), which would otherwise violate the
  // foreign key when we try to attach their tiers below.
  const knownTechniqueIds = new Set(printConfig.techniques.map((t) => t.techniqueId));

  // Price tiers: full wipe + recreate per technique we have data for.
  const relevantTiers = printPricing.tiers.filter((t) => knownTechniqueIds.has(t.techniqueId));
  const techniqueIdsWithTiers = [...new Set(relevantTiers.map((t) => t.techniqueId))];
  if (techniqueIdsWithTiers.length > 0) {
    await prisma.printPriceTier.deleteMany({
      where: { techniqueId: { in: techniqueIdsWithTiers } },
    });
    await prisma.printPriceTier.createMany({
      data: relevantTiers.map((t) => ({
        id: randomUUID(),
        techniqueId: t.techniqueId,
        minQty: t.minQty,
        price: t.price,
        additionalPrice: t.additionalPrice,
      })),
      skipDuplicates: true,
    });
  }

  // Print areas: only for products we actually just synced (avoids a
  // foreign-key error if print-config mentions a ref outside this run's
  // catalogue snapshot). Full wipe + recreate per run.
  const areasForKnownProducts = printConfig.areas.filter((a) => knownRefs.has(a.ref));
  const refsWithAreas = [...new Set(areasForKnownProducts.map((a) => a.ref))];

  if (refsWithAreas.length > 0) {
    await prisma.printArea.deleteMany({ where: { productId: { in: refsWithAreas } } });

    const areaIds = areasForKnownProducts.map(() => randomUUID());
    await prisma.printArea.createMany({
      data: areasForKnownProducts.map((a, i) => ({
        id: areaIds[i],
        productId: a.ref,
        areaCode: a.areaCode,
        label: a.positionId ? printConfig.positionLabels.get(a.positionId) ?? null : null,
        widthMm: a.widthMm,
        heightMm: a.heightMm,
        image: a.image,
      })),
      skipDuplicates: true,
    });

    // (knownTechniqueIds already computed above — reused here.)
    const links = areasForKnownProducts.flatMap((a, i) =>
      a.techniqueRefs
        .filter((ref) => knownTechniqueIds.has(ref.techniqueId))
        .map((ref) => ({
          id: randomUUID(),
          printAreaId: areaIds[i],
          techniqueId: ref.techniqueId,
          maxColors: ref.maxColours,
        }))
    );
    if (links.length > 0) {
      await prisma.printAreaTechnique.createMany({ data: links, skipDuplicates: true });
    }
  }
}
