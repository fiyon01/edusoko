"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function StartConversationButton({listingId,disabled=false}:{listingId:string;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const router=useRouter();
 async function start(){const supabase=createClient();if(!supabase){setError("Messaging is unavailable right now.");return;}setBusy(true);setError("");const {data,error:rpcError}=await supabase.rpc("start_listing_conversation",{p_listing_id:listingId});setBusy(false);if(rpcError){setError(rpcError.message||"Could not open this conversation.");return;}router.push("/account/messages/"+data);}
 return <div className="message-start-wrap"><button type="button" className="message-start-button" onClick={()=>void start()} disabled={busy||disabled}>{busy?<LoaderCircle size={17}/>:<MessageCircle size={17}/>} Message seller</button>{error&&<small role="alert">{error}</small>}</div>;
}