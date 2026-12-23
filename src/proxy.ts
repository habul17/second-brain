import { NextResponse, type NextRequest } from "next/server"
import { getSessionCookie } from "better-auth/cookies"

// "/preview" holds design mockups; its layout returns 404 in production.
const PUBLIC = ["/start", "/login", "/signup", "/forgot-password", "/reset-password", "/landing", "/assets", "/preview", "/share"]

// Fast, optimistic check: no session cookie → go log in. Pages still verify the session for real.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next()
  if (!getSessionCookie(request)) {
    // Visitors see the landing page at "/"; every other page sends them to log in.
    if (pathname === "/") return NextResponse.rewrite(new URL("/landing/index.html", request.url))
    const login = new URL("/login", request.url)
    login.searchParams.set("next", pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }
  return NextResponse.next()
}

export const config = {
  // Everything except API routes, Next internals and static files.
  matcher: ["/((?!api|_next|sw\\.js|manifest\\.webmanifest|icon|apple-icon|.*\\.(?:svg|png|ico|txt|json)$).*)"],
}
