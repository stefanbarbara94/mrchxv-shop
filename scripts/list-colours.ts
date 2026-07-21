import "dotenv/config";
import { prisma } from "../src/lib/db";

/**
 * Lists every distinct colour value currently stored, most common first.
 * Anything shown as "Colour 0XX" is a code the mapping.ts COLOUR_CODES
 * table doesn't know yet. Run after a sync: `npm run colours`.
 */
async function main() {
  const rows = await prisma.variant.groupBy({
    by: ["colour"],
    _count: { colour: true },
    orderBy: { _count: { colour: "desc" } },
  });

  console.log("Colour → variant count (most common first):\n");
  for (const row of rows) {
    console.log(`${String(row._count.colour).padStart(5)}  ${row.colour ?? "(none)"}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
