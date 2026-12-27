"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function GiveawayRequestActions({requestId,status,role="giver",giverConfirmedAt,recipientConfirmedAt}:{requestId:string;status:string;role?:"giver"|"recipient";giverConfirmedAt?:string|null;recipientConfirmedAt?:string|null}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const router=useRouter();
 const alreadyConfirmed=role==="giver"?Boolean(giverConfirmedAt):Boolean(recipientConfirmedAt);
 async function run(action:"select"|"decline"|"confirm"|"cancel"|"release"){
  const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}
  setBusy(true);setError("");
  const result=action==="select"
   ?await supabase.rpc("select_giveaway_recipient",{p_request_id:requestId})
   :action==="decline"
    ?await supabase.rpc("decline_giveaway_request",{p_request_id:requestId})
    :action==="cancel"
     ?await supabase.from("giveaway_requests").update({status:"cancelled"}).eq("id",requestId).eq("status","pending")
     :action==="release"
      ?await supabase.rpc("cancel_selected_giveaway_request",{p_request_id:requestId})
      :await supabase.rpc("confirm_giveaway_handover",{p_request_id:requestId});
  setBusy(false);
  if(result.error){setError(result.error.message||"We couldn't update this request.");return;}
  router.refresh();
 }
 return <div className="giveaway-request-actions">
  {role==="recipient"&&status==="pending"&&<button type="button" className="is-secondary" onClick={()=>void run("cancel")} disabled={busy}>{busy?<LoaderCircle size={14}/>:<X size={14}/>} Withdraw request</button>}
  {role==="giver"&&status==="pending"&&<><button type="button" onClick={()=>void run("select")} disabled={busy}>{busy?<LoaderCircle size={14}/>:<Check size={14}/>} Select recipient</button><button type="button" className="is-secondary" onClick={()=>void run("decline")} disabled={busy}><X size={14}/> Decline</button></>}
  {status==="selected"&&<>{alreadyConfirmed?<small className="giveaway-confirmation-status">You confirmed the handover. Waiting for the other person.</small>:<button type="button" onClick={()=>void run("confirm")} disabled={busy}>{busy?<LoaderCircle size={14}/>:<Check size={14}/>} Confirm handover</button>}<button type="button" className="is-secondary" onClick={()=>void run("release")} disabled={busy}><X size={14}/> Release reservation</button></>}
  {error&&<small role="alert">{error}</small>}
 </div>;
}
