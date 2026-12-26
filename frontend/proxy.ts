import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./src/shared/i18n/routing";

const API_PATH = "/api/";
const ACCESS_COOKIE = "akdf_access";
const CABINET_PATH = new RegExp(
  `^/(${routing.locales.join("|")})(/(?:applicant|analyst|board|expert|admin|profile|second-step)(?:/.*)?)$`,
);

const intlMiddleware = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith(API_PATH)) {
    return NextResponse.next({ request: { headers: new Headers(request.headers) } });
  }
  const match = CABINET_PATH.exec(request.nextUrl.pathname);
  if (match && !request.cookies.has(ACCESS_COOKIE)) {
    const [, locale, rest] = match;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale ?? routing.defaultLocale}/login`;
    url.search = new URLSearchParams({
      next: `${rest ?? "/"}${request.nextUrl.search}`,
    }).toString();
    return NextResponse.redirect(url);
  }
  return intlMiddleware(request);
}

export const config = {
  matcher: ["/api/:path*", "/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};
