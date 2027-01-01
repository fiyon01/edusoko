import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { data, error } = await supabase.rpc("edu_wallet_balance");
  if (error) return NextResponse.json({ error: "Wallet balance unavailable." }, { status: 503 });
  return NextResponse.json({ balanceKes: Number(data || 0) });
}
