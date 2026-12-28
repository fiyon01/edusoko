"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function StartConversationButton({ listingId, signedIn, emailConfirmed, disabled = false }: {
  listingId: string; signedIn: boolean; emailConfirmed: boolean; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  if (!signedIn) return <Link href={"/login?next=/listings/" + listingId} className="message-start-button"><MessageCircle size={17} /> Sign in to message seller</Link>;

  async function start() {
    if (busy || disabled || !emailConfirmed) return;
    const supabase = createClient();
    if (!supabase) { setError("Messaging is unavailable right now."); return; }

    setBusy(true);
    setError("");
    try {
      // Fast path: if this buyer already has a thread for this product,
      // return to it instead of creating a second entry point from another shelf.
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setError("Please sign in again to continue.");
        return;
      }
      const { data: existing, error: lookupError } = await supabase
        .from("conversations")
        .select("id")
        .eq("listing_id", listingId)
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!lookupError && existing?.id) {
        router.push("/account/messages/" + existing.id);
        return;
      }

      // The RPC remains authoritative: it serializes concurrent opens and
      // returns the existing buyer/listing conversation if one was created elsewhere.
      const { data: conversationId, error: rpcError } = await supabase.rpc("start_listing_conversation", { p_listing_id: listingId });
      if (rpcError || !conversationId) {
        setError(rpcError?.message || "Could not open this conversation. Please try again.");
        return;
      }
      router.push("/account/messages/" + conversationId);
    } catch {
      setError("Could not open this conversation. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="message-start-wrap">
      <button type="button" className="message-start-button" onClick={() => void start()} disabled={busy || disabled || !emailConfirmed}>
        {busy ? <LoaderCircle size={17} className="animate-spin" /> : <MessageCircle size={17} />}
        {busy ? "Opening conversation…" : "Message seller"}
      </button>
      {!emailConfirmed && <small>Confirm your email address before contacting sellers.</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
