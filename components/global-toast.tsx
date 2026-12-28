"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, X, AlertCircle } from "lucide-react";
type Toast={type:"success"|"error";message:string};
export default function GlobalToast(){
 const [toast,setToast]=useState<Toast|null>(null);const pathname=usePathname();const router=useRouter();
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);const code=params.get("toast");
  if(code){const message=code==="welcome-back"?"Welcome back. You’re signed in.":code==="account-created"?"Your EduSoko account is ready. Welcome aboard.":"";if(message)setToast({type:"success",message});params.delete("toast");const query=params.toString();window.history.replaceState(null,"",pathname+(query?"?"+query:"")+window.location.hash);}
 },[pathname]);
 useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent<Toast>).detail;if(detail?.message)setToast(detail);};window.addEventListener("edusoko:toast",handler);return()=>window.removeEventListener("edusoko:toast",handler);},[]);
 useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(null),4200);return()=>window.clearTimeout(timer);},[toast]);
 if(!toast)return null;
 return <div className={"edusoko-global-toast "+(toast.type==="error"?"is-error":"is-success")} role={toast.type==="error"?"alert":"status"} aria-live={toast.type==="error"?"assertive":"polite"}>
  {toast.type==="error"?<AlertCircle size={19}/>:<CheckCircle2 size={19}/>}<span>{toast.message}</span><button type="button" onClick={()=>setToast(null)} aria-label="Dismiss notification"><X size={16}/></button>
 </div>;
}
