"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notice = {id:string;type:string;title:string;body:string;href:string;read_at:string|null;created_at:string};
export default function NotificationCenter({userId}:{userId:string}) {
  const [items,setItems]=useState<Notice[]>([]);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const router=useRouter();
  useEffect(()=>{
    const supabase=createClient();
    if(!supabase){setLoading(false);setError("Notifications are unavailable.");return;}
    let alive=true;
    const load=async()=>{
      const {data,error:queryError}=await supabase.from("notifications").select("id,type,title,body,href,read_at,created_at").order("created_at",{ascending:false}).limit(30);
      if(!alive)return;
      if(queryError)setError("Could not load notifications.");
      else setItems((data||[]) as Notice[]);
      setLoading(false);
    };
    void load();
    const channel=supabase.channel("user-notifications-"+userId)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+userId},payload=>{
        const next=payload.new as Notice;
        setItems(current=>[next,...current.filter(item=>item.id!==next.id)].slice(0,30));
      })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"notifications",filter:"user_id=eq."+userId},payload=>{
        const next=payload.new as Notice;
        setItems(current=>current.map(item=>item.id===next.id?next:item));
      }).subscribe();
    return ()=>{alive=false;void supabase.removeChannel(channel);};
  },[userId]);
  const unread=items.filter(item=>!item.read_at).length;
  async function openNotice(item:Notice){
    const supabase=createClient();
    if(!supabase)return;
    if(!item.read_at){
      const {error:writeError}=await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("id",item.id);
      if(writeError){setError("Could not update this notification.");return;}
      setItems(current=>current.map(n=>n.id===item.id?{...n,read_at:new Date().toISOString()}:n));
    }
    setOpen(false);router.push(item.href);
  }
  async function markAllRead(){
    const supabase=createClient();if(!supabase)return;
    const {error:writeError}=await supabase.from("notifications").update({read_at:new Date().toISOString()}).is("read_at",null);
    if(writeError){setError("Could not mark notifications as read.");return;}
    setItems(current=>current.map(n=>({...n,read_at:n.read_at||new Date().toISOString()})));
  }
  return <div className="notification-center">
    <button type="button" className="notification-bell" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <Bell size={19}/>{unread>0&&<span className="notification-count">{unread>99?"99+":unread}</span>}
    </button>
    {open&&<><button className="notification-dismiss-layer" aria-label="Close notifications" onClick={()=>setOpen(false)}/><section className="notification-popover" aria-label="Notifications">
      <header><div><b>Notifications</b><small>{unread?unread+" unread":"You’re all caught up"}</small></div>{unread>0&&<button type="button" onClick={markAllRead}><CheckCheck size={14}/> Mark all read</button>}</header>
      {loading?<div className="notification-empty"><LoaderCircle size={18}/> Loading notifications…</div>:error?<p className="notification-error" role="alert">{error}</p>:items.length===0?<div className="notification-empty"><Bell size={22}/><b>No notifications yet</b><span>Updates about your listings and activity will appear here.</span></div>:<div className="notification-list">{items.map(item=><button type="button" key={item.id} className={`notification-item ${item.read_at?"is-read":"is-unread"}`} onClick={()=>void openNotice(item)}><span className="notification-unread-dot"/><span><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></span></button>)}</div>}
      <footer><button type="button" onClick={()=>{setOpen(false);router.push("/account/notifications");}}>Notification settings <span>→</span></button></footer>
    </section></>}
  </div>;
}
