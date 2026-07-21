/**
 * Dumps a trimmed sample of each Makito feed to ./samples/ so the field
 * mapping in src/lib/makito/mapping.ts can be verified against reality.
 *
 * Run:  npm run dump
 * Then: open samples/*.json, compare with mapping.ts, adjust field names.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  getCatalog,
  getPriceList,
  getPrintConfig,
  getPrintPriceList,
  getStock,
} from "../src/lib/makito/client";

function sample(data: unknown): unknown {
  if (Array.isArray(data)) return data.slice(0, 3);
  if (data && typeof data === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      out[k] = Array.isArray(v) ? v.slice(0, 3) : v;
    }
    return out;
  }
  return data;
}

async function main() {
  mkdirSync("samples", { recursive: true });
  const feeds: [string, () => Promise<unknown>][] = [
    ["catalog", getCatalog],
    ["price-list", getPriceList],
    ["stock", getStock],
    ["print-price-list", getPrintPriceList],
    ["print-config", getPrintConfig],
  ];
  for (const [name, fn] of feeds) {
    try {
      const data = await fn();
      writeFileSync(`samples/${name}.json`, JSON.stringify(sample(data), null, 2));
      console.log(`✓ samples/${name}.json`);
    } catch (err) {
      console.error(`✗ ${name}:`, err instanceof Error ? err.message : err);
    }
  }
  console.log(
    "\nDone. Open the files in ./samples and check src/lib/makito/mapping.ts against them."
  );
}

main();
