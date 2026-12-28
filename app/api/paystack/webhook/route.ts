import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";
  const expected = createHmac("sha512", secret).update(raw).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, "hex"); } catch { return NextResponse.json({ error: "Invalid signature." }, { status: 401 }); }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  try {
    const event = JSON.parse(raw);
    if (event.event !== "charge.success") return NextResponse.json({ received: true });
    const reference = String(event.data?.reference || "");
    if (!reference) return NextResponse.json({ error: "Missing reference." }, { status: 400 });

    const verifyResponse = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { Authorization: "Bearer " + secret }, cache: "no-store"
    });
    const verified = await verifyResponse.json();
    const data = verified.data;
    if (!verifyResponse.ok || !verified.status || data?.status !== "success" ||
        data?.currency !== "KES" || data?.channel !== "mobile_money" || !Number.isInteger(Number(data?.amount))) {
      return NextResponse.json({ error: "Transaction verification did not confirm payment." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return NextResponse.json({ error: "Payment ledger is unavailable." }, { status: 503 });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: confirmed, error } = await admin.rpc("confirm_paystack_platform_payment", {
      p_reference: reference, p_amount_subunits: Number(data.amount), p_currency: String(data.currency)
    });
    if (error) {
      // A duplicate success event may arrive after the first successful confirmation.
      const { data: existing } = await admin.from("platform_payment_attempts").select("status")
        .eq("reference", reference).maybeSingle();
      if (existing?.status !== "paid") return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ received: true, result: confirmed || "already_paid" });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
