import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  // With WEB=off the server has no site at all, only /api for the apps.
  if (process.env.WEB === "off") return new NextResponse(null, { status: 404 });
  // A quick redirect for visitors without a session cookie. The page itself checks the session for real.
  if (request.nextUrl.pathname === "/" && !getSessionCookie(request)) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = { matcher: "/((?!api/).*)" };
