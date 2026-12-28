"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowLeft, ArrowRight, LoaderCircle, MailCheck } from "lucide-react";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

function callbackUrl(){
 const production="https://edusoko.vercel.app";
 const origin=window.location.hostname==="edusoko.vercel.app"?production:window.location.origin;
 return new URL("/auth/callback?next=%2Freset-password",origin).toString();
}
export default function ForgotPasswordForm(){
 const [email,setEmail]=useState("");const [busy,setBusy]=useState(false);const [sent,setSent]=useState(false);const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");
  const supabase=createClient(false);
  if(!supabase){setError("Password recovery is temporarily unavailable. Please try again later.");setBusy(false);return;}
  const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:callbackUrl()});
  if(error)setError(error.message);else setSent(true);
  setBusy(false);
 }
 return <main className="auth-page"><section className="auth-story"><BrandLogo className="auth-brand"/><div className="auth-story-copy"><span className="auth-eyebrow">ACCOUNT RECOVERY</span><h1>Let’s get you<br/><em>back in.</em></h1><p>We’ll send a secure password reset link to the email address on your EduSoko account.</p></div><div className="auth-story-foot"><MailCheck size={17}/><span>Your account stays protected throughout recovery.</span></div></section><section className="auth-panel"><div className="auth-panel-top"><Link href="/login" className="auth-back"><ArrowLeft size={16}/> Back to log in</Link><span>Need an account? <Link href="/signup">Create one</Link></span></div><div className="auth-form-wrap"><span className="auth-form-kicker">FORGOT YOUR PASSWORD?</span><h2>{sent?"Check your inbox":"Reset your password"}</h2>{sent?<><p className="auth-form-subtitle">If an account exists for <b>{email}</b>, we’ve sent a secure reset link. Check your inbox and spam folder.</p><div className="auth-message auth-success" role="status">The reset link expires according to your account security settings. Request another if it expires.</div><Link href="/login" className="auth-submit auth-submit-link">Return to log in <ArrowRight size={17}/></Link></>:<><p className="auth-form-subtitle">Enter the email you used when joining EduSoko.</p><form className="auth-form" onSubmit={submit}><label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required maxLength={254}/></label>{error&&<p className="auth-message auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy?<><LoaderCircle size={17} className="auth-spinner"/> Sending link</>:<>Send reset link <ArrowRight size={17}/></>}</button></form></>}</div></section></main>;
}
