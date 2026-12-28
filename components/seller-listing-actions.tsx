"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pause, Play, Trash2, Pencil, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function SellerListingActions({id,status,listingType,detail=false}:{id:string;status:string;listingType:string;detail?:boolean}){
 const router=useRouter();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function change(next:string){
  setError("");const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}
  if(next==="removed"&&!window.confirm("Remove this product from the marketplace? It will no longer appear to buyers."))return;
  setBusy(true);const {error:result}=await supabase.from("listings").update({status:next}).eq("id",id);setBusy(false);
  if(result){setError(result.message||"We couldn't update this listing.");return;}
  router.refresh();
 }
 if(!["active","reserved","unavailable"].includes(status))return detail?<Link href="/sell/listings" className="seller-detail-back-products"><ArrowLeft size={15}/> Back to my products</Link>:null;
 return <div className={detail?"seller-listing-manage seller-detail-actions":"seller-listing-manage"}>
  {error&&<small role="alert">{error}</small>}
  {detail&&<Link href={`/sell/listings/${id}/edit`}><Pencil size={13}/> Edit product</Link>}
  {status==="active"&&<button type="button" onClick={()=>change("unavailable")} disabled={busy}>{busy?<LoaderCircle size={13}/>:<Pause size={13}/>} Pause listing</button>}
  {status==="reserved"&&listingType==="giveaway"&&<Link href="/sell/giveaways">Manage handover</Link>}
  {status==="reserved"&&listingType==="sale"&&<><Link href="/account/messages">Open buyer conversation</Link><button type="button" onClick={()=>change("active")} disabled={busy}><Play size={13}/> Reopen</button></>}
  {status==="reserved"&&listingType==="exchange"&&<Link href="/account/messages">Open exchange conversation</Link>}
  {status==="unavailable"&&<button type="button" onClick={()=>change("active")} disabled={busy}><Play size={13}/> Reactivate</button>}
  {(status==="active"||status==="unavailable")&&<button type="button" className="seller-listing-remove" onClick={()=>change("removed")} disabled={busy}>{busy?<LoaderCircle size={13}/>:<Trash2 size={13}/>} Remove listing</button>}
  {detail&&<Link href="/sell/listings" className="seller-detail-back-products"><ArrowLeft size={15}/> Back to my products</Link>}
 </div>;
}
