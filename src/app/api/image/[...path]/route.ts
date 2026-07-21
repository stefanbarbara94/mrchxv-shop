import { NextRequest, NextResponse } from "next/server";
import { getCatalogAsset } from "@/lib/makito/client";

export const runtime = "nodejs";

/**
 * Proxies Makito product images so the browser never needs a Makito token
 * and never sees the supplier's domain.
 * Main image path:    /api/image/{ref}/{type}/{file}
 * Variant image path:  /api/image/{ref}/{variantId}/{type}/{file}
 * Both are just forwarded as-is to Makito's /catalog/assets/... endpoint.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { path: string[] } }
) {
  const segments = params.path;
  const fileName = segments[segments.length - 1] ?? "";
  const validShape =
    segments.length >= 3 &&
    segments.length <= 4 &&
    segments.every((s) => /^[\w.\-]+$/.test(s));
  if (!validShape || !fileName) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const upstream = await getCatalogAsset(segments);
    if (!upstream.ok || !upstream.body) {
      return new NextResponse("Not found", { status: 404 });
    }
    const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
