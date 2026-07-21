import "dotenv/config";
import { prisma } from "../src/lib/db";

/**
 * Lists every distinct Makito category seen in the synced catalogue, most
 * common first, alongside how many of your products currently land in each
 * MRCHXV category. Run after a sync: `npm run categories`.
 */
async function main() {
  const byMakito = await prisma.product.groupBy({
    by: ["makitoCategory"],
    _count: { makitoCategory: true },
    orderBy: { _count: { makitoCategory: "desc" } },
  });

  console.log("Makito category → product count (most common first):\n");
  for (const row of byMakito) {
    console.log(`${String(row._count.makitoCategory).padStart(5)}  ${row.makitoCategory ?? "(none)"}`);
  }

  const byMrchxv = await prisma.product.groupBy({
    by: ["category"],
    _count: { category: true },
    orderBy: { _count: { category: "desc" } },
  });
  console.log("\nCurrent MRCHXV category totals:\n");
  for (const row of byMrchxv) {
    console.log(`${String(row._count.category).padStart(5)}  ${row.category}`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
