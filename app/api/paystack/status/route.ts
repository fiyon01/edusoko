import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient, type User } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  const bearerMatch = authorization?.match(/^Bearer\\s+(.+)$/i);
  let supabase: NonNullable<Awaited<ReturnType<typeof createServerClient>>>;
  let user: User | null = null;

  if (bearerMatch) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return NextResponse.json({ error: "Account services unavailable" }, { status: 503 });
    const token = bearerMatch[1].trim();
    const bearerClient = createSupabaseClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data, error } = await bearerClient.auth.getUser(token);
    if (error || !data.user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    supabase = bearerClient;
    user = data.user;
  } else {
    const cookieClient = await createServerClient();
    if (!cookieClient) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
    const { data, error } = await cookieClient.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    supabase = cookieClient;
    user = data.user;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Payment service unavailable" }, { status: 503 });
  const admin = createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const params = new URL(request.url).searchParams;
  const purpose = params.get("purpose");
  const id = params.get("id");
  if (!id || !["connection_fee", "delivery_fee"].includes(purpose || "")) return NextResponse.json({ error: "Payment reference required." }, { status: 400 });

  let targetId = id;
  if (purpose === "connection_fee") {
    const { data: fee } = await admin.from("connection_fee_payments").select("id")
      .eq("conversation_id", id).eq("payer_id", user.id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!fee) {
      const { data: state } = await supabase.rpc("connection_fee_status", { p_conversation_id: id });
      return NextResponse.json({ paid: Boolean(state?.[0]?.is_unlocked), state: state?.[0] || null });
    }
    targetId = fee.id;
  }
  let query = admin.from("platform_payment_attempts").select("id,reference,amount_kes,status,created_at,updated_at,purpose,connection_fee_payment_id,delivery_request_id").eq("payer_id", user.id).eq("purpose", purpose);
  query = purpose === "connection_fee" ? query.eq("connection_fee_payment_id", targetId) : query.eq("delivery_request_id", id);
  const { data: attempt } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!attempt) {
    if (purpose === "connection_fee") {
      const { data: state } = await supabase.rpc("connection_fee_status", { p_conversation_id: id });
      return NextResponse.json({ paid: Boolean(state?.[0]?.is_unlocked), state: state?.[0] || null });
    }
    return NextResponse.json({ paid: false, status: "unpaid" });
  }

  if (attempt.status === "initiated" && Date.now() - new Date(attempt.updated_at).getTime() > 20000) {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (secret) {
      try {
        const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(attempt.reference), {
          headers: { Authorization: "Bearer " + secret }, cache: "no-store"
        });
        const responseText = await response.text();
        let result: { status?: boolean; message?: string; data?: { status?: string; currency?: string; amount?: number; gateway_response?: string; message?: string } } = {};
        try {
          result = JSON.parse(responseText);
        } catch {
          // A non-JSON gateway response is inconclusive; never treat it as a
          // failed payment because the charge may already have been accepted.
        }

        const verifiedSuccess = response.ok && result.status === true &&
          result.data?.status === "success" && result.data?.currency === "KES" &&
          Number(result.data?.amount) === attempt.amount_kes * 100;

        if (verifiedSuccess) {
          const { error: confirmError } = await admin.rpc("confirm_paystack_platform_payment", {
            p_reference: attempt.reference,
            p_amount_subunits: Number(result.data?.amount),
            p_currency: String(result.data?.currency)
          });
          if (confirmError) console.error("[paystack/status] Verified payment could not be recorded:", {
            attemptId: attempt.id, code: confirmError.code, message: confirmError.message
          });
        } else {
          const ageMs = Date.now() - new Date(attempt.created_at).getTime();
          const explicitFailure = response.ok && (
            result.status === false ||
            (result.status === true && Boolean(result.data?.status) && result.data?.status !== "success")
          );
          const referenceNotFound = response.status === 404;
          // M-PESA authorisation has a 180-second window. Only close an
          // ambiguous attempt after that window and a definitive provider
          // failure/not-found response. A Paystack 5xx remains inconclusive.
          if (ageMs > 180000 && (explicitFailure || referenceNotFound)) {
            const failureMessage = String(
              result.data?.gateway_response || result.data?.message ||
              result.message || "Payment was not completed."
            );
            await admin.from("platform_payment_attempts").update({
              status: "failed", provider_message: failureMessage, updated_at: new Date().toISOString()
            }).eq("id", attempt.id).in("status", ["pending", "initiated"]);
            if (purpose === "connection_fee" && attempt.connection_fee_payment_id) {
              await admin.from("connection_fee_payments").update({
                status: "failed", result_description: failureMessage, updated_at: new Date().toISOString()
              }).eq("id", attempt.connection_fee_payment_id).in("status", ["pending", "initiated"]);
            }
            if (purpose === "delivery_fee" && attempt.delivery_request_id) {
              await admin.from("delivery_requests").update({ delivery_payment_status: "failed" })
                .eq("id", attempt.delivery_request_id).eq("delivery_payment_status", "pending");
            }
          } else {
            await admin.from("platform_payment_attempts").update({
              updated_at: new Date().toISOString()
            }).eq("id", attempt.id);
          }
        }
      } catch (verificationError) {
        // Keep the attempt initiated. A temporary verification outage must not
        // invite a second charge while the first charge's outcome is unknown.
        console.error("[paystack/status] Verification request failed:", {
          attemptId: attempt.id,
          error: verificationError instanceof Error ? verificationError.message : "Unknown verification error"
        });
      }
    }
  }

  const { data: latest } = await admin.from("platform_payment_attempts").select("status,amount_kes,reference")
    .eq("id", attempt.id).maybeSingle();
  if (purpose === "connection_fee") {
    const { data: state } = await supabase.rpc("connection_fee_status", { p_conversation_id: id });
    return NextResponse.json({ paid: Boolean(state?.[0]?.is_unlocked), state: state?.[0] || null, paymentStatus: latest?.status || attempt.status });
  }
  const { data: delivery } = await supabase.from("delivery_requests")
    .select("delivery_payment_status,status").eq("id", id).maybeSingle();
  return NextResponse.json({ paid: delivery?.delivery_payment_status === "paid", status: delivery?.status, paymentStatus: latest?.status || attempt.status });
}
