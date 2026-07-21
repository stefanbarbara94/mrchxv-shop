import { prisma } from "@/lib/db";
import { labelFromSlug } from "@/lib/categories";
import { PriceEditor } from "@/components/PriceEditor";

export const dynamic = "force-dynamic";

export default async function AdminProducts({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const q = searchParams.q?.trim() ?? "";
  const products = await prisma.product.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { ref: { contains: q, mode: "insensitive" } },
          ],
        }
      : {},
    include: { priceTiers: { orderBy: { minQty: "asc" } } },
    orderBy: { name: "asc" },
    take: 30,
  });

  return (
    <>
      <section className="section">
        <p className="eyebrow">Admin</p>
        <h1 className="h-page">Pricing</h1>
        <p className="muted" style={{ marginTop: 12, maxWidth: 620 }}>
          Each product shows its supplier cost and current selling price per
          quantity tier. Type a new price and save to override — overridden
          tiers are never touched by the nightly sync. Clear an override to
          return that tier to automatic markup pricing.
        </p>
        <form style={{ marginTop: 20, maxWidth: 420 }}>
          <label className="field" htmlFor="q">Search by name or reference</label>
          <input id="q" name="q" defaultValue={q} placeholder="e.g. 15246 or bottle" />
          <button className="btn" type="submit">Search</button>
        </form>
      </section>

      <section className="section">
        {products.map((p) => (
          <div key={p.ref} className="card" style={{ padding: 20, marginBottom: 20 }}>
            <p style={{ fontWeight: 600 }}>
              {p.name} <span className="small muted">· {p.ref} · {labelFromSlug(p.category)}</span>
            </p>
            <PriceEditor
              productId={p.ref}
              manualPricing={p.manualPricing}
              tiers={p.priceTiers.map((t) => ({
                minQty: t.minQty,
                cost: t.cost === null ? null : Number(t.cost),
                price: t.price === null ? null : Number(t.price),
                priceIsManual: t.priceIsManual,
              }))}
            />
          </div>
        ))}
        {products.length === 0 && <p className="muted">No products match.</p>}
      </section>
    </>
  );
}
