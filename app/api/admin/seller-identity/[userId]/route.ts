import { createDecipheriv } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return NextResponse.json({ error: "Invalid seller account." }, { status: 400 });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Account services are unavailable." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_app_admin");
  if (adminError || !isAdmin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  const keyValue = process.env.SELLER_ID_ENCRYPTION_KEY || "";
  if (!/^[a-fA-F0-9]{64}$/.test(keyValue)) {
    return NextResponse.json({ error: "Seller ID decryption is not configured." }, { status: 503 });
  }
  const { data: record, error } = await supabase
    .from("seller_identity_records")
    .select("encrypted_id,iv,auth_tag,last_four")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !record) return NextResponse.json({ error: "Seller identity record not found." }, { status: 404 });

  const { error: auditError } = await supabase.from("seller_identity_access_events").insert({
    actor_id: user.id,
    subject_user_id: userId,
    action: "viewed",
  });
  if (auditError) return NextResponse.json({ error: "Could not record the secure access audit. ID remains hidden." }, { status: 503 });

  try {
    const key = Buffer.from(keyValue, "hex");
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(record.iv, "base64"));
    decipher.setAAD(Buffer.from(`edusoko:seller-identity:${userId}`));
    decipher.setAuthTag(Buffer.from(record.auth_tag, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(record.encrypted_id, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return NextResponse.json({ nationalId: plain, lastFour: record.last_four }, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch {
    return NextResponse.json({ error: "Could not decrypt this identity record." }, { status: 500 });
  }
}
