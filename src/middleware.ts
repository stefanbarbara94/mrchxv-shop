import { NextRequest, NextResponse } from "next/server";

/**
 * HTTP Basic auth on the admin area. A deliberate v1 choice: one user
 * (Martin), served over HTTPS. Upgrade path: proper auth (e.g. Auth.js)
 * when accounts land for clients.
 */
export function middleware(req: NextRequest) {
  const user = process.env.ADMIN_USER;
  const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) {
    return new NextResponse("Admin is not configured on this deployment.", {
      status: 503,
    });
  }

  const header = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const [u, p] = atob(encoded).split(":");
    if (u === user && p === pass) return NextResponse.next();
  }

  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="MRCHXV Admin"' },
  });
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
