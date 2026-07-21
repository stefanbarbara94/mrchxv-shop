import "dotenv/config";
import { prisma } from "../src/lib/db";

/**
 * Shows a sample of "uncategorised" products alongside the raw Makito
 * category tags they actually had, so we can see WHY each one has no real
 * category (all-tag categories like "News", or a genuinely empty list).
 * Run: `npm run uncategorised`
 */
async function main() {
  const products = await prisma.product.findMany({
    where: { category: "uncategorised" },
    select: { ref: true, name: true, makitoCategory: true, raw: true },
    take: 25,
    orderBy: { name: "asc" },
  });

  console.log(`Showing ${products.length} of the "uncategorised" products:\n`);
  for (const p of products) {
    const raw = p.raw as { categories?: unknown } | null;
    const rawCategories = Array.isArray(raw?.categories) ? raw!.categories : [];
    console.log(`${p.ref}  ${p.name}`);
    if (rawCategories.length === 0) {
      console.log("  (no categories at all in the Makito feed)");
    } else {
      for (const c of rawCategories) console.log(`  - ${c}`);
    }
    console.log("");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
