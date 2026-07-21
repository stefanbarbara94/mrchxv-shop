import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic"; // arbitrary queries — not worth pre-caching
const PAGE_SIZE = 24;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: { q?: string };
}): Promise<Metadata> {
  const q = searchParams.q?.trim();
  return { title: q ? `Search: ${q}` : "Search" };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: { q?: string; page?: string };
}) {
  const q = (searchParams.q ?? "").trim();
  const page = Math.max(1, Number(searchParams.page ?? 1) || 1);

  if (!q) {
    return (
      <section className="section">
        <p className="eyebrow">Search</p>
        <h1 className="h-page">Search</h1>
        <p className="muted" style={{ marginTop: 12 }}>
          Type a product name or reference number into the search box above.
        </p>
      </section>
    );
  }

  const words = q.split(/\s+/).filter(Boolean);

  // Each word must match somewhere (name, product type, description, or ref)
  // — so "steel bottle" needs both words found, not the phrase verbatim.
  // Also tries the word without a trailing "s", since Makito's own
  // vocabulary (mostly Spanish-derived English, e.g. "Vacuum Flask") is
  // usually singular and won't match a plain English plural like "bottles".
  function wordFilter(word: string) {
    const singular = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : null;
    const candidates = singular ? [word, singular] : [word];
    return {
      OR: candidates.flatMap((w) => [
        { name: { contains: w, mode: "insensitive" as const } },
        { productType: { contains: w, mode: "insensitive" as const } },
        { description: { contains: w, mode: "insensitive" as const } },
        { ref: { contains: w, mode: "insensitive" as const } },
      ]),
    };
  }

  const where = {
    published: true,
    AND: words.map(wordFilter),
  };

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { priceTiers: true },
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.product.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="section">
      <p className="eyebrow">Search</p>
      <h1 className="h-page">&ldquo;{q}&rdquo;</h1>
      <p className="small muted" style={{ marginTop: 8 }}>
        {total.toLocaleString()} result{total === 1 ? "" : "s"}
      </p>

      <div className="grid" style={{ marginTop: 24 }}>
        {products.map((p) => (
          <ProductCard
            key={p.ref}
            refId={p.ref}
            name={p.name}
            category={p.category}
            mainImage={p.mainImage}
            tiers={p.priceTiers.map((t) => ({
              minQty: t.minQty,
              price: Number(t.price ?? 0),
            }))}
          />
        ))}
      </div>

      {products.length === 0 && (
        <div className="notice" style={{ marginTop: 24 }}>
          Nothing matched &ldquo;{q}&rdquo;. Try a different word, or{" "}
          <Link href="/cart" style={{ textDecoration: "underline" }}>
            request a quote
          </Link>{" "}
          and tell us what you&apos;re after.
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: "flex", gap: 12, marginTop: 32, justifyContent: "center" }}>
          {page > 1 && (
            <Link className="btn" href={`/search?q=${encodeURIComponent(q)}&page=${page - 1}`}>
              ← Previous
            </Link>
          )}
          <span className="small muted" style={{ alignSelf: "center" }}>
            Page {page} of {totalPages}
          </span>
          {page < totalPages && (
            <Link className="btn" href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`}>
              Next →
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
