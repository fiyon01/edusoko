"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Gift, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function GiveawayRequestForm({listingId,userId,isOwner,emailConfirmed}:{listingId:string;userId:string|null;isOwner:boolean;emailConfirmed:boolean}){
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState("");
 if(isOwner)return <p className="giveaway-owner-note">This is your giveaway. Review incoming requests in your <Link href="/sell/giveaways">giveaway workspace</Link>.</p>;
 if(!userId)return <div className="giveaway-claim-box"><p>Sign in with a confirmed email address to request this free item.</p><Link href={`/login?next=/listings/${listingId}`} className="seller-dashboard-primary">Sign in to request</Link></div>;
 if(!emailConfirmed)return <div className="giveaway-claim-box"><p>Confirm your email address before requesting a giveaway. Once confirmed, refresh this page to continue.</p></div>;
 async function submit(){
  const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}
  setBusy(true);setError("");
  const {error:insertError}=await supabase.from("giveaway_requests").insert({listing_id:listingId,requester_id:userId,message:message.trim()});
  setBusy(false);
  if(insertError){setError(insertError.code==="23505"?"You have already requested this giveaway.":insertError.message||"We couldn't send your request.");return;}
  setSent(true);
 }
 if(sent)return <div className="giveaway-request-success"><CheckCircle2 size={19}/><div><b>Request sent</b><small>The giver will review your request. You’ll receive an update here when they make a decision.</small></div></div>;
 return <div className="giveaway-claim-box"><div className="giveaway-claim-heading"><Gift size={18}/><b>Request this giveaway</b></div><p>Tell the giver a little about why you would like this item. Your request does not guarantee selection.</p><label>Message to the giver <span>Optional</span><textarea value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} rows={3} placeholder="e.g. This book would help my Form 2 revision."/></label>{error&&<small className="giveaway-claim-error" role="alert">{error}</small>}<button type="button" onClick={()=>void submit()} disabled={busy}>{busy?<LoaderCircle size={16}/>:<Gift size={16}/>} Send request</button></div>;
}
