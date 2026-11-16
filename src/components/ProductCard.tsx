import Link from "next/link";
import { priceRangeLabel, VAT_NOTE, type DisplayTier } from "@/lib/pricing";
import { labelFromSlug } from "@/lib/categories";
import { SHOW_PRICES } from "@/lib/flags";
import { ProductImage } from "./ProductImage";

export function ProductCard({
  refId,
  name,
  category,
  mainImage,
  tiers,
}: {
  refId: string;
  name: string;
  category: string;
  mainImage: string | null;
  tiers: DisplayTier[];
}) {
  const range = SHOW_PRICES ? priceRangeLabel(tiers) : null;
  return (
    <Link href={`/product/${refId}`} className="card">
      <div className="thumb">
        <ProductImage src={mainImage} alt={name} />
      </div>
      <div className="meta">
        <p className="cat">{labelFromSlug(category)}</p>
        <p className="name">{name}</p>
        <div className="price-row">
          <span className="leader" />
          <span className="price figures">
            {SHOW_PRICES
              ? range
                ? `${range} ${VAT_NOTE}`
                : "On request"
              : "Request a quote"}
          </span>
        </div>
      </div>
    </Link>
  );
}
