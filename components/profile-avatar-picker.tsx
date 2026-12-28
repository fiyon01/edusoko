"use client";
import { useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, Upload, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const avatars = [
 {id:"atlas",label:"Atlas",src:"/avatars/atlas.svg"},
 {id:"amara",label:"Amara",src:"/avatars/amara.svg"},
 {id:"imani",label:"Imani",src:"/avatars/imani.svg"},
 {id:"leo",label:"Leo",src:"/avatars/leo.svg"},
 {id:"zuri",label:"Zuri",src:"/avatars/zuri.svg"},
 {id:"kai",label:"Kai",src:"/avatars/kai.svg"},
 {id:"nala",label:"Nala",src:"/avatars/nala.svg"},
 {id:"tayo",label:"Tayo",src:"/avatars/tayo.svg"}
];
export default function ProfileAvatarPicker({userId,initialAvatarUrl}:{userId:string;initialAvatarUrl:string|null}){
 const [selected,setSelected]=useState(initialAvatarUrl||"");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const fileRef=useRef<HTMLInputElement>(null);
 async function save(url:string){
  const supabase=createClient();if(!supabase){setMessage("Profile storage is not configured.");return;}
  setBusy(true);setMessage("");
  const {error}=await supabase.from("profiles").update({avatar_url:url}).eq("id",userId);
  if(error){setMessage(error.message);setBusy(false);return;}
  setSelected(url);setMessage("Profile picture updated.");setBusy(false);
 }
 async function upload(file?:File){
  if(!file)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setMessage("Choose a JPG, PNG or WebP image.");return;}
  if(file.size>3*1024*1024){setMessage("Choose an image smaller than 3 MB.");return;}
  const supabase=createClient();if(!supabase){setMessage("Profile storage is not configured.");return;}
  setBusy(true);setMessage("");
  const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
  const path=userId+"/"+Date.now()+"."+ext;
  const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,file,{upsert:false,contentType:file.type});
  if(uploadError){setMessage(uploadError.message);setBusy(false);return;}
  const {data}=supabase.storage.from("profile-avatars").getPublicUrl(path);
  await save(data.publicUrl);
 }
 return <section className="profile-avatar-picker">
  <div className="profile-avatar-current">{selected?<img src={selected} alt="Current profile picture"/>:<UserRound size={30}/>}</div>
  <div className="profile-avatar-intro"><b>Your profile picture</b><p>Choose an EduSoko character or upload a clear photo. This appears beside your name in conversations.</p><button type="button" onClick={()=>fileRef.current?.click()} disabled={busy}><Upload size={15}/> Upload photo</button><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event=>{void upload(event.target.files?.[0]);event.currentTarget.value="";}}/></div>
  <div className="profile-avatar-library"><div className="profile-avatar-library-heading"><b>Choose your avatar</b><span>8 characters</span></div><div className="profile-avatar-grid">{avatars.map(avatar=><button type="button" key={avatar.id} onClick={()=>void save(avatar.src)} disabled={busy} className={selected===avatar.src?"is-selected":""} aria-label={"Choose "+avatar.label} aria-pressed={selected===avatar.src}><img src={avatar.src} alt=""/><span>{avatar.label}</span>{selected===avatar.src&&<i><Check size={12}/></i>}</button>)}</div></div>
  {busy&&<p className="profile-avatar-feedback"><LoaderCircle size={14}/> Saving your picture…</p>}{message&&!busy&&<p className="profile-avatar-feedback" role="status">{message}</p>}
 </section>;
}
