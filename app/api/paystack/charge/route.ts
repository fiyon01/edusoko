import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

export const runtime = "nodejs";
const json = (error: string, status = 400) => NextResponse.json({ error }, { status });
function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^0[17][0-9]{8}$/.test(digits)) return "254" + digits.slice(1);
  if (/^254[17][0-9]{8}$/.test(digits)) return digits;
  if (/^[17][0-9]{8}$/.test(digits)) return "254" + digits;
  return null;
}
function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Payment service is not configured.");
  return createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function POST(request: Request) {
  let attemptId: string | null = null;
  let feePaymentId: string | null = null;
  let deliveryRequestId: string | null = null;
  let purpose: string | null = null;
  try {
    const authorization = request.headers.get("authorization");
    const bearerMatch = authorization?.match(/^Bearer\\s+(.+)$/i);
    let supabase: NonNullable<Awaited<ReturnType<typeof createServerClient>>>;
    let user: User | null = null;
    let authError: { name?: string; message: string; status?: number; code?: string } | null = null;

    if (bearerMatch) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) return json("Account services are unavailable.", 503);
      const token = bearerMatch[1].trim();
      const bearerClient = createAdminClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: "Bearer " + token } },
      });
      const result = await bearerClient.auth.getUser(token);
      user = result.data.user;
      authError = result.error;
      supabase = bearerClient;
    } else {
      const cookieClient = await createServerClient();
      if (!cookieClient) return json("Account services are unavailable.", 503);
      supabase = cookieClient;
      const result = await cookieClient.auth.getUser();
      user = result.data.user;
      authError = result.error;
    }

    if (authError) {
      // Log only safe Auth error metadata; never log request cookies or tokens.
      console.error("[paystack/charge] Supabase getUser failed:", {
        name: authError.name,
        message: authError.message,
        status: authError.status,
        code: authError.code,
      });
    }
    if (!user) return json("Sign in to continue.", 401);
    if (!user.email) return json("Add an email address to your EduSoko account before paying.", 400);
    const body = await request.json();
    purpose = String(body.purpose || "");
    const phone = normalizePhone(String(body.phone || ""));
    const coverOtherParty = body.coverOtherParty === true;
    if (!["connection_fee", "delivery_fee", "wallet_deposit"].includes(purpose)) return json("Choose a valid payment purpose.");
    if ((purpose !== "connection_fee" || coverOtherParty) && !phone) return json("Enter a valid Safaricom number, e.g. 0712345678.");
    const admin = adminClient();

    let amountKes = 0;
    let connectionPaymentId: string | null = null;

    if (purpose === "wallet_deposit") {
      amountKes = Number(body.amountKes);
      if (!Number.isSafeInteger(amountKes) || amountKes < 50 || amountKes > 50000) {
        return json("Enter a wallet deposit between KSh 50 and KSh 50,000.");
      }
    } else if (purpose === "connection_fee") {
      const conversationId = String(body.conversationId || "");
      if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return json("Invalid conversation.");
      const { data: conversation } = await supabase.from("conversations")
        .select("id,listing_id,buyer_id,seller_id").eq("id", conversationId).maybeSingle();
      if (!conversation || ![conversation.buyer_id, conversation.seller_id].includes(user.id)) return json("Only conversation participants can pay the connection fee.", 403);
      const { data: requestState, error: requestError } = await supabase.rpc("request_connection_unlock", { p_conversation_id: conversationId });
      if (requestError) return json("Could not start the connection request. Refresh and try again.", 503);
      if (requestState === "unlocked") return NextResponse.json({ unlocked: true });
      // Eligibility is conversation-wide because one buyer/seller thread can contain
      // several listings. The database RPC is the single source of truth.
      const { data: feeStatus, error: feeStatusError } = await supabase.rpc(
        "connection_fee_status",
        { p_conversation_id: conversationId }
      );
      if (feeStatusError || !feeStatus?.[0]) {
        console.error("[paystack/charge] Could not verify connection-fee eligibility:", {
          code: feeStatusError?.code,
          message: feeStatusError?.message,
        });
        return json("Could not verify this conversation's connection-fee status. Please refresh and try again.", 503);
      }
      if (feeStatus[0].payment_status === "not_required") {
        return json("This conversation does not require a connection fee.");
      }
      if (feeStatus[0].is_unlocked) return NextResponse.json({ unlocked: true });
      if (coverOtherParty) {
        const paidAt = feeStatus[0].paid_at ? new Date(feeStatus[0].paid_at).getTime() : 0;
        if (user.id !== conversation.buyer_id || !feeStatus[0].buyer_paid || feeStatus[0].seller_paid) return json("This option is only available to a buyer who has already paid.", 403);
        if (!paidAt || Date.now() - paidAt < 15 * 60 * 1000) return json("You can cover the seller's fee after 15 minutes.", 409);
        const { data: existingSellerPayment } = await admin.from("connection_fee_payments").select("id,status").eq("conversation_id", conversationId).eq("payer_id", conversation.seller_id).in("status", ["pending", "initiated", "paid"]).limit(1).maybeSingle();
        if (existingSellerPayment?.status === "paid") return NextResponse.json({ unlocked: true });
        if (existingSellerPayment) return NextResponse.json({ waiting: true, message: "The seller's payment is already being processed." });
        const { data: linkedListings } = await admin.from("conversation_listings").select("listing_id,created_at").eq("conversation_id", conversationId).order("created_at", { ascending: false });
        const candidateIds = [...new Set([conversation.listing_id, ...(linkedListings || []).map((item: { listing_id: string }) => item.listing_id)])];
        const { data: eligibleListings } = await admin.from("listings").select("id,listing_type").in("id", candidateIds).in("listing_type", ["sale", "exchange"]);
        const feeListingId = eligibleListings?.find(item => item.id === conversation.listing_id)?.id || eligibleListings?.[0]?.id;
        if (!feeListingId) return json("This conversation does not require a connection fee.");
        const { data: fee, error: feeError } = await admin.from("connection_fee_payments").insert({
          conversation_id: conversation.id, listing_id: feeListingId, buyer_id: conversation.buyer_id,
          seller_id: conversation.seller_id, payer_id: conversation.seller_id, paid_by_user_id: user.id,
          amount_kes: 35, provider: "paystack", phone_number: phone, status: "pending"
        }).select("id").single();
        if (feeError || !fee) return json("Could not prepare the seller's connection payment. Please try again.", 500);
        feePaymentId = fee.id;
        connectionPaymentId = fee.id;
        amountKes = 35;
      } else {
        if (feeStatus[0].current_user_paid) return NextResponse.json({ waiting: true, message: "Your KSh 35 payment is confirmed. Waiting for the other member." });
        const { data: creditApplied, error: creditError } = await supabase.rpc(
          "apply_connection_fee_credit", { p_conversation_id: conversationId }
        );
      if (creditError) {
        console.error("[paystack/charge] Could not apply connection credit:", { code: creditError.code, message: creditError.message });
        return json("Could not apply your connection credit. Please refresh and try again.", 503);
      }
      if (creditApplied) return NextResponse.json({ success: true, credited: true, message: "Your KSh 35 connection credit has been applied. No M-Pesa payment is needed." });
      if (!phone) return json("No reusable KSh 35 credit is eligible for this conversation. Enter your Safaricom number to pay directly, or use an eligible credit on another connection.");

      // Store the actual fee-eligible listing, not a different listing that may
      // currently be selected as the shared conversation's display context.
      const { data: linkedListings } = await admin.from("conversation_listings")
        .select("listing_id,created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false });
      const candidateIds = [...new Set([
        conversation.listing_id,
        ...(linkedListings || []).map((item: { listing_id: string }) => item.listing_id),
      ])];
      const { data: eligibleListings } = await admin.from("listings")
        .select("id,listing_type")
        .in("id", candidateIds)
        .in("listing_type", ["sale", "exchange"]);
      const feeListingId = eligibleListings?.find(item => item.id === conversation.listing_id)?.id
        || eligibleListings?.[0]?.id;
      if (!feeListingId) return json("This conversation does not require a connection fee.");
      const { data: open } = await admin.from("connection_fee_payments")
        .select("id,status,provider,created_at").eq("conversation_id", conversationId)
        .eq("payer_id", user.id).in("status", ["pending", "initiated"])
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (open) {
        const age = Date.now() - new Date(open.created_at).getTime();
        if (age < 180000) return NextResponse.json({ waiting: true, message: "A payment request is already active. Complete the M-Pesa prompt or wait for its status." });
        await admin.from("connection_fee_payments").update({ status: "expired", result_description: "Payment request expired." }).eq("id", open.id);
      }
      const { data: fee, error: feeError } = await admin.from("connection_fee_payments").insert({
        conversation_id: conversation.id, listing_id: feeListingId,
        buyer_id: conversation.buyer_id, seller_id: conversation.seller_id, payer_id: user.id, amount_kes: 35,
        provider: "paystack", phone_number: phone, status: "pending"
      }).select("id").single();
      if (feeError || !fee) return json("Could not prepare your connection payment. Please try again.", 500);
      feePaymentId = fee.id;
      connectionPaymentId = fee.id;
      amountKes = 35;
      }
    } else {
      const deliveryId = String(body.deliveryRequestId || "");
      if (!/^[0-9a-f-]{36}$/i.test(deliveryId)) return json("Invalid delivery request.");
      const { data: delivery } = await supabase.from("delivery_requests")
        .select("id,buyer_id,status,quote_kes,buyer_quote_accepted_at,seller_package_ready_at,delivery_payment_status,delivery_payment_reference")
        .eq("id", deliveryId).maybeSingle();
      if (!delivery || delivery.buyer_id !== user.id) return json("Only the buyer can pay the delivery fee.", 403);
      if (!["awaiting_payment", "awaiting_seller_ready"].includes(delivery.status) || !delivery.quote_kes ||
          !delivery.buyer_quote_accepted_at) {
        if (delivery?.delivery_payment_status === "paid") return NextResponse.json({ paid: true, status: delivery.status });
        return json("Accept the delivery quote before paying the delivery fee.");
      }
      if (delivery.delivery_payment_status === "pending" && delivery.delivery_payment_reference) {
        const { data: current } = await admin.from("platform_payment_attempts")
          .select("id,status,created_at").eq("reference", delivery.delivery_payment_reference).maybeSingle();
        if (current && ["pending", "initiated"].includes(current.status) &&
            Date.now() - new Date(current.created_at).getTime() < 180000) {
          return NextResponse.json({ waiting: true, message: "A delivery payment prompt is already active. Complete it on your phone." });
        }
        if (current && current.status !== "paid") await admin.from("platform_payment_attempts")
          .update({ status: "failed", provider_message: "M-Pesa approval window expired.", updated_at: new Date().toISOString() }).eq("id", current.id);
      }
      deliveryRequestId = delivery.id;
      amountKes = delivery.quote_kes;
      const { data: claimedDelivery, error: claimError } = await admin.from("delivery_requests")
        .update({ delivery_payment_status: "pending" })
        .eq("id", delivery.id).eq("status", delivery.status)
        .eq("delivery_payment_status", delivery.delivery_payment_status)
        .select("id").maybeSingle();
      if (claimError || !claimedDelivery) {
        return json("The delivery payment state has changed. Refresh the transaction before trying again.", 409);
      }
    }

    const reference = "ES" + randomBytes(16).toString("hex");
    const { data: attempt, error: attemptError } = await admin.from("platform_payment_attempts").insert({
      purpose, connection_fee_payment_id: connectionPaymentId, delivery_request_id: deliveryRequestId,
      payer_id: user.id, amount_kes: amountKes, phone_number: phone, reference, status: "pending"
    }).select("id").single();
    if (attemptError || !attempt) {
      if (deliveryRequestId) {
        const { data: activeAttempt } = await admin.from("platform_payment_attempts")
          .select("reference,status").eq("delivery_request_id", deliveryRequestId)
          .in("status", ["pending", "initiated"]).maybeSingle();
        if (activeAttempt) return NextResponse.json({ waiting: true, message: "A delivery payment prompt is already active. Complete it on your phone." });
        await admin.from("delivery_requests").update({ delivery_payment_status: "failed" }).eq("id", deliveryRequestId).eq("delivery_payment_status", "pending");
      }
      if (feePaymentId) await admin.from("connection_fee_payments").update({ status: "failed" }).eq("id", feePaymentId).in("status", ["pending", "initiated"]);
      return json("Could not prepare your M-Pesa payment. Please try again.", 500);
    }
    attemptId = attempt.id;

    if (feePaymentId) await admin.from("connection_fee_payments")
      .update({ provider: "paystack", paystack_reference: reference, updated_at: new Date().toISOString() })
      .eq("id", feePaymentId).eq("status", "pending");
    if (deliveryRequestId) await admin.from("delivery_requests")
      .update({ delivery_payment_status: "pending", delivery_payment_reference: reference })
      .eq("id", deliveryRequestId).eq("status", "awaiting_payment");

    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new Error("Paystack is not configured yet. Add PAYSTACK_SECRET_KEY to the server environment.");
    let response: Response;
    let result: { status?: boolean; message?: string; type?: string; code?: string; meta?: { nextStep?: string; next_step?: string }; data?: { reference?: string; status?: string; display_text?: string; message?: string } };
    try {
      response = await fetch("https://api.paystack.co/charge", {
        method: "POST",
        headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          amount: amountKes * 100,
          currency: "KES",
          reference,
          mobile_money: { phone: "+" + phone, provider: "mpesa" },
          metadata: { purpose, payment_attempt_id: attempt.id }
        }),
        cache: "no-store"
      });
      const responseText = await response.text();
      try {
        result = JSON.parse(responseText);
      } catch {
        result = {};
      }
    } catch (providerError) {
      // A timeout/network failure is ambiguous: Paystack may have accepted the
      // charge even though this server never received its response. Keep the
      // reference alive and let the status endpoint verify it before any retry.
      console.error("[paystack/charge] Provider request outcome is uncertain:", {
        error: providerError instanceof Error ? providerError.message : "Unknown network error",
        attemptId: attempt.id,
        purpose,
      });
      const message = "We sent the payment request but could not confirm Paystack's response. Do not start another payment yet; keep this window open while we check its status.";
      await admin.from("platform_payment_attempts").update({
        status: "initiated", provider_message: message, updated_at: new Date().toISOString()
      }).eq("id", attempt.id).eq("status", "pending");
      if (feePaymentId) await admin.from("connection_fee_payments")
        .update({ status: "initiated", result_description: message, updated_at: new Date().toISOString() })
        .eq("id", feePaymentId).eq("status", "pending");
      return NextResponse.json({ success: true, waiting: true, reference, message });
    }

    const referenceMatches = String(result.data?.reference || "") === reference;
    const providerAccepted = response.ok && result.status === true && referenceMatches;
    if (!providerAccepted) {
      const providerMessage = String(result.data?.message || result.message || "Paystack did not confirm the charge request.");
      const isAmbiguous = response.status >= 500 || response.status === 408 || response.status === 429 ||
        (response.ok && result.status === true && !referenceMatches);
      console.error("[paystack/charge] Charge response diagnostic:", {
        httpStatus: response.status,
        providerStatus: result.status ?? null,
        providerChargeStatus: result.data?.status ?? null,
        providerDataMessage: result.data?.message ?? null,
        providerType: result.type ?? null,
        providerCode: result.code ?? null,
        providerNextStep: result.meta?.nextStep ?? result.meta?.next_step ?? null,
        referenceMatches,
        providerMessage,
        phoneLength: phone?.length ?? 0,
        phoneCountryCode: phone?.startsWith("254") ?? false,
        phonePrefix: phone?.slice(0, 5) ?? null,
        attemptId: attempt.id,
        purpose,
      });

      if (isAmbiguous) {
        // Do not mark a potentially accepted charge as failed. The status route
        // will verify this exact reference and settle the ledger if successful.
        const message = "Paystack's response was interrupted. We are checking whether the M-Pesa request was received. Please do not retry yet.";
        await admin.from("platform_payment_attempts").update({
          status: "initiated", provider_message: message, updated_at: new Date().toISOString()
        }).eq("id", attempt.id).eq("status", "pending");
        if (feePaymentId) await admin.from("connection_fee_payments")
          .update({ status: "initiated", result_description: message, updated_at: new Date().toISOString() })
          .eq("id", feePaymentId).eq("status", "pending");
        return NextResponse.json({ success: true, waiting: true, reference, message });
      }

      const message = /payment method not configured|mobile money.*not enabled|mpesa.*not enabled/i.test(providerMessage)
        ? "M-Pesa is not enabled for this Paystack account. In Paystack Dashboard, open Preferences and enable M-Pesa, then confirm this deployment uses the matching test or live secret key."
        : providerMessage;
      await admin.from("platform_payment_attempts").update({ status: "failed", provider_message: message, updated_at: new Date().toISOString() }).eq("id", attempt.id).in("status", ["pending", "initiated"]);
      if (feePaymentId) await admin.from("connection_fee_payments").update({ status: "failed", result_description: message }).eq("id", feePaymentId);
      if (deliveryRequestId) await admin.from("delivery_requests").update({ delivery_payment_status: "failed" }).eq("id", deliveryRequestId).eq("delivery_payment_status", "pending");
      return json(message, 502);
    }

    await admin.from("platform_payment_attempts").update({
      status: "initiated",
      provider_message: String(result.data?.display_text || "M-Pesa prompt sent."),
      updated_at: new Date().toISOString()
    }).eq("id", attempt.id).eq("status", "pending");
    if (feePaymentId) await admin.from("connection_fee_payments").update({ status: "initiated", updated_at: new Date().toISOString() }).eq("id", feePaymentId).eq("status", "pending");

    return NextResponse.json({
      success: true, waiting: true, reference,
      message: String(result.data?.display_text || "Check your phone for the M-Pesa prompt and enter your PIN.")
    });
  } catch (error) {
    if (attemptId) {
      try { const admin = adminClient(); await admin.from("platform_payment_attempts").update({ status: "failed", provider_message: error instanceof Error ? error.message : "Payment initialisation failed.", updated_at: new Date().toISOString() }).eq("id", attemptId).in("status", ["pending", "initiated"]); } catch {}
    }
    if (feePaymentId) {
      try { await adminClient().from("connection_fee_payments").update({ status: "failed" }).eq("id", feePaymentId).in("status", ["pending", "initiated"]); } catch {}
    }
    if (deliveryRequestId) {
      try { await adminClient().from("delivery_requests").update({ delivery_payment_status: "failed" }).eq("id", deliveryRequestId).eq("delivery_payment_status", "pending"); } catch {}
    }
    return json(error instanceof Error ? error.message : "Could not start M-Pesa payment.", 500);
  }
}
