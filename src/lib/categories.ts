import { unstable_cache } from "next/cache";
import { prisma } from "./db";

export type ShopCategory = { slug: string; label: string; count: number };

/** "pads-notebooks-and-sticky-notes" -> "Pads Notebooks And Sticky Notes" */
export function labelFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Every category that actually has at least one published product, most
 * popular first — generated live from the data rather than a fixed list,
 * so it's always exactly what Makito's own taxonomy produced, nothing more
 * or less. Cached for an hour since it only meaningfully changes after a
 * sync.
 */
export const getCategories = unstable_cache(
  async (): Promise<ShopCategory[]> => {
    const rows = await prisma.product.groupBy({
      by: ["category"],
      where: { published: true },
      _count: { category: true },
      orderBy: { _count: { category: "desc" } },
    });
    return rows.map((r) => ({
      slug: r.category,
      label: labelFromSlug(r.category),
      count: r._count.category,
    }));
  },
  ["shop-categories"],
  { revalidate: 3600, tags: ["shop-categories"] }
);
