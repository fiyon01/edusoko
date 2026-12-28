"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
export default function ListingInteractionTracker({listingId}:{listingId:string}) {
 useEffect(()=>{
  const supabase=createClient();
  if(!supabase)return;
  void supabase.rpc("record_listing_interaction",{p_listing_id:listingId,p_event_type:"view"});
 },[listingId]);
 return null;
}
