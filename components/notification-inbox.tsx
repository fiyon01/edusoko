"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ChevronRight, Inbox, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notice = { id:string; type:string; title:string; body:string; href:string; read_at:string|null; created_at:string };

export default function NotificationInbox({initialItems}:{initialItems:Notice[]}) {
  const [items,setItems]=useState(initialItems);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const unread=useMemo(()=>items.filter(item=>!item.read_at).length,[items]);

  async function markAllRead() {
    if (!unread || busy) return;
    const supabase=createClient();
    if (!supabase) return;
    setBusy(true);setError("");
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setBusy(false);setError("Please sign in again.");return;}
    const now=new Date().toISOString();
    const {error:writeError}=await supabase.from("notifications").update({read_at:now}).eq("user_id",user.id).is("read_at",null);
    setBusy(false);
    if(writeError){setError("We couldn’t update your notifications. Please try again.");return;}
    setItems(current=>current.map(item=>({...item,read_at:item.read_at||now})));
  }

  async function markOneRead(item:Notice) {
    if(item.read_at)return;
    const supabase=createClient();
    if(!supabase)return;
    const now=new Date().toISOString();
    const {error:writeError}=await supabase.from("notifications").update({read_at:now}).eq("id",item.id);
    if(writeError){setError("We couldn’t mark this notification as read.");return;}
    setItems(current=>current.map(entry=>entry.id===item.id?{...entry,read_at:now}:entry));
  }

  if(!items.length) return <section className="seller-dashboard-card notification-inbox-empty"><span><Inbox size={25}/></span><h2>You’re all caught up</h2><p>When a seller replies, a giveaway request changes or something needs your attention, you’ll see it here.</p><Link href="/search" className="seller-dashboard-primary">Explore school items <ChevronRight size={15}/></Link></section>;

  return <section className="seller-dashboard-card notification-inbox-card">
    <div className="notification-inbox-toolbar"><span>{items.length} recent updates</span><button type="button" onClick={()=>void markAllRead()} disabled={!unread||busy}>{busy?<LoaderCircle size={15}/>:<CheckCheck size={15}/>} Mark all as read</button></div>
    {error&&<p className="notification-error" role="alert">{error}</p>}
    <div className="notification-inbox-list">{items.map(item=><div key={item.id} className={item.read_at?"notification-inbox-item":"notification-inbox-item is-unread"}>
      <span className="notification-inbox-dot"/>
      <div className="notification-inbox-copy"><b>{item.title}</b><p>{item.body}</p><time>{new Date(item.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></div>
      <div className="notification-inbox-actions"><button type="button" onClick={()=>void markOneRead(item)} disabled={Boolean(item.read_at)}>{item.read_at?"Read":"Mark read"}</button><Link href={item.href||"/account"} aria-label={"Open "+item.title}><ChevronRight size={17}/></Link></div>
    </div>)}</div>
  </section>;
}
