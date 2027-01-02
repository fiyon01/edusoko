"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SaveListingButton({ listingId, compact = false }: { listingId: string; compact?: boolean }) {
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() {
      const supabase = createClient();
      if (!supabase) { if (alive) setReady(true); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      setSignedIn(Boolean(user));
      if (user) {
        const { data } = await supabase.from("saved_listings").select("listing_id").eq("user_id", user.id).eq("listing_id", listingId).maybeSingle();
        if (alive) setSaved(Boolean(data));
      }
      if (alive) setReady(true);
    }
    void load();
    return () => { alive = false; };
  }, [listingId]);
  async function toggle() {
    if (!signedIn) return;
    if (busy) return;
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true); setError("");
    const next = !saved;
    setSaved(next);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setSaved(false); setSignedIn(false); return; }
      const result = next
        ? await supabase.from("saved_listings").insert({ user_id: user.id, listing_id: listingId })
        : await supabase.from("saved_listings").delete().eq("user_id", user.id).eq("listing_id", listingId);
      if (result.error) { setSaved(!next); setError("Could not update your saved items. Please try again."); }\n      else if (next) { void supabase.rpc("record_listing_interaction", { p_listing_id: listingId, p_event_type: "save" }); }
    } catch {
      setSaved(!next); setError("Could not update your saved items. Please try again.");
    } finally { setBusy(false); }
  }
  if (!ready) return <button type="button" className={"save-listing-button"+(compact?" is-compact":"")} disabled aria-label="Loading saved status"><LoaderCircle size={17}/></button>;
  if (!signedIn) return <Link href={"/login?next="+encodeURIComponent("/listings/"+listingId)} className={"save-listing-button"+(compact?" is-compact":"")} aria-label="Sign in to save this item" title="Sign in to save"><Bookmark size={17}/>{!compact&&<span>Save item</span>}</Link>;
  return <div className="save-listing-wrap">
    <button type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={saved} aria-label={saved?"Remove from saved items":"Save item"} title={saved?"Saved":"Save item"} className={"save-listing-button"+(saved?" is-saved":"")+(compact?" is-compact":"")}>
      {busy?<LoaderCircle size={17} className="animate-spin"/>:<Bookmark size={17} fill={saved?"currentColor":"none"}/>}
      {!compact&&<span>{saved?"Saved":"Save item"}</span>}
    </button>
    {error&&<small role="alert">{error}</small>}
  </div>;
}
