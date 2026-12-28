"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ConversationInboxActions({conversationId}:{conversationId?:string}){
 const router=useRouter();const [busy,setBusy]=useState(false);
 async function remove(){
  const all=!conversationId;
  const ok=window.confirm(all?"Hide all conversations from your inbox? The other participants will keep their copies. New messages can bring a conversation back.":"Hide this conversation from your inbox? The other participant will keep their copy.");
  if(!ok)return;
  const supabase=createClient();if(!supabase)return;
  setBusy(true);
  const {error}=await supabase.rpc(all?"hide_all_conversations":"hide_conversation",all?{}:{p_conversation_id:conversationId});
  setBusy(false);
  if(error){window.alert(error.message||"Could not update your inbox. Please try again.");return;}
  router.refresh();
 }
 return <button type="button" className={conversationId?"messages-delete-one":"messages-delete-all"} onClick={remove} disabled={busy} aria-label={conversationId?"Delete conversation from your inbox":"Delete all conversations from your inbox"} title={conversationId?"Delete conversation":"Delete all conversations"}>
  {busy?<LoaderCircle size={15} className="auth-spinner"/>:<Trash2 size={15}/>}
  {!conversationId&&<span>Delete all</span>}
 </button>;
}
