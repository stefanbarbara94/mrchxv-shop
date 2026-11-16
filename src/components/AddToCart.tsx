"use client";

import { useMemo, useState } from "react";
import { useCart, type CartDecoration } from "./CartProvider";
import { unitPriceForQty, formatEur, type DisplayTier } from "@/lib/pricing";
import { SHOW_PRICES } from "@/lib/flags";

type VariantOption = {
  sku: string;
  colour: string | null;
  size: string | null;
  stock: number;
};

export function AddToCart({
  refId,
  name,
  moq,
  tiers,
  variants,
  qty,
  onQtyChange,
  decoration,
}: {
  refId: string;
  name: string;
  moq: number;
  tiers: DisplayTier[];
  variants: VariantOption[];
  qty: number;
  onQtyChange: (qty: number) => void;
  decoration: CartDecoration | null;
}) {
  const { add } = useCart();
  const [sku, setSku] = useState(variants[0]?.sku ?? refId);
  const [added, setAdded] = useState(false);

  const selected = variants.find((v) => v.sku === sku);
  const unit = useMemo(
    () => (SHOW_PRICES ? unitPriceForQty(tiers, qty) : null),
    [tiers, qty]
  );
  const belowMoq = qty < moq;

  function handleAdd() {
    add({
      ref: refId,
      sku,
      name,
      colour: selected?.colour ?? undefined,
      qty,
      moq,
      unitPriceShown: unit,
      decoration,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  }

  return (
    <div>
      {variants.length > 1 && (
        <>
          <label className="field" htmlFor="variant">
            Colour / variant
          </label>
          <select id="variant" value={sku} onChange={(e) => setSku(e.target.value)}>
            {variants.map((v) => (
              <option key={v.sku} value={v.sku}>
                {[v.colour, v.size].filter(Boolean).join(" - ") || v.sku}
                {v.stock > 0 ? ` - ${v.stock.toLocaleString()} in stock` : " - on request"}
              </option>
            ))}
          </select>
        </>
      )}

      <label className="field" htmlFor="qty">
        Quantity (minimum {moq})
      </label>
      <input
        id="qty"
        type="number"
        min={1}
        value={qty}
        onChange={(e) => onQtyChange(Math.max(1, Number(e.target.value) || 1))}
        style={{ maxWidth: 160 }}
      />
      <p className="small muted" style={{ marginTop: -12, marginBottom: 14 }}>
        This quantity is shared with the printing calculator below.
      </p>

      {belowMoq && (
        <p className="small" style={{ color: "#a4520f", marginTop: -10, marginBottom: 14 }}>
          Below the minimum of {moq} - you can still request it, and we&apos;ll advise.
        </p>
      )}

      {SHOW_PRICES && unit !== null && (
        <p className="small muted" style={{ marginBottom: 4 }}>
          Product: {formatEur(unit)} / piece x {qty.toLocaleString()} ={" "}
          <strong>{formatEur(unit * qty)}</strong>
        </p>
      )}

      {decoration && (
        <p className="small muted" style={{ marginBottom: 14 }}>
          {SHOW_PRICES ? (
            <>
              + Decoration: {formatEur(decoration.unitCost)} / piece
              {decoration.setupCost > 0 ? ` + ${formatEur(decoration.setupCost)} setup` : ""} -{" "}
              {decoration.techniqueDescription}
            </>
          ) : (
            <>+ Decoration: {decoration.techniqueDescription}</>
          )}
        </p>
      )}

      <button className="btn btn-primary" onClick={handleAdd}>
        {added ? "Added to cart" : "Add to cart"}
      </button>
    </div>
  );
}
