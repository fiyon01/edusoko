"use client";
import { useEffect, useState } from "react";
import { Bell, Check, LoaderCircle, Mail, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Preferences={in_app_enabled:boolean;email_enabled:boolean;email_messages:boolean;email_giveaways:boolean;email_listing_updates:boolean};
const defaults:Preferences={in_app_enabled:true,email_enabled:true,email_messages:true,email_giveaways:true,email_listing_updates:false};
export default function NotificationPreferences({userId}:{userId:string}){
 const [value,setValue]=useState(defaults),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(false);
 useEffect(()=>{let active=true;const supabase=createClient();if(!supabase){setLoading(false);setError("Account services are unavailable.");return;}void supabase.from("notification_preferences").select("in_app_enabled,email_enabled,email_messages,email_giveaways,email_listing_updates").eq("user_id",userId).maybeSingle().then(({data,error})=>{if(!active)return;if(error)setError("Could not load your preferences.");else if(data)setValue({...defaults,...data});setLoading(false);});return()=>{active=false;};},[userId]);
 function change(key:keyof Preferences,checked:boolean){setValue(current=>({...current,[key]:checked}));setSaved(false);}
 async function save(){const supabase=createClient();if(!supabase)return;setSaving(true);setError("");setSaved(false);const {error}=await supabase.from("notification_preferences").upsert({user_id:userId,...value,updated_at:new Date().toISOString()});setSaving(false);if(error)setError(error.message||"Could not save preferences.");else setSaved(true);}
 return <div className="notification-settings">
  {loading?<div className="notification-settings-loading"><LoaderCircle size={18}/> Loading your preferences…</div>:<>
   <section><div className="notification-setting-heading"><span><Bell size={18}/></span><div><b>In-app notifications</b><small>Updates in your EduSoko notification centre.</small></div></div><label className="notification-toggle"><span><b>Show in-app notifications</b><small>Messages, giveaway requests and important account activity.</small></span><input type="checkbox" checked={value.in_app_enabled} onChange={e=>change("in_app_enabled",e.target.checked)}/></label></section>
   <section><div className="notification-setting-heading"><span><Mail size={18}/></span><div><b>Email notifications</b><small>Choose which updates you would like to receive by email.</small></div></div>
    <label className="notification-toggle"><span><b>Email updates</b><small>Master switch for optional email notifications.</small></span><input type="checkbox" checked={value.email_enabled} onChange={e=>change("email_enabled",e.target.checked)}/></label>
    <label className="notification-toggle nested"><span><b>Messages and enquiries</b><small>When someone contacts you about an item.</small></span><input type="checkbox" checked={value.email_messages} disabled={!value.email_enabled} onChange={e=>change("email_messages",e.target.checked)}/></label>
    <label className="notification-toggle nested"><span><b>Giveaway activity</b><small>Requests, recipient selection and handover updates.</small></span><input type="checkbox" checked={value.email_giveaways} disabled={!value.email_enabled} onChange={e=>change("email_giveaways",e.target.checked)}/></label>
    <label className="notification-toggle nested"><span><b>Listing updates</b><small>Moderation and important listing status changes.</small></span><input type="checkbox" checked={value.email_listing_updates} disabled={!value.email_enabled} onChange={e=>change("email_listing_updates",e.target.checked)}/></label>
    <p className="notification-settings-note">Your email choices are saved now. Automated email delivery requires an email provider and background delivery job, which are not connected yet.</p>
   </section>
   <section><div className="notification-setting-heading"><span><Smartphone size={18}/></span><div><b>Push notifications</b><small>Browser and installed-app alerts.</small></div></div><p className="notification-settings-note">Push delivery will be added with the PWA notification permission and device subscription flow. It is not enabled yet.</p></section>
   {error&&<p className="notification-error" role="alert">{error}</p>}{saved&&<p className="notification-saved" role="status"><Check size={15}/> Preferences saved.</p>}
   <button type="button" className="seller-dashboard-primary notification-save" onClick={()=>void save()} disabled={saving}>{saving?<LoaderCircle size={16}/>:<Check size={16}/>} Save preferences</button>
  </>}
 </div>;
}
