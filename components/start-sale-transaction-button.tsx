"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, LoaderCircle, ReceiptText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function StartSaleTransactionButton({conversationId,transactionId}:{conversationId:string;transactionId:string|null}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 if(transactionId)return <Link className="conversation-sale-link" href={"/account/transactions/"+transactionId}><ReceiptText size={15}/> View sale handover <ArrowRight size={14}/></Link>;
 async function start(){const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}setBusy(true);setError("");const {data,error:rpcError}=await supabase.rpc("start_sale_transaction",{p_conversation_id:conversationId});setBusy(false);if(rpcError){setError(rpcError.message);return;}router.push("/account/transactions/"+data);}
 return <div className="conversation-sale-action"><button type="button" onClick={()=>void start()} disabled={busy}>{busy?<LoaderCircle size={15}/>:<ReceiptText size={15}/>} {busy?"Reserving item…":"Reserve for this buyer & start handover"}</button>{error&&<small role="alert">{error}</small>}</div>;
}
