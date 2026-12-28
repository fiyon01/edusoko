"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function StartConversationButton({listingId,signedIn,emailConfirmed,disabled=false}:{listingId:string;signedIn:boolean;emailConfirmed:boolean;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const router=useRouter();
 if(!signedIn)return <Link href={"/login?next=/listings/"+listingId} className="message-start-button"><MessageCircle size={17}/> Sign in to message seller</Link>;
 async function start(){const supabase=createClient();if(!supabase){setError("Messaging is unavailable right now.");return;}setBusy(true);setError("");const {data,error:rpcError}=await supabase.rpc("start_listing_conversation",{p_listing_id:listingId});setBusy(false);if(rpcError){setError(rpcError.message||"Could not open this conversation.");return;}router.push("/account/messages/"+data);}
 return <div className="message-start-wrap"><button type="button" className="message-start-button" onClick={()=>void start()} disabled={busy||disabled||!emailConfirmed}>{busy?<LoaderCircle size={17}/>:<MessageCircle size={17}/>} Message seller</button>{!emailConfirmed&&<small>Confirm your email address before contacting sellers.</small>}{error&&<small role="alert">{error}</small>}</div>;
}