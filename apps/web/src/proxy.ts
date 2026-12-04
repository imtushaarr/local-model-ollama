import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends a browser without a session cookie to the login page, before any page
 * is shown. It does not verify the cookie: the API does, on every request.
 */
export function proxy(request: NextRequest) {
  // Set by the API (apps/api/src/auth/session-cookie.ts).
  if (request.cookies.has("exorai_session")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Everything but the login page, the API (which guards itself) and assets.
  matcher: ["/((?!login|api/|_next/|icon.svg).*)"],
};
