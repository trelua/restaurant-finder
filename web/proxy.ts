import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { devEmail } from "@/lib/access";

/**
 * The optimistic check Next recommends: no session cookie, no page. The real guard
 * is currentEmail() in lib/session.ts, which every data route calls.
 */
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  // These exact paths authenticate with their own server-to-server bearer guard.
  const path = request.nextUrl.pathname;
  if (path === "/api/pomovi/search" || path === "/api/pomovi/signups" || path === "/api/segui/cron") return NextResponse.next();
  if (devEmail()) return NextResponse.next();
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/signin", request.url));
}

// "segui" covers the Segui app's page, icons, manifest and service worker: static files
// with nothing private in them, open so the installed app starts without waiting for us.
// Its data is under /api/segui, which stays guarded.
export const config = {
  matcher: ["/((?!signin|segui|api/auth|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|icon.svg|apple-icon.png).*)"],
};
