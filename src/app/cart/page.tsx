"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import { formatEur } from "@/lib/pricing";
import { SHOW_PRICES } from "@/lib/flags";

export default function CartPage() {
  const { items, remove, setQty, clear } = useCart();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    phone: "+356 ",
    merchType: "",
    quantity: "",
    designType: "ready",
    comments: "",
  });

  const totalQty = items.reduce((n, i) => n + i.qty, 0);

  function lineTotal(i: (typeof items)[number]): number | null {
    if (i.unitPriceShown === null) return null;
    const product = i.unitPriceShown * i.qty;
    const decoration = i.decoration ? i.decoration.unitCost * i.qty + i.decoration.setupCost : 0;
    return product + decoration;
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          merchType:
            form.merchType ||
            (items.length ? items.map((i) => i.name).slice(0, 3).join(", ") : ""),
          quantity: Number(form.quantity) || totalQty || 1,
          items: items.map((i) => ({
            ref: i.ref,
            sku: i.sku,
            name: i.name,
            colour: i.colour,
            qty: i.qty,
            unitPriceShown: i.unitPriceShown,
            decoration: i.decoration
              ? {
                  areaCode: i.decoration.areaCode,
                  areaLabel: i.decoration.areaLabel,
                  techniqueDescription: i.decoration.techniqueDescription,
                  colours: i.decoration.colours,
                  unitCost: i.decoration.unitCost,
                  setupCost: i.decoration.setupCost,
                }
              : null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Request failed");
      clear();
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  if (status === "sent") {
    return (
      <section className="section" style={{ maxWidth: 640 }}>
        <p className="eyebrow">Quote request</p>
        <h1 className="h-page">Sent</h1>
        <p className="muted" style={{ marginTop: 16 }}>
          Thanks - your request is in. We reply by email, usually within one
          business day, with final pricing and decoration options.
        </p>
        <Link className="btn" style={{ marginTop: 24 }} href="/">
          Back to catalogue
        </Link>
      </section>
    );
  }

  return (
    <>
      <section className="section">
        <p className="eyebrow">Your cart</p>
        <h1 className="h-page">Request a quote</h1>
        <p className="muted" style={{ maxWidth: 560, marginTop: 12 }}>
          {SHOW_PRICES
            ? "Prices in the catalogue are indicative. Send us the cart and we come back with a firm quote including decoration."
            : "Send us the cart and we come back with a firm quote including decoration."}
        </p>
      </section>

      <section className="section" style={{ display: "grid", gap: 48, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <div>
          <h2 className="h-section">Items</h2>
          {items.length === 0 ? (
            <div className="notice" style={{ marginTop: 16 }}>
              Your cart is empty - you can still send a general enquiry with the
              form, or <Link href="/" style={{ textDecoration: "underline" }}>browse the catalogue</Link>.
            </div>
          ) : (
            <table className="tiers" style={{ marginTop: 16 }}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  {SHOW_PRICES && <th className="figure">Indicative</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.lineId}>
                    <td>
                      {i.name}
                      {i.colour ? <span className="small muted"> - {i.colour}</span> : null}
                      {i.decoration && (
                        <>
                          <br />
                          <span className="small muted">
                            + {i.decoration.techniqueDescription}
                            {i.decoration.colours > 1 ? `, ${i.decoration.colours} colours` : ""}
                            {i.decoration.areaLabel ? ` (${i.decoration.areaLabel})` : ""}
                          </span>
                        </>
                      )}
                    </td>
                    <td style={{ width: 90 }}>
                      <input
                        type="number"
                        min={1}
                        value={i.qty}
                        aria-label={`Quantity for ${i.name}`}
                        onChange={(e) => setQty(i.lineId, Number(e.target.value) || 1)}
                        style={{ marginBottom: 0 }}
                      />
                    </td>
                    {SHOW_PRICES && (
                      <td className="figure">
                        {(() => {
                          const total = lineTotal(i);
                          if (total === null) return "On request";
                          return (
                            <>
                              {formatEur(total)}
                              {i.decoration && (
                                <>
                                  <br />
                                  <span className="small muted">incl. decoration</span>
                                </>
                              )}
                            </>
                          );
                        })()}
                      </td>
                    )}
                    <td style={{ width: 40 }}>
                      <button
                        className="btn"
                        style={{ padding: "4px 10px" }}
                        onClick={() => remove(i.lineId)}
                        aria-label={`Remove ${i.name}`}
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <form onSubmit={submit}>
          <h2 className="h-section">Your details</h2>
          <div style={{ marginTop: 16 }}>
            <label className="field" htmlFor="q-name">Full name *</label>
            <input id="q-name" required value={form.name} onChange={(e) => set("name", e.target.value)} />

            <label className="field" htmlFor="q-company">Company / brand</label>
            <input id="q-company" value={form.company} onChange={(e) => set("company", e.target.value)} />

            <label className="field" htmlFor="q-email">Email *</label>
            <input id="q-email" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />

            <label className="field" htmlFor="q-phone">Contact number *</label>
            <input id="q-phone" required value={form.phone} onChange={(e) => set("phone", e.target.value)} />

            <label className="field" htmlFor="q-merch">What type of merch are you interested in? *</label>
            <input
              id="q-merch"
              required={items.length === 0}
              placeholder={items.length > 0 ? "Pre-filled from your cart" : "e.g. hoodies for a conference"}
              value={form.merchType}
              onChange={(e) => set("merchType", e.target.value)}
            />

            <label className="field" htmlFor="q-qty">Quantity (approx.)</label>
            <input
              id="q-qty"
              type="number"
              min={1}
              placeholder={totalQty ? String(totalQty) : "e.g. 100"}
              value={form.quantity}
              onChange={(e) => set("quantity", e.target.value)}
            />

            <label className="field" htmlFor="q-design">Design type *</label>
            <select id="q-design" value={form.designType} onChange={(e) => set("designType", e.target.value)}>
              <option value="ready">I have a ready design</option>
              <option value="needs-help">I need design help</option>
              <option value="concept">I have a concept but need guidance</option>
            </select>

            <label className="field" htmlFor="q-comments">Additional comments / requests</label>
            <textarea id="q-comments" rows={4} value={form.comments} onChange={(e) => set("comments", e.target.value)} />

            {error && (
              <div className="notice" style={{ marginBottom: 16 }}>
                {error}
              </div>
            )}

            <button className="btn btn-primary" type="submit" disabled={status === "sending"}>
              {status === "sending" ? "Sending..." : "Send request"}
            </button>
            <p className="small muted" style={{ marginTop: 12 }}>
              We use these details only to prepare and send your quote. See our{" "}
              <a href="https://mrchxv.vercel.app" style={{ textDecoration: "underline" }}>
                privacy policy
              </a>.
            </p>
          </div>
        </form>
      </section>
    </>
  );
}
