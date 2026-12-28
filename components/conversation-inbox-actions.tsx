"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Ellipsis, LoaderCircle, ShieldCheck, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ConversationInboxActions({conversationId}:{conversationId?:string}){
 const router=useRouter();
 const [open,setOpen]=useState(false);
 const [confirmOpen,setConfirmOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const rootRef=useRef<HTMLDivElement>(null);
 const all=!conversationId;
 useEffect(()=>{if(!open)return;const close=(event:PointerEvent)=>{if(!rootRef.current?.contains(event.target as Node))setOpen(false);};const key=(event:KeyboardEvent)=>{if(event.key==="Escape"){setOpen(false);setConfirmOpen(false);}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);};},[open]);
 async function remove(){
  const supabase=createClient();if(!supabase)return;
  setBusy(true);
  const {error}=await supabase.rpc(all?"hide_all_conversations":"hide_conversation",all?{}:{p_conversation_id:conversationId});
  setBusy(false);
  if(error){window.dispatchEvent(new CustomEvent("edusoko:toast",{detail:{type:"error",message:error.message||"Could not update your inbox. Please try again."}}));return;}
  setConfirmOpen(false);setOpen(false);
  window.dispatchEvent(new CustomEvent("edusoko:toast",{detail:{type:"success",message:all?"Your inbox has been cleared.":"Conversation deleted from your inbox."}}));
  router.refresh();
 }
 return <div ref={rootRef} className={conversationId?"messages-row-menu":"messages-inbox-menu"}>
  <button type="button" className="messages-menu-trigger" onClick={()=>setOpen(value=>!value)} disabled={busy} aria-label="More conversation options" aria-haspopup="menu" aria-expanded={open}>
   {busy?<LoaderCircle size={19} className="auth-spinner"/>:<Ellipsis size={21}/>}
  </button>
  {open&&<div className="messages-menu-popover" role="menu">
   <button type="button" role="menuitem" onClick={()=>setConfirmOpen(true)} disabled={busy}><Trash2 size={15}/>{all?"Delete all conversations":"Delete conversation"}</button>
  </div>}
  {confirmOpen&&<div className="conversation-confirm-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setConfirmOpen(false);}}>
   <section className="conversation-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="conversation-confirm-title" aria-describedby="conversation-confirm-description">
    <button type="button" className="conversation-confirm-close" aria-label="Close confirmation" onClick={()=>setConfirmOpen(false)} disabled={busy}><X size={18}/></button>
    <div className="conversation-confirm-icon"><AlertTriangle size={23}/></div>
    <span className="conversation-confirm-eyebrow">INBOX MANAGEMENT</span>
    <h2 id="conversation-confirm-title">{all?"Clear your inbox?":"Delete this conversation?"}</h2>
    <p id="conversation-confirm-description">{all?"This will remove all conversations from your inbox. Other participants keep their copies, and a new message can make a conversation appear again.":"This conversation will disappear from your inbox. The other participant keeps their copy, and a new message can make it appear again."}</p>
    <div className="conversation-confirm-note"><ShieldCheck size={16}/><span>Your messages are not erased for the other participant.</span></div>
    <div className="conversation-confirm-actions">
     <button type="button" className="conversation-confirm-cancel" onClick={()=>setConfirmOpen(false)} disabled={busy}>Keep {all?"conversations":"conversation"}</button>
     <button type="button" className="conversation-confirm-delete" onClick={()=>void remove()} disabled={busy}>{busy?<LoaderCircle size={16} className="auth-spinner"/>:<Trash2 size={16}/>} {all?"Clear inbox":"Delete conversation"}</button>
    </div>
   </section>
  </div>}
 </div>;
}
