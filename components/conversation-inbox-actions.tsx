"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ellipsis, LoaderCircle, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type StorageEntry={name:string;id:string|null};
async function removeConversationImages(supabase:NonNullable<ReturnType<typeof createClient>>,conversationId:string){
 const bucket=supabase.storage.from("conversation-images");
 const folders:StorageEntry[]=[];
 for(let offset=0;;offset+=100){
  const {data,error}=await bucket.list(conversationId,{limit:100,offset});
  if(error)throw new Error(error.message||"Could not list conversation images.");
  const page=(data||[]) as StorageEntry[];
  folders.push(...page.filter(item=>!item.id));
  if(page.length<100)break;
 }
 const paths:string[]=[];
 for(const folder of folders){
  for(let offset=0;;offset+=100){
   const {data,error}=await bucket.list(conversationId+"/"+folder.name,{limit:100,offset});
   if(error)throw new Error(error.message||"Could not list conversation images.");
   const page=(data||[]) as StorageEntry[];
   paths.push(...page.filter(item=>!!item.id).map(item=>conversationId+"/"+folder.name+"/"+item.name));
   if(page.length<100)break;
  }
 }
 for(let i=0;i<paths.length;i+=100){
  const {error}=await bucket.remove(paths.slice(i,i+100));
  if(error)throw new Error(error.message||"Could not remove conversation images.");
 }
}
\nexport default function ConversationInboxActions({conversationId}:{conversationId?:string}){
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
  try{
   let conversationIds:string[]=[];
   if(all){
    const {data,error}=await supabase.from("conversations").select("id");
    if(error)throw new Error(error.message||"Could not load your conversations.");
    conversationIds=(data||[]).map(row=>row.id);
   }else if(conversationId)conversationIds=[conversationId];
   for(const id of conversationIds)await removeConversationImages(supabase,id);
   const {error}=await supabase.rpc(all?"delete_all_conversations":"delete_conversation_permanently",all?{}:{p_conversation_id:conversationId});
   if(error)throw new Error(error.message||"Could not update your inbox. Please try again.");
  }catch(error){
   setBusy(false);
   window.dispatchEvent(new CustomEvent("edusoko:toast",{detail:{type:"error",message:error instanceof Error?error.message:"Could not update your inbox. Please try again."}}));
   return;
  }
  setBusy(false);
  setConfirmOpen(false);setOpen(false);
  window.dispatchEvent(new CustomEvent("edusoko:toast",{detail:{type:"success",message:all?"Your conversations have been permanently deleted.":"Conversation permanently deleted."}}));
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
    <h2 id="conversation-confirm-title">{all?"Permanently delete all conversations?":"Permanently delete this conversation?"}</h2>
    <p id="conversation-confirm-description">{all?"This permanently deletes all your conversations and their messages from EduSoko. This cannot be undone.":"This permanently deletes the conversation and its messages for both participants. This cannot be undone."}</p>
    
    <div className="conversation-confirm-actions">
     <button type="button" className="conversation-confirm-cancel" onClick={()=>setConfirmOpen(false)} disabled={busy}>Keep {all?"conversations":"conversation"}</button>
     <button type="button" className="conversation-confirm-delete" onClick={()=>void remove()} disabled={busy}>{busy?<LoaderCircle size={16} className="auth-spinner"/>:<Trash2 size={16}/>} {all?"Clear inbox":"Delete conversation"}</button>
    </div>
   </section>
  </div>}
 </div>;
}
