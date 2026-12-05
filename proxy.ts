import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

// Without a session every page redirects to /login; a signed-in user skips /login.
// The "no active plan → /onboarding" redirect needs the database, so it lives in the pages.
const withAuth = auth((request) => {
  const isLoggedIn = Boolean(request.auth?.user);
  const isLoginPage = request.nextUrl.pathname.startsWith("/login");
  if (isLoginPage && isLoggedIn) return NextResponse.redirect(new URL("/dashboard", request.nextUrl));
  if (!isLoginPage && !isLoggedIn) return NextResponse.redirect(new URL("/login", request.nextUrl));
  return NextResponse.next();
});

export function proxy(request: NextRequest, event: NextFetchEvent) {
  return withAuth(request, event as never);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
