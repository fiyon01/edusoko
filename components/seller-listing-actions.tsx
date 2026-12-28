"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, Pause, Play } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function SellerListingActions({id,status,listingType}:{id:string;status:string;listingType:string}){
 const router=useRouter();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function change(next:string){setError("");const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}setBusy(true);const {error:result}=await supabase.from("listings").update({status:next}).eq("id",id);setBusy(false);if(result){setError(result.message||"We couldn't update this listing.");return;}router.refresh();}
 if(!["active","reserved","unavailable"].includes(status))return null;
 return <div className="seller-listing-manage">{error&&<small role="alert">{error}</small>}
  {status==="active"&&<><button type="button" onClick={()=>change("unavailable")} disabled={busy}>{busy?<LoaderCircle size={13}/>:<Pause size={13}/>} Pause</button>{listingType==="exchange"&&<button type="button" onClick={()=>change("sold")} disabled={busy}><Check size={13}/> Mark exchanged</button>}</>}
  {status==="reserved"&&listingType==="giveaway"&&<Link href="/sell/giveaways">Manage handover</Link>}
  {status==="reserved"&&listingType==="sale"&&<><Link href="/account/messages">Open buyer conversation</Link><button type="button" onClick={()=>change("active")} disabled={busy}><Play size={13}/> Reopen</button></>}{status==="reserved"&&listingType==="exchange"&&<><button type="button" onClick={()=>change("active")} disabled={busy}><Play size={13}/> Reopen</button><button type="button" onClick={()=>change("sold")} disabled={busy}><Check size={13}/> Mark exchanged</button></>}
  {status==="unavailable"&&<button type="button" onClick={()=>change("active")} disabled={busy}><Play size={13}/> Reactivate</button>}
 </div>;
}
