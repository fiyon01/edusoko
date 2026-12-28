"use client";
import {useEffect} from "react";
import {createClient} from "@/lib/supabase/client";
export default function PresenceHeartbeat({userId}:{userId:string}){
 useEffect(()=>{const supabase=createClient();if(!supabase)return;let alive=true;
  const touch=()=>{if(alive)void supabase.rpc("touch_user_presence");};
  const channel=supabase.channel("edusoko-online",{config:{presence:{key:userId}}}).subscribe(async status=>{if(status==="SUBSCRIBED")await channel.track({user_id:userId,online_at:new Date().toISOString()});});
  touch();const timer=window.setInterval(touch,45000);
  const onVisible=()=>{if(document.visibilityState==="visible")touch();};
  document.addEventListener("visibilitychange",onVisible);
  return()=>{alive=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisible);void supabase.removeChannel(channel);};
 },[userId]);
 return null;
}