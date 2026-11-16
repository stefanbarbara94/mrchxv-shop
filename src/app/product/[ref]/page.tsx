import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { labelFromSlug } from "@/lib/categories";
import { formatEur, VAT_NOTE } from "@/lib/pricing";
import { SHOW_PRICES } from "@/lib/flags";
import { ProductImage } from "@/components/ProductImage";
import { ProductActions } from "@/components/ProductActions";

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: { ref: string };
}): Promise<Metadata> {
  const product = await prisma.product.findUnique({
    where: { ref: params.ref },
    select: { name: true, description: true },
  });
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.description?.slice(0, 160) ?? `${product.name} - MRCHXV Shop`,
  };
}

export default async function ProductPage({ params }: { params: { ref: string } }) {
  const product = await prisma.product.findUnique({
    where: { ref: params.ref },
    include: {
      variants: { orderBy: { sku: "asc" } },
      priceTiers: { orderBy: { minQty: "asc" } },
      printAreas: {
        orderBy: { areaCode: "asc" },
        include: {
          techniques: {
            include: {
              technique: { include: { tiers: { orderBy: { minQty: "asc" } } } },
            },
          },
        },
      },
    },
  });
  if (!product || !product.published) notFound();

  const printAreas = product.printAreas.map((area) => ({
    id: area.id,
    areaCode: area.areaCode,
    label: area.label,
    widthMm: area.widthMm,
    heightMm: area.heightMm,
    image: area.image,
    techniques: area.techniques
      .filter((link) => link.technique) // guard against an orphaned link
      .map((link) => ({
        techniqueId: link.techniqueId,
        maxColours: link.maxColors,
        description: link.technique.description,
        fullColour: link.technique.fullColour,
        minPrice: link.technique.minPrice !== null ? Number(link.technique.minPrice) : null,
        setupFee: link.technique.setupFee !== null ? Number(link.technique.setupFee) : null,
        additionalSetupFee:
          link.technique.additionalSetupFee !== null
            ? Number(link.technique.additionalSetupFee)
            : null,
        tiers: link.technique.tiers.map((t) => ({
          minQty: t.minQty,
          price: Number(t.price),
          additionalPrice: t.additionalPrice !== null ? Number(t.additionalPrice) : null,
        })),
      })),
  }));

  const tiers = product.priceTiers
    .filter((t) => t.price !== null)
    .map((t) => ({ minQty: t.minQty, price: Number(t.price) }));

  // When prices are hidden, never send them to the browser.
  const tiersForClient = SHOW_PRICES ? tiers : [];

  const specs: [string, string | null][] = [
    ["Composition", product.composition],
    ["Dimensions", product.dimensions],
    ["Capacity", product.capacity],
  ];

  return (
    <section className="section" style={{ display: "grid", gap: 48, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
      <div className="card" style={{ alignSelf: "start" }}>
        <div className="thumb" style={{ aspectRatio: "1" }}>
          <ProductImage src={product.mainImage} alt={product.name} />
        </div>
      </div>

      <div>
        <p className="eyebrow">{labelFromSlug(product.category)}</p>
        <h1 className="h-section" style={{ fontSize: "2rem", marginTop: 6 }}>
          {product.name}
        </h1>
        {product.productType && (
          <p className="muted small" style={{ marginTop: 2 }}>{product.productType}</p>
        )}
        {product.description && (
          <p className="muted" style={{ marginTop: 12, whiteSpace: "pre-line" }}>
            {product.description}
          </p>
        )}

        <div style={{ marginTop: 24 }}>
          {!SHOW_PRICES ? (
            <div className="notice">
              Pricing is by quote. Add this item to your cart and we&apos;ll send you a quote.
            </div>
          ) : tiers.length > 0 ? (
            <table className="tiers">
              <thead>
                <tr>
                  <th>From (pieces)</th>
                  <th className="figure">Price / piece ({VAT_NOTE})</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t) => (
                  <tr key={t.minQty}>
                    <td className="figures">{t.minQty.toLocaleString()}+</td>
                    <td className="figure">{formatEur(t.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="notice">
              Price on request - add it to your cart and we&apos;ll quote it.
            </div>
          )}
          <p className="small muted" style={{ marginTop: 8 }}>
            {SHOW_PRICES ? "Indicative, before decoration. " : ""}
            Final pricing arrives with your quote.
            Delivery: approx. {product.leadTimeDays}.
          </p>
        </div>

        <div style={{ marginTop: 24 }}>
          <ProductActions
            refId={product.ref}
            name={product.name}
            moq={product.moq}
            tiers={tiersForClient}
            variants={product.variants.map((v) => ({
              sku: v.sku,
              colour: v.colour,
              size: v.size,
              stock: v.stock,
            }))}
            printAreas={printAreas}
          />
        </div>

        {specs.some(([, v]) => v) && (
          <table className="tiers" style={{ marginTop: 32 }}>
            <tbody>
              {specs
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <tr key={k}>
                    <th style={{ width: 160 }}>{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
