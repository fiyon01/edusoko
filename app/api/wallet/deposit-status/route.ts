import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createServerClient();
  if (!supabase) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const reference = new URL(request.url).searchParams.get("reference") || "";
  if (!/^ES[a-f0-9]{32}$/i.test(reference)) {
    return NextResponse.json({ error: "Invalid deposit reference." }, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!url || !key || !secret) return NextResponse.json({ error: "Wallet payment service unavailable." }, { status: 503 });
  const admin = createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: attempt } = await admin.from("platform_payment_attempts")
    .select("id,reference,amount_kes,status,created_at,updated_at")
    .eq("reference", reference).eq("payer_id", user.id).eq("purpose", "wallet_deposit").maybeSingle();
  if (!attempt) return NextResponse.json({ error: "Deposit not found." }, { status: 404 });

  if (attempt.status === "pending" || attempt.status === "initiated") {
    try {
      const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
        headers: { Authorization: "Bearer " + secret }, cache: "no-store"
      });
      const result = await response.json();
      const success = response.ok && result.status === true && result.data?.status === "success" &&
        result.data?.currency === "KES" && result.data?.channel === "mobile_money" &&
        Number(result.data?.amount) === attempt.amount_kes * 100;
      if (success) {
        const { error } = await admin.rpc("confirm_paystack_platform_payment", {
          p_reference: reference, p_amount_subunits: Number(result.data.amount), p_currency: "KES"
        });
        if (error) console.error("[wallet/deposit-status] Verified deposit could not be recorded:", {
          attemptId: attempt.id, code: error.code, message: error.message
        });
      } else {
        const explicitFailure = response.ok && (
          result.status === false ||
          (result.status === true && Boolean(result.data?.status) && result.data.status !== "success")
        );
        const age = Date.now() - new Date(attempt.created_at).getTime();
        if (age > 180000 && (explicitFailure || response.status === 404)) {
          await admin.from("platform_payment_attempts").update({
            status: "failed",
            provider_message: String(result.data?.gateway_response || result.message || "M-Pesa payment was not completed."),
            updated_at: new Date().toISOString()
          }).eq("id", attempt.id).in("status", ["pending", "initiated"]);
        }
      }
    } catch (error) {
      console.error("[wallet/deposit-status] Verification unavailable:", error instanceof Error ? error.message : "Unknown error");
    }
  }

  const { data: latest } = await admin.from("platform_payment_attempts")
    .select("status,amount_kes").eq("id", attempt.id).maybeSingle();
  const { data: balance } = await supabase.rpc("edu_wallet_balance");
  return NextResponse.json({
    paid: latest?.status === "paid",
    status: latest?.status || attempt.status,
    amountKes: latest?.amount_kes || attempt.amount_kes,
    balanceKes: Number(balance || 0)
  });
}
