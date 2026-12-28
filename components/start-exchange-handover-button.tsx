"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {ArrowRight,LoaderCircle,RefreshCw} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
export default function StartExchangeHandoverButton({conversationId,handoverId}:{conversationId:string;handoverId:string|null}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function start(){const supabase=createClient();if(!supabase){setError("Account services are unavailable.");return;}setBusy(true);setError("");const {data,error:rpcError}=await supabase.rpc("start_exchange_handover",{p_conversation_id:conversationId});setBusy(false);if(rpcError){setError(rpcError.message);return;}router.push("/account/exchanges/"+data);router.refresh();}
 return <div><button type="button" className="sale-action-primary" disabled={busy||Boolean(handoverId)} onClick={()=>void start()}>{busy?<LoaderCircle size={16}/>:<RefreshCw size={16}/>} Start exchange handover <ArrowRight size={15}/></button>{error&&<small role="alert">{error}</small>}</div>;
}
