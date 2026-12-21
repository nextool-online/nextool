import { NextResponse } from "next/server";

import type { NextRequest } from "next/server";
import { refreshSupabaseSession } from "./lib/supabase/update-session";

const supportedLocales = ["en", "pt"];
const disabledLocales = ["it", "es", "fr", "de", "ro", "pl", "nl", "tr", "ar"];
const defaultLocale = "en";

function getPreferredLocale(acceptLanguage: string) {
  return (
    supportedLocales.find((locale) =>
      acceptLanguage.toLowerCase().includes(locale)
    ) || defaultLocale
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/l/riattiva") ||
    pathname.startsWith("/l/nonna-pina") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const acceptLanguage = request.headers.get("accept-language") || "";
  const preferredLocale = getPreferredLocale(acceptLanguage);
  const [, firstSegment, ...remainingSegments] = pathname.split("/");

  if (supportedLocales.includes(firstSegment)) {
    const localePrefix = `/${firstSegment}`;
    const isAuthPath =
      pathname === `${localePrefix}/app` ||
      pathname.startsWith(`${localePrefix}/app/`) ||
      pathname === `${localePrefix}/login` ||
      pathname === `${localePrefix}/signup` ||
      pathname.startsWith(`${localePrefix}/auth/`);

    if (isAuthPath) {
      const refreshedResponse = await refreshSupabaseSession(request);
      if (refreshedResponse) return refreshedResponse;
    }

    return NextResponse.next();
  }

  if (disabledLocales.includes(firstSegment)) {
    const remainingPath = remainingSegments.join("/");
    const destinationPath = remainingPath
      ? `/${preferredLocale}/${remainingPath}`
      : `/${preferredLocale}`;

    return NextResponse.redirect(new URL(destinationPath, request.url), 308);
  }

  return NextResponse.redirect(
    new URL(`/${preferredLocale}${pathname}`, request.url),
    308
  );
}

export const config = {
  matcher: ["/((?!_next).*)"],
};
