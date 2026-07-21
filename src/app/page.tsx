import Link from "next/link";
import { prisma } from "@/lib/db";
import { getCategories } from "@/lib/categories";
import { ProductCard } from "@/components/ProductCard";

export const revalidate = 3600; // catalogue changes nightly

export default async function ShopHome() {
  const [categories, featured] = await Promise.all([
    getCategories(),
    prisma.product.findMany({
      where: { published: true },
      include: { priceTiers: true },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
  ]);

  const totalProducts = categories.reduce((n, c) => n + c.count, 0);
  const half = Math.ceil(categories.length / 2);

  return (
    <>
      <section className="section" style={{ marginTop: 40 }}>
        <div className="hero-panel clip-corner">
          <div>
            <p className="eyebrow">MRCHXV Shop</p>
            <h1 className="h-hero">
              Considered merchandise, priced like a proper spec sheet — clear,
              by the piece, by the quantity.
            </h1>
            <p>
              Browse the full catalogue, build a cart, and request a quote —
              we come back with final pricing and decoration options.
            </p>
            <Link href="#categories" className="btn btn-on-dark" style={{ marginTop: 24 }}>
              Browse the catalogue
            </Link>
          </div>
          <div className="hero-stats">
            <div className="hero-stat">
              <p className="num figures">{totalProducts.toLocaleString()}</p>
              <p className="label">Products</p>
            </div>
            <div className="hero-stat">
              <p className="num figures">{categories.length}</p>
              <p className="label">Categories</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="categories">
        <h2 className="h-section">Categories</h2>
        <div className="directory directory-grid" style={{ marginTop: 20 }}>
          <div>
            {categories.slice(0, half).map((c) => (
              <Link key={c.slug} href={`/catalogue/${c.slug}`} className="directory-row">
                <span className="name">{c.label}</span>
                <span className="leader" />
                <span className="count figures">{c.count.toLocaleString()}</span>
              </Link>
            ))}
          </div>
          <div>
            {categories.slice(half).map((c) => (
              <Link key={c.slug} href={`/catalogue/${c.slug}`} className="directory-row">
                <span className="name">{c.label}</span>
                <span className="leader" />
                <span className="count figures">{c.count.toLocaleString()}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="section">
          <h2 className="h-section">Recently updated</h2>
          <div className="grid" style={{ marginTop: 20 }}>
            {featured.map((p) => (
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
        </section>
      )}

      {featured.length === 0 && (
        <section className="section">
          <div className="notice">
            The catalogue is empty — the first Makito sync hasn&apos;t run yet.
            Run <code>npm run sync</code> or trigger <code>/api/sync</code>.
          </div>
        </section>
      )}

      <section className="section">
        <div className="cta-panel clip-corner">
          <div>
            <h3>Can&apos;t find exactly what you need?</h3>
            <p>
              Tell us the brief — quantity, budget, occasion — and we&apos;ll
              source it, even if it&apos;s not in the catalogue yet.
            </p>
          </div>
          <Link href="/cart" className="btn btn-on-dark">
            Request a quote
          </Link>
        </div>
      </section>
    </>
  );
}
