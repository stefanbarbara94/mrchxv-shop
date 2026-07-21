"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Tier = {
  minQty: number;
  cost: number | null; // supplier cost — visible in admin only
  price: number | null;
  priceIsManual: boolean;
};

export function PriceEditor({
  productId,
  manualPricing,
  tiers,
}: {
  productId: string;
  manualPricing: boolean;
  tiers: Tier[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function post(body: object) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Failed");
      setMessage("Saved.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      <table className="tiers">
        <thead>
          <tr>
            <th>From qty</th>
            <th>Cost (supplier)</th>
            <th>Selling price</th>
            <th>Source</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((t) => (
            <TierRow
              key={t.minQty}
              tier={t}
              busy={busy}
              onSave={(price) => post({ productId, minQty: t.minQty, price })}
              onClear={() => post({ productId, minQty: t.minQty, price: null })}
            />
          ))}
          {tiers.length === 0 && (
            <tr>
              <td colSpan={5} className="muted small">
                No price tiers yet — run a sync, or the price list didn&apos;t
                include this reference.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <label className="small" style={{ display: "inline-flex", gap: 8, marginTop: 12, alignItems: "center" }}>
        <input
          type="checkbox"
          style={{ width: "auto", marginBottom: 0 }}
          defaultChecked={manualPricing}
          disabled={busy}
          onChange={(e) =>
            post({ productId, minQty: 1, lockAllPricing: e.target.checked })
          }
        />
        Fully manual — sync never touches this product&apos;s prices
      </label>
      {message && <p className="small muted" style={{ marginTop: 6 }}>{message}</p>}
    </div>
  );
}

function TierRow({
  tier,
  busy,
  onSave,
  onClear,
}: {
  tier: Tier;
  busy: boolean;
  onSave: (price: number) => void;
  onClear: () => void;
}) {
  const [value, setValue] = useState(tier.price?.toFixed(2) ?? "");
  return (
    <tr>
      <td>{tier.minQty.toLocaleString()}+</td>
      <td>{tier.cost !== null ? `€${tier.cost.toFixed(4)}` : "—"}</td>
      <td style={{ width: 140 }}>
        <input
          type="number"
          step="0.01"
          min="0"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          style={{ marginBottom: 0 }}
          aria-label={`Selling price from ${tier.minQty} pieces`}
        />
      </td>
      <td className="small">{tier.priceIsManual ? "Manual" : "Auto markup"}</td>
      <td style={{ whiteSpace: "nowrap" }}>
        <button
          className="btn"
          style={{ padding: "4px 12px" }}
          disabled={busy || value === ""}
          onClick={() => onSave(Number(value))}
        >
          Save
        </button>{" "}
        {tier.priceIsManual && (
          <button className="btn" style={{ padding: "4px 12px" }} disabled={busy} onClick={onClear}>
            Clear
          </button>
        )}
      </td>
    </tr>
  );
}
