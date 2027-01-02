"use client";
import {useEffect} from "react";
import {createClient} from "@/lib/supabase/client";
export default function MarketplaceSearchTermTracker({term}:{term:string}){
 useEffect(()=>{const clean=term.trim().slice(0,80);if(clean.length<2)return;const db=createClient();if(db)void db.rpc("record_marketplace_search",{p_term:clean});},[term]);
 return null;
}