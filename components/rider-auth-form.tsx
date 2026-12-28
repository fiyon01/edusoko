"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bike, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/brand-logo";

export default function RiderAuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [name,setName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [invite,setInvite]=useState("");
  const [phone,setPhone]=useState("");
  const [vehicle,setVehicle]=useState("motorcycle");
  const [registration,setRegistration]=useState("");
  const [area,setArea]=useState("Nairobi");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const db=createClient();
    if(!db){setBusy(false);setError("Account services are unavailable. Please try again later.");return;}
    try {
      if(isRegister) {
        const {data,error:authError}=await db.auth.signUp({
          email:email.trim().toLowerCase(),password,
          options:{data:{
            full_name:name.trim(),account_type:"rider",rider_invite_code:invite.trim().toUpperCase(),
            rider_phone:phone.trim(),vehicle_type:vehicle,vehicle_registration:registration.trim(),service_area:area.trim()
          },emailRedirectTo:window.location.origin+"/auth/callback?next=%2Frider%2Fdashboard"}
        });
        if(authError) throw authError;
        if(data.user?.identities?.length===0) throw new Error("An account may already exist with this email. Try signing in.");
        if(data.session){router.replace("/rider/dashboard");router.refresh();}
        else setNotice("Registration received. Confirm your email using the link we sent. Your rider account will be reviewed by EduSoko before you can accept deliveries.");
      } else {
        const {data,error:authError}=await db.auth.signInWithPassword({email:email.trim().toLowerCase(),password});
        if(authError) throw authError;
        const [{data:profile},{data:rider}]=await Promise.all([
          db.from("profiles").select("account_type").eq("id",data.user.id).maybeSingle(),
          db.from("rider_profiles").select("status").eq("user_id",data.user.id).maybeSingle()
        ]);
        if(profile?.account_type!=="rider"||!rider){await db.auth.signOut();throw new Error("This is the rider portal. Use your rider account or sign in through the main EduSoko website.");}
        if(rider.status==="suspended"){await db.auth.signOut();throw new Error("This rider account is currently suspended. Contact EduSoko operations.");}
        router.replace("/rider/dashboard");router.refresh();
      }
    } catch(cause) {setError(cause instanceof Error?cause.message:"Something went wrong. Please try again.");}
    finally {setBusy(false);}
  }

  return <main className="rider-auth-page">
    <section className="rider-auth-story">
      <BrandLogo/>
      <span className="rider-auth-eyebrow">EDUSOKO DELIVERY NETWORK</span>
      <h1>Deliver with care.<br/><em>Move learning forward.</em></h1>
      <p>A dedicated workspace for approved EduSoko delivery partners. View assigned packages, follow route details and keep customers updated.</p>
      <div className="rider-auth-trust"><ShieldCheck size={18}/> Rider access is invitation-only and managed by EduSoko.</div>
      <div className="rider-auth-decoration"><Bike size={170}/></div>
    </section>
    <section className="rider-auth-panel">
      <div className="rider-auth-panel-head"><span>RIDER PORTAL</span><Link href="/">Back to marketplace</Link></div>
      <div className="rider-auth-form-wrap">
        <span className="rider-auth-kicker">{isRegister?"APPROVED RIDER ONBOARDING":"WELCOME BACK"}</span>
        <h2>{isRegister?"Create your rider account":"Rider sign in"}</h2>
        <p>{isRegister?"You need a one-time invitation code issued by an EduSoko administrator.":"Sign in to view the deliveries assigned to you."}</p>
        <form onSubmit={submit}>
          {isRegister&&<>
            <label>Administrator invitation code<input value={invite} onChange={e=>setInvite(e.target.value.toUpperCase())} placeholder="ESR-XXXXXXXXXXXX" required autoCapitalize="characters" maxLength={30}/><small>Each code can be used once and expires after 7 days.</small></label>
            <label>Full name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={100} autoComplete="name" placeholder="Your full name"/></label>
            <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} required minLength={7} maxLength={24} autoComplete="tel" placeholder="+254 7XX XXX XXX"/></label>
            <label>Vehicle type<select value={vehicle} onChange={e=>setVehicle(e.target.value)}><option value="motorcycle">Motorcycle</option><option value="bicycle">Bicycle</option><option value="car">Car</option><option value="van">Van</option><option value="other">Other</option></select></label>
            <label>Vehicle registration <span className="rider-optional">(optional)</span><input value={registration} onChange={e=>setRegistration(e.target.value)} maxLength={30} placeholder="e.g. KMDX 123A"/></label>
            <label>Primary service area<input value={area} onChange={e=>setArea(e.target.value)} maxLength={100} placeholder="e.g. Nairobi, Kiambu"/></label>
          </>}
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} autoComplete="email" placeholder="you@example.com"/></label>
          <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} maxLength={72} autoComplete={isRegister?"new-password":"current-password"} placeholder="At least 8 characters"/></label>
          {error&&<p className="rider-auth-error" role="alert">{error}</p>}
          {notice&&<p className="rider-auth-notice" role="status">{notice}</p>}
          <button disabled={busy}>{busy?<><LoaderCircle className="rider-spin" size={17}/> Please wait</>:<>{isRegister?"Register as rider":"Sign in"} <ArrowRight size={17}/></>}</button>
        </form>
        <div className="rider-auth-switch">{isRegister?<>Already registered? <Link href="/rider/login">Sign in</Link></>:<>Have an invitation code? <Link href="/rider/register">Register as a rider</Link></>}</div>
        <div className="rider-auth-foot">EduSoko administrators approve rider access. Registration does not guarantee activation.</div>
      </div>
    </section>
  </main>;
}
