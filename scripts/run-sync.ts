import "dotenv/config";
import { runSync } from "../src/lib/makito/sync";

runSync()
  .then((r) => {
    console.log(`Sync complete: ${r.products} products, ${r.variants} variants.`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Sync failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
