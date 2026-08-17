import { NextRequest, NextResponse } from "next/server";
import { getPrintConfigAsset } from "@/lib/makito/client";

export const runtime = "nodejs";

/**
 * Proxies Makito's print-area preview images (e.g. "front of the mug, print
 * area A1") — same idea as /api/image, but these live under a different
 * base path on Makito's side (/print-config/assets/... not /catalog/assets/...).
 * Path shape: /api/print-image/{ref}/{folder}/{file}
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
    const upstream = await getPrintConfigAsset(segments);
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
