"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle, ShieldCheck, ShoppingBag, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/brand-logo";

type Mode = "login" | "signup";
type AccountType = "buyer" | "seller";

export default function AuthForm({ mode, adminMode = false }: { mode: Mode; adminMode?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("buyer");
  const [email, setEmail] = useState("");
  const [rememberedEmails, setRememberedEmails] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [error, setError] = useState("");
  const isSignup = mode === "signup";
  useEffect(() => {
    if (isSignup) return;
    try { const saved = JSON.parse(window.localStorage.getItem("edusoko.remembered-accounts") || "[]"); if (Array.isArray(saved)) setRememberedEmails(saved.filter((item): item is string => typeof item === "string").slice(0, 4)); } catch { setRememberedEmails([]); }
  }, [isSignup]);
  function confirmationRedirect(account: AccountType) {
    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    const productionOrigin = "https://edusoko.vercel.app";
    const isProductionSite = window.location.hostname === "edusoko.vercel.app";
    let origin = isProductionSite ? productionOrigin : window.location.origin;
    if (!isProductionSite && configuredOrigin) {
      try {
        const parsed = new URL(configuredOrigin);
        const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
        if (!isLocalHost || process.env.NODE_ENV !== "production") origin = parsed.origin;
      } catch {
        origin = window.location.origin;
      }
    }
    const next = account === "seller" ? "/sell/onboarding" : "/account";
    return new URL(`/auth/callback?next=${encodeURIComponent(next)}`, origin).toString();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const supabase = createClient(keepLoggedIn);
    if (!supabase) {
      setError("Authentication is not configured yet. Add the Supabase project URL and anon key to the environment, then try again.");
      return;
    }
    setBusy(true);
    try {
      if (isSignup) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim(), account_type: accountType },
            emailRedirectTo: confirmationRedirect(accountType),
          },
        });
        if (authError) throw authError;
        if (data.user && data.user.identities?.length === 0) {
          setConfirmationPending(true);
          setNotice("An account may already exist with this email address. If it is yours, resend the confirmation email or return to log in.");
          return;
        }
        if (data.session) {
          router.replace((accountType === "seller" ? "/sell/onboarding" : "/account")+"?toast=account-created");
          router.refresh();
        } else {
          setConfirmationPending(true);
          setNotice("Your account request was accepted. Check your inbox and spam folder for a confirmation link from EduSoko. If nothing arrives, use Resend confirmation email. You can sign in after confirming your address.");
          window.dispatchEvent(new CustomEvent("edusoko:toast",{detail:{type:"success",message:"Account created. Check your email to confirm your address."}}));
        }
      } else {
        const { data: signInData, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (adminMode) {
          const { data: isAdmin, error: adminCheckError } = await supabase.rpc("is_app_admin");
          if (adminCheckError || !isAdmin) {
            await supabase.auth.signOut();
            throw new Error("This account does not have administrator access.");
          }
          router.replace("/admin");
          router.refresh();
          return;
        }
        try { const key="edusoko.remembered-accounts"; const saved=JSON.parse(window.localStorage.getItem(key)||"[]"); const list=Array.isArray(saved)?saved.filter((item):item is string=>typeof item==="string"):[]; const updated=[email.trim().toLowerCase(),...list.filter(item=>item.toLowerCase()!==email.trim().toLowerCase())].slice(0,4); window.localStorage.setItem(key,JSON.stringify(updated)); setRememberedEmails(updated); } catch { /* Account selection is a convenience, not required for sign-in. */ }
        const next = params.get("next");
        const [{ data: profile }, { data: seller }] = await Promise.all([
          supabase.from("profiles").select("account_type").eq("id", signInData.user.id).maybeSingle(),
          supabase.from("seller_profiles").select("status").eq("user_id", signInData.user.id).maybeSingle(),
        ]);
        const defaultDestination =
          profile?.account_type === "seller" && seller?.status !== "approved"
            ? "/sell/onboarding"
            : "/account";
        const destination=next && next.startsWith("/") && !next.startsWith("//") ? next : defaultDestination;
        router.replace(destination+(destination.includes("?")?"&":"?")+"toast=welcome-back");
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    const supabase = createClient();
    if (!supabase) return;
    setResendBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: confirmationRedirect(isSignup ? accountType : "buyer") } });
      if (resendError) throw resendError;
      setNotice("Supabase accepted the resend request. Check your inbox and spam folder; if no email arrives, the project’s SMTP or delivery limits need attention.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not resend the confirmation email. Please try again.");
    } finally {
      setResendBusy(false);
    }
  }

  return (
    <>
      {busy && <div className="auth-transition-loader" role="status" aria-live="polite"><div className="auth-transition-card"><BrandLogo/><span className="auth-transition-spinner"/><b>{isSignup ? "Creating your EduSoko account" : adminMode ? "Verifying administrator access" : "Signing you in"}</b><small>{adminMode ? "Please wait while we verify your administrator account." : "Please wait while we prepare your marketplace."}</small></div></div>}
      <main className="auth-page">
      <section className="auth-story">
        <BrandLogo className="auth-brand"/>
        <div className="auth-story-copy">
          <span className="auth-eyebrow">{adminMode ? "EDUSOKO ADMINISTRATION" : "THE MARKETPLACE FOR LEARNING ESSENTIALS"}</span>
          <h1>{isSignup ? <>School essentials.<br/><em>One soko.</em></> : adminMode ? <>Administrator<br/><em>sign in.</em></> : <>Welcome back.<br/><em>Let’s continue.</em></>}</h1>
          <p>{isSignup ? "Buy, sell, exchange and give away textbooks, uniforms, stationery and other school essentials." : adminMode ? "Secure access to EduSoko marketplace operations and administration." : "Access your conversations, purchases and seller workspace."}</p>
        </div>
        <div className="auth-story-foot"><ShieldCheck size={17}/><span>{adminMode ? "Authorised administrators only. Access is verified securely." : "One account. Choose Buyer or Seller when you join."}</span></div>
        <div className="auth-decoration auth-decoration-one"/><div className="auth-decoration auth-decoration-two"/>
      </section>

      <section className="auth-panel">
        <div className="auth-panel-top"><Link href="/" className="auth-back"><ArrowLeft size={16}/> Back to EduSoko</Link>{!adminMode && <span>{isSignup ? "Already a member?" : "New to EduSoko?"} <Link href={isSignup ? "/login" : "/signup"}>{isSignup ? "Log in" : "Create account"}</Link></span>}</div>
        <div className="auth-form-wrap">
          <span className="auth-form-kicker">{adminMode ? "RESTRICTED ADMIN ACCESS" : isSignup ? "JOIN THE COMMUNITY" : "YOUR EDU SOKO ACCOUNT"}</span>
          <h2>{isSignup ? "Create your account" : adminMode ? "Admin sign in" : "Sign in to EduSoko"}</h2>
          <p className="auth-form-subtitle">{isSignup ? "Choose how you’ll use EduSoko. You can add the other role later." : adminMode ? "Use your authorised administrator account to continue." : "Enter your details to pick up where you left off."}</p>
          {params.get("message") === "confirm-email" && <p className="auth-message auth-success" role="status">Please confirm your email address before continuing. Open the link we sent you, then sign in again.</p>}
          {params.get("message") === "confirmation-failed" && <p className="auth-message auth-error" role="alert">That confirmation link could not be completed. Request a fresh email and try again.</p>}
          {!isSignup && !adminMode && rememberedEmails.length>0 && <section className="remembered-accounts" aria-label="Previously used accounts"><span>CONTINUE WITH AN ACCOUNT</span><div>{rememberedEmails.map(account=><button type="button" key={account} onClick={()=>{setEmail(account);setPassword("");setError("");}} className={email.toLowerCase()===account.toLowerCase()?"is-selected":""}><span>{account.slice(0,1).toUpperCase()}</span><b>{account}</b></button>)}</div><small>Selecting an account fills its email only. Enter your password to sign in securely.</small></section>}
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && <><label>Full name<input autoComplete="name" value={name} onChange={event=>setName(event.target.value)} placeholder="Your name" required minLength={2} maxLength={80}/></label><fieldset className="account-type-field"><legend>I want to join as</legend><div className="account-type-options"><button type="button" className={accountType === "buyer" ? "account-type-option selected" : "account-type-option"} onClick={() => setAccountType("buyer")} aria-pressed={accountType === "buyer"}><ShoppingBag size={19}/><span><b>Buyer</b><small>Find and buy school essentials</small></span><i/></button><button type="button" className={accountType === "seller" ? "account-type-option selected" : "account-type-option"} onClick={() => setAccountType("seller")} aria-pressed={accountType === "seller"}><Store size={19}/><span><b>Seller</b><small>Sell one item or many — your choice</small></span><i/></button></div><p className="account-type-help">{accountType === "seller" ? "Anyone can sell — even just one item. No shop or business registration is needed. We use email confirmation and marketplace safety measures to help protect members." : "Browse school essentials, contact sellers and track your purchases. You can start selling later without creating another account."}</p></fieldset></>}
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com" required maxLength={254}/></label>
            <label>Password<span className="password-field"><input type={showPassword ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={event=>setPassword(event.target.value)} placeholder={isSignup ? "At least 8 characters" : "Your password"} required minLength={8} maxLength={72}/><button type="button" className="password-toggle" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
            {!isSignup && <div className="auth-login-options"><label className="auth-remember"><input type="checkbox" checked={keepLoggedIn} onChange={event=>setKeepLoggedIn(event.target.checked)}/><span>Keep me logged in</span></label><Link href="/forgot-password">Forgot password?</Link></div>}
            {error && <p className="auth-message auth-error" role="alert">{error}</p>}
            {notice && <p className="auth-message auth-success" role="status">{notice}</p>}
            {!confirmationPending && <button className="auth-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={17} className="auth-spinner"/> Please wait</> : <>{isSignup ? "Create account" : "Log in"} <ArrowRight size={17}/></>}</button>}
            {confirmationPending && <button className="auth-submit" type="button" onClick={resendConfirmation} disabled={resendBusy}>{resendBusy ? <><LoaderCircle size={17} className="auth-spinner"/> Sending</> : "Resend confirmation email"}</button>}
            {confirmationPending && <button className="auth-secondary" type="button" onClick={() => { setConfirmationPending(false); setNotice(""); }}>Use a different email</button>}
          </form>
          <p className="auth-terms">By continuing, you agree to EduSoko’s <Link href="/privacy">Privacy Policy</Link> and to use the marketplace responsibly. We use account information to provide and protect the marketplace.</p>
          <div className="auth-divider"><span/> <small>BUILT FOR KENYA’S LEARNING COMMUNITY</small> <span/></div>
          <p className="auth-privacy-shortcut"><Link href="/privacy">Privacy & data protection</Link><span>·</span><Link href="/safety">Marketplace safety</Link></p>
        </div>
      </section>
      </main>
    </>
  );
}
