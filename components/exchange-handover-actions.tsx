"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {AlertCircle,Check,CheckCircle2,Clock3,LoaderCircle,ShieldAlert} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
type Handover={id:string;buyer_id:string;seller_id:string;status:string;buyer_confirmed_at:string|null;seller_confirmed_at:string|null;dispute_reason:string|null;dispute_details:string};
export default function ExchangeHandoverActions({handover,userId}:{handover:Handover;userId:string}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState(""),[issueOpen,setIssueOpen]=useState(false),[reason,setReason]=useState("item_not_received"),[details,setDetails]=useState("");
 const buyer=handover.buyer_id===userId, mine=buyer?handover.buyer_confirmed_at:handover.seller_confirmed_at, theirs=buyer?handover.seller_confirmed_at:handover.buyer_confirmed_at;
 async function run(fn:string,args:Record<string,unknown>={}){const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}setBusy(true);setError("");const {error:e}=await supabase.rpc(fn,{p_handover_id:handover.id,...args});setBusy(false);if(e){setError(e.message);return;}setIssueOpen(false);router.refresh();}
 return <div className="sale-transaction-actions">
  <div className="sale-handover-confirmations"><div><span>{handover.buyer_confirmed_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}</span><div><b>Exchange partner</b><small>{handover.buyer_confirmed_at?"Confirmed":"Awaiting confirmation"}</small></div></div><div><span>{handover.seller_confirmed_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}</span><div><b>Listing owner</b><small>{handover.seller_confirmed_at?"Confirmed":"Awaiting confirmation"}</small></div></div></div>
  {handover.status==="completed"?<div className="sale-transaction-success"><CheckCircle2 size={18}/><div><b>Exchange completed</b><span>Both members confirmed the physical handover.</span></div></div>:handover.status==="cancelled"?<div className="sale-transaction-muted">This exchange was cancelled before either party confirmed.</div>:handover.status==="disputed"?<div className="sale-transaction-disputed"><ShieldAlert size={18}/><div><b>Exchange paused for review</b><span>{handover.dispute_reason?.replaceAll("_"," ")}</span><p>{handover.dispute_details}</p></div></div>:<>
   {!mine&&<button type="button" className="sale-action-primary" disabled={busy} onClick={()=>void run("confirm_exchange_handover")}>{busy?<LoaderCircle size={16}/>:<Check size={16}/>} Confirm the exchange happened</button>}
   {mine&&!theirs&&<p className="sale-waiting-note"><Clock3 size={15}/> Your confirmation is recorded. Waiting for the other member.</p>}
   {!mine&&!theirs&&!handover.buyer_confirmed_at&&!handover.seller_confirmed_at&&<button type="button" className="sale-action-secondary" disabled={busy} onClick={()=>{if(window.confirm("Cancel this exchange arrangement and make the listing available again?"))void run("cancel_exchange_handover");}}>Cancel arrangement</button>}
   <button type="button" className="sale-report-issue-link" disabled={busy} onClick={()=>setIssueOpen(v=>!v)}>Something is wrong? Raise an issue</button>
   {issueOpen&&<div className="sale-issue-form"><label>What happened?<select value={reason} onChange={e=>setReason(e.target.value)}><option value="item_not_received">The items were not exchanged</option><option value="item_different">An item differs from what was agreed</option><option value="other">Another problem</option></select></label><label>Details<textarea rows={3} maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Explain what happened."/></label><button type="button" disabled={busy} onClick={()=>void run("raise_exchange_issue",{p_reason:reason,p_details:details.trim()})}>{busy?<LoaderCircle size={15}/>:<AlertCircle size={15}/>} Pause exchange and submit issue</button></div>}
  </>}
  {error&&<p className="sale-transaction-error" role="alert">{error}</p>}
  <p className="sale-transaction-disclaimer">Confirm only after you have physically exchanged the agreed items. Neither member can complete this alone.</p>
 </div>;
}
