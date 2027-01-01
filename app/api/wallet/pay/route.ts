import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Account services unavailable." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });

  try {
    const body = await request.json();
    const purpose = String(body.purpose || "");
    const targetId = String(body.targetId || "");
    if (!["connection_fee", "delivery_fee"].includes(purpose) || !/^[0-9a-f-]{36}$/i.test(targetId)) {
      return NextResponse.json({ error: "Invalid wallet payment request." }, { status: 400 });
    }
    const { data, error } = await supabase.rpc("pay_edu_wallet_service", {
      p_purpose: purpose, p_target_id: targetId
    });
    if (error) {
      console.error("[wallet/pay] Service payment failed:", { code: error.code, message: error.message });
      return NextResponse.json({ error: "Could not complete wallet payment. Refresh and try again." }, { status: 400 });
    }
    const result = data as { status?: string; balance_kes?: number; required_kes?: number; amount_kes?: number };
    if (result.status === "payment_pending") return NextResponse.json({ error: "A direct M-Pesa payment is already pending. Wait for its result before choosing wallet payment." }, { status: 409 });
    if (result.status === "insufficient") {
      return NextResponse.json({
        status: "insufficient", balanceKes: result.balance_kes || 0,
        requiredKes: result.required_kes || 0,
        shortfallKes: Math.max(0, (result.required_kes || 0) - (result.balance_kes || 0))
      }, { status: 402 });
    }
    return NextResponse.json({
      status: result.status, amountKes: result.amount_kes || 0,
      balanceKes: result.balance_kes || 0
    });
  } catch {
    return NextResponse.json({ error: "Could not process wallet payment." }, { status: 400 });
  }
}
