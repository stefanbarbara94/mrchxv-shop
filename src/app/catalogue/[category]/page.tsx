import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getCategories } from "@/lib/categories";
import { ProductCard } from "@/components/ProductCard";

export const revalidate = 3600;
const PAGE_SIZE = 24;

export async function generateMetadata({
  params,
}: {
  params: { category: string };
}): Promise<Metadata> {
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === params.category);
  if (!category) return { title: "Category not found" };
  return {
    title: category.label,
    description: `${category.count.toLocaleString()} ${category.label} products for Maltese businesses, clubs and events — browse and request a quote.`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: { category: string };
  searchParams: { page?: string; colour?: string; sort?: string };
}) {
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === params.category);
  if (!category) notFound();

  const page = Math.max(1, Number(searchParams.page ?? 1) || 1);
  const colour = searchParams.colour?.trim() || undefined;
  const sort = searchParams.sort === "name" ? "name" : "recent";

  const where = {
    published: true,
    category: category.slug,
    ...(colour
      ? { variants: { some: { colour: { equals: colour, mode: "insensitive" as const } } } }
      : {}),
  };

  const [products, total, colours] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { priceTiers: true },
      orderBy: sort === "name" ? { name: "asc" } : { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.product.count({ where }),
    prisma.variant.findMany({
      where: { product: { category: category.slug, published: true } },
      select: { colour: true },
      distinct: ["colour"],
      take: 40,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (overrides: Record<string, string | number | undefined>) => {
    const merged = { colour, sort, page, ...overrides };
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) {
      if (v !== undefined && v !== "" && !(k === "page" && v === 1)) sp.set(k, String(v));
    }
    const s = sp.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      <section className="section">
        <p className="eyebrow">Catalogue</p>
        <h1 className="h-page">{category.label}</h1>
        <p className="small muted" style={{ marginTop: 8 }}>
          {total.toLocaleString()} products
        </p>
      </section>

      <section className="section" style={{ marginTop: 32 }}>
        {/* Filters — plain links so the page stays server-rendered & crawlable */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span className="eyebrow" style={{ marginRight: 4 }}>Colour</span>
          <Link href={qs({ colour: undefined, page: 1 })} className={`chip ${!colour ? "active" : ""}`}>
            All
          </Link>
          {colours
            .map((c) => c.colour)
            .filter((c): c is string => !!c)
            .slice(0, 12)
            .map((c) => (
              <Link
                key={c}
                href={qs({ colour: c, page: 1 })}
                className={`chip ${colour === c ? "active" : ""}`}
              >
                {c}
              </Link>
            ))}
          <span style={{ flex: 1 }} />
          <Link href={qs({ sort: sort === "name" ? undefined : "name", page: 1 })} className="chip">
            Sort: {sort === "name" ? "A–Z" : "Newest"}
          </Link>
        </div>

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
            Nothing here yet{colour ? ` in ${colour}` : ""}. Try another filter, or{" "}
            <Link href="/cart" style={{ textDecoration: "underline" }}>
              request a quote
            </Link>{" "}
            and tell us what you need — sourcing beyond the catalogue is what we do.
          </div>
        )}

        {totalPages > 1 && (
          <div style={{ display: "flex", gap: 12, marginTop: 32, justifyContent: "center" }}>
            {page > 1 && (
              <Link className="btn" href={qs({ page: page - 1 })}>
                ← Previous
              </Link>
            )}
            <span className="small muted" style={{ alignSelf: "center" }}>
              Page {page} of {totalPages}
            </span>
            {page < totalPages && (
              <Link className="btn" href={qs({ page: page + 1 })}>
                Next →
              </Link>
            )}
          </div>
        )}
      </section>
    </>
  );
}
