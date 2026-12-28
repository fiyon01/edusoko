"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
export default function ResetPasswordForm(){
 const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const [show,setShow]=useState(false);const [busy,setBusy]=useState(false);const [done,setDone]=useState(false);const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError("");
  if(password!==confirm){setError("Your passwords do not match.");return;}
  if(password.length<8){setError("Use at least 8 characters.");return;}
  const supabase=createClient(false);if(!supabase){setError("Password reset is unavailable. Please reopen the link from your email.");return;}
  setBusy(true);const {error}=await supabase.auth.updateUser({password});setBusy(false);
  if(error)setError(error.message);else setDone(true);
 }
 return <main className="auth-page"><section className="auth-story"><div className="auth-story-copy"><span className="auth-eyebrow">SECURE YOUR ACCOUNT</span><h1>A fresh start.<br/><em>A safer sign-in.</em></h1><p>Choose a strong password you don’t use on other websites.</p></div><div className="auth-story-foot"><ShieldCheck size={17}/><span>Your new password is protected by Supabase authentication.</span></div></section><section className="auth-panel"><div className="auth-panel-top"><Link href="/login" className="auth-back">Back to log in</Link><span>EduSoko account security</span></div><div className="auth-form-wrap"><span className="auth-form-kicker">PASSWORD RESET</span><h2>{done?"Password updated":"Create a new password"}</h2>{done?<><p className="auth-form-subtitle">Your password has been changed. You can now sign in with your new password.</p><Link href="/login" className="auth-submit auth-submit-link">Go to log in <ArrowRight size={17}/></Link></>:<><p className="auth-form-subtitle">Choose a new password for your EduSoko account.</p><form className="auth-form" onSubmit={submit}><label>New password<span className="password-field"><input type={show?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={72} required/><button type="button" className="password-toggle" onClick={()=>setShow(v=>!v)} aria-label={show?"Hide password":"Show password"}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label><label>Confirm new password<input type={show?"text":"password"} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={8} maxLength={72} required/></label>{error&&<p className="auth-message auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy} type="submit">{busy?<><LoaderCircle size={17} className="auth-spinner"/> Updating password</>:<>Save new password <ArrowRight size={17}/></>}</button></form></>}</div></section></main>;
}
