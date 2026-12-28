"use client";
import {useEffect} from "react";
import {createClient} from "@/lib/supabase/client";
export default function PresenceHeartbeat({userId}:{userId:string}){
 useEffect(()=>{const supabase=createClient();if(!supabase)return;let alive=true;
  const touch=()=>{if(alive)void supabase.rpc("touch_user_presence");};
  touch();const timer=window.setInterval(touch,45000);
  const onVisible=()=>{if(document.visibilityState==="visible")touch();};
  document.addEventListener("visibilitychange",onVisible);
  return()=>{alive=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisible);};
 },[userId]);
 return null;
}