"use client";

import { useState } from "react";
import { AddToCart } from "./AddToCart";
import { PrintCalculator } from "./PrintCalculator";
import type { CartDecoration } from "./CartProvider";
import type { DisplayTier } from "@/lib/pricing";

type VariantOption = { sku: string; colour: string | null; size: string | null; stock: number };
type Tier = { minQty: number; price: number; additionalPrice: number | null };
type Technique = {
  techniqueId: string;
  maxColours: number | null;
  description: string;
  fullColour: boolean;
  minPrice: number | null;
  setupFee: number | null;
  additionalSetupFee: number | null;
  tiers: Tier[];
};
type Area = {
  id: string;
  areaCode: string;
  label: string | null;
  widthMm: number | null;
  heightMm: number | null;
  image: string | null;
  techniques: Technique[];
};

/**
 * Owns the ONE quantity shared between ordering the product and pricing its
 * decoration, plus whatever decoration is currently selected — so "Add to
 * cart" always attaches the print choice actually showing on screen,
 * rather than the two living as disconnected, easily-mismatched controls.
 */
export function ProductActions({
  refId,
  name,
  moq,
  tiers,
  variants,
  printAreas,
}: {
  refId: string;
  name: string;
  moq: number;
  tiers: DisplayTier[];
  variants: VariantOption[];
  printAreas: Area[];
}) {
  const [qty, setQty] = useState(moq);
  const [decoration, setDecoration] = useState<CartDecoration | null>(null);

  return (
    <>
      <AddToCart
        refId={refId}
        name={name}
        moq={moq}
        tiers={tiers}
        variants={variants}
        qty={qty}
        onQtyChange={setQty}
        decoration={decoration}
      />

      {printAreas.length > 0 && (
        <div style={{ marginTop: 32 }}>
          <PrintCalculator
            areas={printAreas}
            qty={qty}
            onQtyChange={setQty}
            onSelectionChange={setDecoration}
          />
        </div>
      )}
    </>
  );
}
