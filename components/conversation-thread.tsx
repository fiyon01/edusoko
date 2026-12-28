"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, LoaderCircle, MessageCircle, Send, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Message={id:string;conversation_id:string;sender_id:string;client_message_id:string;body:string;created_at:string};
export default function ConversationThread({conversationId,userId,otherName,productTitle,productHref,initialMessages}:{conversationId:string;userId:string;otherName:string;productTitle:string;productHref:string;initialMessages:Message[]}){
 const [messages,setMessages]=useState(initialMessages),[body,setBody]=useState(""),[sending,setSending]=useState(false),[error,setError]=useState("");
 const endRef=useRef<HTMLDivElement>(null),retryId=useRef<string|null>(null),textareaRef=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{const supabase=createClient();if(!supabase)return;let alive=true;
  const load=async()=>{const {data}=await supabase.from("messages").select("id,conversation_id,sender_id,client_message_id,body,created_at").eq("conversation_id",conversationId).order("created_at",{ascending:false}).limit(200);if(alive&&data)setMessages(current=>{const merged=new Map<string,Message>();for(const message of [...(data as Message[]).reverse(),...current])merged.set(message.id,message);return [...merged.values()].sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime());});};
  void load();void supabase.rpc("mark_conversation_read",{p_conversation_id:conversationId});
  const channel=supabase.channel("conversation-"+conversationId)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"conversation_id=eq."+conversationId},payload=>{const next=payload.new as Message;setMessages(current=>current.some(m=>m.id===next.id)?current:[...current,next]);if(next.sender_id!==userId)void supabase.rpc("mark_conversation_read",{p_conversation_id:conversationId});})
   .subscribe();
  return()=>{alive=false;void supabase.removeChannel(channel);};
 },[conversationId,userId]);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth",block:"end"});},[messages.length]);
 async function send(event:FormEvent){event.preventDefault();const clean=body.trim();if(!clean||sending)return;const supabase=createClient();if(!supabase){setError("Messaging is unavailable.");return;}
  const clientId=retryId.current||crypto.randomUUID();retryId.current=clientId;setSending(true);setError("");
  const {data,error:sendError}=await supabase.rpc("send_conversation_message",{p_conversation_id:conversationId,p_body:clean,p_client_message_id:clientId});
  setSending(false);if(sendError){setError(sendError.message||"Message not sent. Check your connection and retry.");return;}
  retryId.current=null;setBody("");const {data:created}=await supabase.from("messages").select("id,conversation_id,sender_id,client_message_id,body,created_at").eq("id",data).maybeSingle();if(created)setMessages(current=>current.some(m=>m.id===created.id)?current:[...current,created as Message]);textareaRef.current?.focus();
 }
 return <section className="conversation-panel">
  <header className="conversation-header"><Link href="/account/messages" aria-label="Back to messages"><ArrowLeft size={19}/></Link><div className="conversation-avatar">{otherName.slice(0,1).toUpperCase()}</div><div className="conversation-person"><b>{otherName}</b><small><span/> EduSoko member</small></div><Link className="conversation-product-link" href={productHref}>View product</Link></header>
  <div className="conversation-product-context"><span>ABOUT THIS PRODUCT</span><b>{productTitle}</b><small><ShieldCheck size={13}/> Keep arrangements and personal details safe. Never share passwords or one-time codes.</small></div>
  <div className="conversation-messages" aria-live="polite">{messages.length===0?<div className="conversation-first-message"><span><MessageCircle size={22}/></span><b>Start the conversation</b><p>Ask about availability, condition, collection or delivery. Keep it friendly and specific.</p></div>:messages.map((message,index)=>{const mine=message.sender_id===userId;const previous=messages[index-1];const day=new Date(message.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"long",year:"numeric"});const prevDay=previous?new Date(previous.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"long",year:"numeric"}):"";return <div key={message.id}>{day!==prevDay&&<div className="conversation-day-divider"><span>{day}</span></div>}<article className={mine?"conversation-bubble is-mine":"conversation-bubble"}><p>{message.body}</p><time>{new Date(message.created_at).toLocaleTimeString("en-KE",{hour:"2-digit",minute:"2-digit"})}{mine&&<Check size={12}/>}</time></article></div>;})}<div ref={endRef}/></div>
  <form className="conversation-composer" onSubmit={send}><div className="conversation-compose-box"><textarea ref={textareaRef} value={body} onChange={e=>setBody(e.target.value)} placeholder="Write a message…" maxLength={2000} rows={1} aria-label="Write a message" onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();if(body.trim())void send(e as unknown as FormEvent);}}}/><button type="submit" disabled={!body.trim()||sending} aria-label="Send message">{sending?<LoaderCircle size={18}/>:<Send size={18}/>}</button></div>{error&&<small className="conversation-error" role="alert">{error}</small>}<div className="conversation-compose-hint"><span>Be respectful. Never send payment PINs or verification codes.</span><span>{body.length}/2000</span></div></form>
 </section>;
}