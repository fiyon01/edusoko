import { createBrowserClient } from "@supabase/ssr";

export function createClient(keepLoggedIn = true) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key, {
    isSingleton: false,
    cookieOptions: keepLoggedIn
      ? { maxAge: 60 * 60 * 24 * 30 }
      : {},
  });
}
