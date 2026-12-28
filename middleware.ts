import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();
  const protectedPath = request.nextUrl.pathname.startsWith("/account") ||
    request.nextUrl.pathname.startsWith("/sell") ||
    request.nextUrl.pathname.startsWith("/rider/dashboard");
  if (protectedPath && !user) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/login";
    destination.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(destination);
  }
  if (protectedPath && user && !user.email_confirmed_at) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/login";
    destination.search = "?message=confirm-email";
    return NextResponse.redirect(destination);
  }
  if (user && user.email_confirmed_at && ["/login", "/signup", "/register"].includes(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/account", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/account/:path*", "/sell/:path*", "/rider/dashboard/:path*", "/login", "/signup", "/register"],
};
