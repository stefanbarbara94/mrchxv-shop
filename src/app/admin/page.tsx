import Link from "next/link";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const [lastSync, productCount, quoteCount, recentQuotes] = await Promise.all([
    prisma.syncLog.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.product.count(),
    prisma.quote.count({ where: { status: "new" } }),
    prisma.quote.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  return (
    <>
      <section className="section">
        <p className="eyebrow">Admin</p>
        <h1 className="h-page">Dashboard</h1>
      </section>

      <section className="section" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        <div className="card" style={{ padding: 20, minWidth: 220 }}>
          <p className="eyebrow">Products</p>
          <p style={{ fontSize: "2rem", fontWeight: 600 }}>{productCount.toLocaleString()}</p>
          <Link href="/admin/products" className="small" style={{ textDecoration: "underline" }}>
            Manage pricing →
          </Link>
        </div>
        <div className="card" style={{ padding: 20, minWidth: 220 }}>
          <p className="eyebrow">New quotes</p>
          <p style={{ fontSize: "2rem", fontWeight: 600 }}>{quoteCount}</p>
        </div>
        <div className="card" style={{ padding: 20, minWidth: 320 }}>
          <p className="eyebrow">Last sync</p>
          {lastSync ? (
            <>
              <p style={{ fontWeight: 600 }}>
                {lastSync.status.toUpperCase()} · {lastSync.startedAt.toISOString().slice(0, 16).replace("T", " ")}
              </p>
              <p className="small muted">{lastSync.message ?? ""}</p>
            </>
          ) : (
            <p className="small muted">Never run. `npm run sync` locally, or wait for the nightly cron.</p>
          )}
        </div>
      </section>

      <section className="section">
        <h2 className="h-section">Recent quote requests</h2>
        <table className="tiers" style={{ marginTop: 16 }}>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Merch</th>
              <th>Qty</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {recentQuotes.map((q) => (
              <tr key={q.id}>
                <td>{q.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td>
                  {q.name}
                  {q.company ? ` — ${q.company}` : ""}
                  <br />
                  <span className="small muted">{q.email} · {q.phone}</span>
                </td>
                <td>{q.merchType}</td>
                <td>{q.quantity.toLocaleString()}</td>
                <td>{q.status}</td>
              </tr>
            ))}
            {recentQuotes.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">No quotes yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </>
  );
}
