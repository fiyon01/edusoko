import { createCipheriv, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function getEncryptionKey() {
  const value = process.env.SELLER_ID_ENCRYPTION_KEY || "";
  if (!/^[a-fA-F0-9]{64}$/.test(value)) return null;
  return Buffer.from(value, "hex");
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Account services are not configured." }, { status: 503 });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  let body: { nationalId?: string; consent?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const nationalId = (body.nationalId || "").replace(/\s+/g, "");
  if (!/^[0-9]{7,10}$/.test(nationalId)) {
    return NextResponse.json({ error: "Enter a valid Kenyan National ID number (7–10 digits)." }, { status: 400 });
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: "Please confirm how your National ID will be used." }, { status: 400 });
  }

  const key = getEncryptionKey();
  if (!key) {
    return NextResponse.json({ error: "Secure ID storage is not configured yet. Please contact EduSoko support." }, { status: 503 });
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`edusoko:seller-identity:${user.id}`));
  const encrypted = Buffer.concat([cipher.update(nationalId, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const { error } = await supabase.rpc("save_seller_identity", {
    p_encrypted_id: encrypted.toString("base64"),
    p_iv: iv.toString("base64"),
    p_auth_tag: authTag.toString("base64"),
    p_last_four: nationalId.slice(-4),
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, lastFour: nationalId.slice(-4), status: "pending" });
}
