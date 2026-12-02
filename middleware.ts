import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/lib/crypto";
import { ADMIN_SESSION_COOKIE } from "@/lib/security";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();

  // Security headers applied across all responses
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  // Protect /admin/* pages (except /admin/login)
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const sessionSecret = process.env.SESSION_SECRET?.trim() || "";
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

    if (!token || !sessionSecret) {
      const loginUrl = new URL("/admin/login", request.url);
      return NextResponse.redirect(loginUrl);
    }

    const verified = await verifyToken(token, sessionSecret);
    if (!verified) {
      const loginUrl = new URL("/admin/login", request.url);
      const redirectRes = NextResponse.redirect(loginUrl);
      redirectRes.cookies.delete(ADMIN_SESSION_COOKIE);
      return redirectRes;
    }

    if (pathname === "/admin") {
      return NextResponse.redirect(new URL("/admin/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
