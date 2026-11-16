"use client";

import { useEffect, useMemo, useState } from "react";
import { formatEur } from "@/lib/pricing";
import { SHOW_PRICES } from "@/lib/flags";
import type { CartDecoration } from "./CartProvider";

type Tier = { minQty: number; price: number; additionalPrice: number | null };

type Technique = {
  techniqueId: string;
  maxColours: number | null; // null = full-colour, no discrete colour count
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

/** Highest tier whose minQty is <= qty, falling back to the lowest tier available. */
function tierForQty(tiers: Tier[], qty: number): Tier | null {
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  let match: Tier | null = null;
  for (const t of sorted) {
    if (qty >= t.minQty) match = t;
  }
  return match ?? sorted[0] ?? null;
}

export function PrintCalculator({
  areas,
  qty,
  onQtyChange,
  onSelectionChange,
}: {
  areas: Area[];
  qty: number;
  onQtyChange: (qty: number) => void;
  onSelectionChange: (decoration: CartDecoration | null) => void;
}) {
  // Off by default - nothing gets attached to the cart until someone
  // deliberately asks for printing. Opening the product page, or just
  // browsing the area/technique options, must never silently add cost.
  const [wantsDecoration, setWantsDecoration] = useState(false);

  const [areaIdx, setAreaIdx] = useState(0);
  const area = areas[areaIdx];

  const [techniqueIdx, setTechniqueIdx] = useState(0);
  const technique = area?.techniques[techniqueIdx];

  const [colours, setColours] = useState(1);

  const tier = useMemo(
    () => (technique ? tierForQty(technique.tiers, qty) : null),
    [technique, qty]
  );

  const effectiveColours = technique?.fullColour ? 1 : Math.max(1, colours);
  const maxColours = technique?.maxColours ?? 1;

  const unitCost = tier
    ? tier.price + (effectiveColours - 1) * (tier.additionalPrice ?? 0)
    : null;
  const setupCost = technique
    ? (technique.setupFee ?? 0) + (effectiveColours - 1) * (technique.additionalSetupFee ?? 0)
    : 0;
  const subtotal = unitCost !== null ? Math.max(unitCost * qty, technique?.minPrice ?? 0) : null;

  // Report the current, fully-resolved selection up to the parent whenever
  // anything relevant changes - but only while the opt-in is checked.
  useEffect(() => {
    if (!wantsDecoration || !area || !technique || unitCost === null) {
      onSelectionChange(null);
      return;
    }
    onSelectionChange({
      areaCode: area.areaCode,
      areaLabel: area.label,
      techniqueId: technique.techniqueId,
      techniqueDescription: technique.description,
      colours: effectiveColours,
      unitCost,
      setupCost,
    });
    // onSelectionChange intentionally omitted - parent passes a stable
    // setState function, and including it would need a useCallback there
    // to avoid an effect loop for no behavioural benefit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsDecoration, area, technique, unitCost, setupCost, effectiveColours]);

  function handleAreaChange(idx: number) {
    setAreaIdx(idx);
    setTechniqueIdx(0);
    setColours(1);
  }

  function handleTechniqueChange(idx: number) {
    setTechniqueIdx(idx);
    setColours(1);
  }

  if (!area) return null;

  return (
    <div className="card" style={{ padding: 20 }}>
      <h3 className="h-section" style={{ fontSize: "1.1rem" }}>
        Printing &amp; decoration
      </h3>

      <label
        className="small"
        style={{ display: "inline-flex", gap: 8, alignItems: "center", marginTop: 12 }}
      >
        <input
          type="checkbox"
          style={{ width: "auto", marginBottom: 0 }}
          checked={wantsDecoration}
          onChange={(e) => setWantsDecoration(e.target.checked)}
        />
        Add printing / decoration to this order
      </label>

      {!wantsDecoration ? (
        <p className="small muted" style={{ marginTop: 8 }}>
          {SHOW_PRICES
            ? "Leave unchecked for a blank item. Check this to price a print and have it included when you add to cart."
            : "Leave unchecked for a blank item. Check this to request a print, and it will be included when you add to cart."}
        </p>
      ) : (
        <>
          <p className="small muted" style={{ marginTop: 4, marginBottom: 16 }}>
            {SHOW_PRICES
              ? "Indicative - confirmed in your quote. Added to your cart alongside the product."
              : "Printing cost is confirmed in your quote. Added to your cart alongside the product."}
          </p>

          {areas.length > 1 && (
            <>
              <label className="field" htmlFor="print-area">
                Print area
              </label>
              <select
                id="print-area"
                value={areaIdx}
                onChange={(e) => handleAreaChange(Number(e.target.value))}
              >
                {areas.map((a, i) => (
                  <option key={a.id} value={i}>
                    {a.areaCode}
                    {a.label ? ` - ${a.label}` : ""}
                    {a.widthMm && a.heightMm ? ` (${a.widthMm}x${a.heightMm}mm)` : ""}
                  </option>
                ))}
              </select>
            </>
          )}

          {area.image && (
            <div style={{ marginTop: areas.length > 1 ? 0 : 4, marginBottom: 16 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/print-image/${area.image}`}
                alt={`Print area ${area.areaCode}`}
                style={{ maxWidth: 160, border: "1px solid var(--grey)" }}
              />
            </div>
          )}

          {area.techniques.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12 }}>
              No decoration techniques listed for this area yet.
            </p>
          ) : (
            <>
              <label className="field" htmlFor="print-technique">
                Technique
              </label>
              <select
                id="print-technique"
                value={techniqueIdx}
                onChange={(e) => handleTechniqueChange(Number(e.target.value))}
              >
                {area.techniques.map((t, i) => (
                  <option key={t.techniqueId} value={i}>
                    {t.description}
                    {t.fullColour ? " (full colour)" : ""}
                  </option>
                ))}
              </select>

              {technique && !technique.fullColour && maxColours > 1 && (
                <>
                  <label className="field" htmlFor="print-colours">
                    Colours (up to {maxColours})
                  </label>
                  <select
                    id="print-colours"
                    value={colours}
                    onChange={(e) => setColours(Number(e.target.value))}
                    style={{ maxWidth: 120 }}
                  >
                    {Array.from({ length: maxColours }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} colour{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <label className="field" htmlFor="print-qty">
                Quantity to decorate
              </label>
              <input
                id="print-qty"
                type="number"
                min={1}
                value={qty}
                onChange={(e) => onQtyChange(Math.max(1, Number(e.target.value) || 1))}
                style={{ maxWidth: 160 }}
              />
              <p className="small muted" style={{ marginTop: -12, marginBottom: 14 }}>
                Shared with the order quantity above.
              </p>

              {SHOW_PRICES &&
                (unitCost !== null && subtotal !== null ? (
                  <div style={{ marginTop: 4 }}>
                    <p className="small figures">
                      {formatEur(unitCost)} / piece x {qty.toLocaleString()} ={" "}
                      <strong>{formatEur(subtotal)}</strong>
                    </p>
                    {setupCost > 0 && (
                      <p className="small muted figures">
                        + {formatEur(setupCost)} one-time setup
                        {effectiveColours > 1 ? ` (${effectiveColours} colours)` : ""}
                      </p>
                    )}
                    {technique?.minPrice ? (
                      <p className="small muted" style={{ marginTop: 4 }}>
                        Minimum print run charge may apply - confirmed in your quote.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="small muted">Pricing not available for this technique yet.</p>
                ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
