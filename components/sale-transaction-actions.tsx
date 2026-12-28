"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, CheckCircle2, Clock3, LoaderCircle, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Transaction={id:string;buyer_id:string;seller_id:string;amount_kes:number;dispute_reason:string|null;dispute_details:string;status:string;payment_status:string;handover_status:string;buyer_payment_reported_at:string|null;seller_payment_confirmed_at:string|null;buyer_handover_confirmed_at:string|null;seller_handover_confirmed_at:string|null;created_at:string};
export default function SaleTransactionActions({transaction,userId}:{transaction:Transaction;userId:string}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[issueOpen,setIssueOpen]=useState(false),[reason,setReason]=useState("payment_not_received"),[details,setDetails]=useState("");
 const isBuyer=transaction.buyer_id===userId;
 async function run(fn:string,args:Record<string,unknown>={}){
  const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}
  setBusy(true);setError("");
  const {error:rpcError}=await supabase.rpc(fn,{p_transaction_id:transaction.id,...args});
  setBusy(false);if(rpcError){setError(rpcError.message||"We couldn't update this sale.");return;}
  setIssueOpen(false);setDetails("");setNotice(fn==="raise_sale_transaction_issue"?"Your issue has been submitted. This sale is paused while EduSoko reviews it. Both participants have been notified.":"Your update has been saved.");router.refresh();
 }
 const disputed=transaction.status==="disputed",completed=transaction.status==="completed",cancelled=transaction.status==="cancelled";
 const paymentDone=transaction.payment_status==="confirmed";
 const myHandover=isBuyer?transaction.buyer_handover_confirmed_at:transaction.seller_handover_confirmed_at;
 const otherHandover=isBuyer?transaction.seller_handover_confirmed_at:transaction.buyer_handover_confirmed_at;
 return <section className="sale-transaction-actions">{notice&&<p className="sale-transaction-success" role="status"><CheckCircle2 size={16}/>{notice}</p>}
  <div className="sale-transaction-progress">
   <div className={transaction.payment_status==="confirmed"?"is-done":transaction.payment_status==="buyer_reported"?"is-current":""}><span>{transaction.payment_status==="confirmed"?<Check size={14}/>:<span>1</span>}</span><div><b>Payment</b><small>{transaction.payment_status==="confirmed"?"Seller confirmed the money arrived":transaction.payment_status==="buyer_reported"?"Waiting for seller to check":"Waiting for buyer to send payment"}</small></div></div>
   <div className={transaction.handover_status==="completed"?"is-done":paymentDone?"is-current":""}><span>{transaction.handover_status==="completed"?<Check size={14}/>:<span>2</span>}</span><div><b>Handover</b><small>{transaction.handover_status==="completed"?"Both people confirmed":paymentDone?"Confirm after receiving the item":"Available after payment is confirmed"}</small></div></div>
  </div>
  {completed?<div className="sale-transaction-success"><CheckCircle2 size={18}/><div><b>Sale completed</b><span>Payment and physical handover have both been confirmed.</span></div></div>:cancelled?<div className="sale-transaction-muted">This sale arrangement was cancelled before payment was reported.</div>:disputed?<div className="sale-transaction-disputed"><ShieldAlert size={18}/><div><b>Sale paused for review</b><span>{transaction.dispute_reason?.replaceAll("_"," ")||"A concern was raised"}. Neither participant can complete further steps until support reviews it.</span><p>{transaction.dispute_details}</p></div></div>:<>
   {transaction.payment_status==="awaiting_buyer"&&isBuyer&&<button type="button" disabled={busy} onClick={()=>void run("report_sale_payment_sent")} className="sale-action-primary">{busy?<LoaderCircle size={16}/>:<Check size={16}/>} I have sent the money</button>}
   {transaction.payment_status==="buyer_reported"&&!isBuyer&&<div className="sale-payment-alert"><AlertCircle size={17}/><div><b>Buyer says they sent the money</b><span>Check your M-Pesa or bank account. Only confirm after the money appears in your account.</span><button type="button" disabled={busy} onClick={()=>void run("confirm_sale_payment_received")} className="sale-action-primary">{busy?<LoaderCircle size={16}/>:<Check size={16}/>} Confirm money has arrived</button></div></div>}
   {transaction.payment_status==="buyer_reported"&&isBuyer&&<p className="sale-waiting-note"><Clock3 size={15}/> Waiting for the seller to independently confirm receipt.</p>}
   {paymentDone&&<div className="sale-handover-confirmations"><div><span>{transaction.buyer_handover_confirmed_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}</span><div><b>Buyer</b><small>{transaction.buyer_handover_confirmed_at?"Confirmed handover":"Awaiting confirmation"}</small></div></div><div><span>{transaction.seller_handover_confirmed_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}</span><div><b>Seller</b><small>{transaction.seller_handover_confirmed_at?"Confirmed handover":"Awaiting confirmation"}</small></div></div></div>}
   {paymentDone&&!myHandover&&<button type="button" disabled={busy} onClick={()=>void run("confirm_sale_handover")} className="sale-action-primary">{busy?<LoaderCircle size={16}/>:<Check size={16}/>} {isBuyer ? "Confirm I received the item" : "Confirm I handed over the item"}</button>}
   {paymentDone&&myHandover&&!otherHandover&&<p className="sale-waiting-note"><Clock3 size={15}/> Your confirmation is saved. Waiting for the other person to confirm.</p>}
   {transaction.status==="awaiting_payment"&&transaction.payment_status==="awaiting_buyer"&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Cancel this sale arrangement? The listing will become available again."))void run("cancel_sale_transaction");}} className="sale-action-secondary">Cancel arrangement</button>}
   <div className="sale-issue-explainer"><b>Need help with this sale?</b><span>Submit an issue to pause confirmations. The other person is notified and EduSoko support receives a review case.</span></div><button type="button" className="sale-report-issue-link" onClick={()=>setIssueOpen(v=>!v)} disabled={busy}>Something is wrong? Raise an issue</button>
   {issueOpen&&<div className="sale-issue-form"><label>What happened?<select value={reason} onChange={e=>setReason(e.target.value)}><option value="payment_not_received">Payment not received / payment disagreement</option><option value="item_not_received">Item was not handed over</option><option value="item_different">Item differs from what was agreed</option><option value="other">Another problem</option></select></label><label>Details <textarea rows={3} maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Describe what happened. Do not include PINs, passwords or full payment credentials."/></label><small>Submitting creates a private support case, pauses this sale and notifies the other participant. EduSoko may contact both sides for clarification.</small><button type="button" disabled={busy||details.trim().length<10} onClick={()=>void run("raise_sale_transaction_issue",{p_reason:reason,p_details:details.trim()})}>{busy?<LoaderCircle size={15}/>:<ShieldAlert size={15}/>} Pause this sale and submit issue</button></div>}
  </>}
  {error&&<p className="sale-transaction-error" role="alert">{error}</p>}
  <p className="sale-transaction-disclaimer">The item price is paid directly between buyer and seller. EduSoko does not hold this money. Sellers: check your account before confirming payment or handing over the item.</p>
 </section>;
}
