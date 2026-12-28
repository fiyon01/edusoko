"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis, LoaderCircle, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ConversationInboxActions({conversationId}:{conversationId?:string}){
 const router=useRouter();
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 async function remove(){
  const all=!conversationId;
  const ok=window.confirm(all
   ?"Hide every conversation from your inbox? Other participants keep their copies. A new message can make a hidden conversation reappear."
   :"Hide this conversation from your inbox? The other participant keeps their copy.");
  if(!ok){setOpen(false);return;}
  const supabase=createClient();
  if(!supabase)return;
  setBusy(true);
  const {error}=await supabase.rpc(all?"hide_all_conversations":"hide_conversation",all?{}:{p_conversation_id:conversationId});
  setBusy(false);
  setOpen(false);
  if(error){window.alert(error.message||"Could not update your inbox. Please try again.");return;}
  router.refresh();
 }
 return <div className={conversationId?"messages-row-menu":"messages-inbox-menu"}>
  <button type="button" className="messages-menu-trigger" onClick={()=>setOpen(value=>!value)} disabled={busy} aria-label="More conversation options" aria-haspopup="menu" aria-expanded={open}>
   {busy?<LoaderCircle size={19} className="auth-spinner"/>:<Ellipsis size={21}/>}
  </button>
  {open&&<div className="messages-menu-popover" role="menu">
   <button type="button" role="menuitem" onClick={()=>void remove()} disabled={busy}><Trash2 size={15}/>{conversationId?"Delete conversation":"Delete all conversations"}</button>
  </div>}
 </div>;
}
