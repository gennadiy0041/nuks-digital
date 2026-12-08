import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Оптимистичный редирект: без cookie сессии кабинет не открываем.
 * Это НЕ проверка доступа — её делают requireAuth() и src/lib/dal на сервере в каждом запросе.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/parent/:path*", "/admin/:path*"],
};
