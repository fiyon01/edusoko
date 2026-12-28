"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ShieldCheck, Store, UserRound, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/brand-logo";

type SellerType = "individual" | "parent_guardian" | "bookshop" | "school_supplier" | "registered_business";
type SellerForm = { fullName:string; phone:string; displayName:string; sellerType:SellerType; location:string; bio:string; pickup:boolean; delivery:boolean; storeEnabled:boolean; storeName:string; storeDescription:string };
const initialForm:SellerForm = {fullName:"",phone:"",displayName:"",sellerType:"individual",location:"",bio:"",pickup:true,delivery:false,storeEnabled:false,storeName:"",storeDescription:""};
const sellerTypes:{value:SellerType;label:string;hint:string}[] = [
 {value:"individual",label:"Just me",hint:"I have one or a few items to sell"},
 {value:"parent_guardian",label:"Parent / guardian",hint:"I’m selling items my family has outgrown"},
 {value:"bookshop",label:"Bookshop",hint:"I sell books and learning materials"},
 {value:"school_supplier",label:"School supplier",hint:"I supply schools and learners"},
 {value:"registered_business",label:"Business",hint:"I sell as a business"}
];
export default function SellerOnboardingForm({userId,email,emailVerified,initialData}:{userId:string;email:string;emailVerified:boolean;initialData:Partial<SellerForm>&{status?:string;verificationStatus?:string;identityStatus?:string;identityLastFour?:string}}){
 const [form,setForm]=useState<SellerForm>({...initialForm,...initialData});
 const [step,setStep]=useState(initialData.identityStatus==="pending"||initialData.identityStatus==="approved"?3:1);
 const [loading,setLoading]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [nationalId,setNationalId]=useState(""),[idConsent,setIdConsent]=useState(false);
 const [identityStatus,setIdentityStatus]=useState(initialData.identityStatus||"not_submitted");
 const [identityLastFour,setIdentityLastFour]=useState(initialData.identityLastFour||"");
 function update<K extends keyof SellerForm>(key:K,value:SellerForm[K]){setForm(v=>({...v,[key]:value}));setError("");}
 async function saveProfile(){
  const supabase=createClient();if(!supabase)throw new Error("Account services are not connected yet. Please try again later.");
  if(!emailVerified)throw new Error("Please confirm your email address before setting up a seller profile.");
  if(form.fullName.trim().length<2||form.displayName.trim().length<2||form.location.trim().length<2)throw new Error("Add your name, the name buyers will see and your general area to continue.");
  const {error:pe}=await supabase.from("profiles").upsert({id:userId,full_name:form.fullName.trim(),phone:form.phone.trim()||null,account_type:"seller"});
  if(pe)throw pe;
  const {error:se}=await supabase.from("seller_profiles").upsert({user_id:userId,display_name:form.displayName.trim(),seller_type:form.sellerType,public_location:form.location.trim(),bio:form.bio.trim(),pickup_available:form.pickup,delivery_available:form.delivery,store_enabled:form.storeEnabled,store_name:form.storeEnabled?form.storeName.trim()||form.displayName.trim():null,store_description:form.storeEnabled?form.storeDescription.trim():null,status:initialData.status==="suspended"?"suspended":"approved"});
  if(se)throw se;
 }
 function continueStep(event:FormEvent<HTMLFormElement>){event.preventDefault();setError("");setMessage("");
  if(step===1){if(form.fullName.trim().length<2||form.displayName.trim().length<2){setError("Add your name and the name buyers will see.");return;}setStep(2);return;}
  if(step===2){if(form.location.trim().length<2){setError("Add your town or general area to continue.");return;}setLoading(true);saveProfile().then(()=>setStep(3)).catch((e:unknown)=>setError(e instanceof Error?e.message:"We couldn't save your details. Please try again.")).finally(()=>setLoading(false));}
 }
 async function submitNationalId(){setLoading(true);setError("");setMessage("");const cleanId=nationalId.replace(/\\s+/g,"");
  if(!/^[0-9]{7,10}$/.test(cleanId)){setError("Enter a Kenyan National ID number between 7 and 10 digits.");setLoading(false);return;}
  if(!idConsent){setError("Please confirm that you understand how your ID will be used.");setLoading(false);return;}
  try{const response=await fetch("/api/seller/identity",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nationalId:cleanId,consent:true})});const result=await response.json();if(!response.ok)throw new Error(result.error||"We couldn't submit your ID. Please try again.");setIdentityStatus("pending");setIdentityLastFour(result.lastFour||cleanId.slice(-4));setNationalId("");setIdConsent(false);setMessage("Your details are safely submitted. Our team will review your seller identity.");}
  catch(e){setError(e instanceof Error?e.message:"We couldn't submit your ID. Please try again.");}finally{setLoading(false);}
 }
 const steps=[{number:1,title:"You",detail:"A few basics",icon:UserRound},{number:2,title:"Your details",detail:"Where you are",icon:Store},{number:3,title:"Verify",detail:"Keep the soko safe",icon:ShieldCheck}];
 return <main className="seller-onboarding-page seller-wizard-page">
  <header className="seller-onboarding-header"><BrandLogo/><Link href="/account" className="seller-back-link"><ArrowLeft size={16}/> My account</Link></header>
  <div className="seller-wizard-wrap">
   <div className="seller-wizard-heading"><span className="seller-step-label">SELL SOMETHING ON EDUSOKO</span><h1>Ready to sell something?</h1><p>Whether it’s one textbook or a whole shop, getting started is simple. No business registration needed.</p><div className="seller-wizard-time"><span><CheckCircle2 size={15}/> About 2 minutes</span><span>·</span><span>Free to set up</span></div></div>
   <div className={`seller-email-status ${emailVerified ? "is-confirmed" : "is-unconfirmed"}`}><CheckCircle2 size={16}/><span><b>{emailVerified ? "Email confirmed" : "Email not confirmed"}</b><small>{emailVerified ? "Your email address is verified. No phone verification is needed." : "Confirm your email using the link we sent before continuing."}</small></span></div>
   <nav className="seller-wizard-steps" aria-label="Seller setup progress">{steps.map(({number,title,detail,icon:Icon})=><div key={number} className={`seller-wizard-step ${step===number?"is-current":step>number?"is-done":""}`}><span className="seller-wizard-step-icon">{step>number?<Check size={17}/>:<Icon size={17}/>}</span><span className="seller-wizard-step-copy"><b>{title}</b><small>{detail}</small></span></div>)}</nav>
   <form className="seller-wizard-card" onSubmit={continueStep}>
    {step===1&&<section className="seller-wizard-panel"><div className="seller-wizard-panel-heading"><span>01 — YOUR SELLER DETAILS</span><h2>Let’s set up your seller profile.</h2><p>Let’s start with the basics. Your personal details stay private.</p></div>
     <div className="seller-wizard-fields">
      <label>Your full name<input value={form.fullName} onChange={e=>update("fullName",e.target.value)} autoComplete="name" maxLength={120} required placeholder="e.g. Amina Wanjiku"/></label>
      <label>What name should buyers see?<input value={form.displayName} onChange={e=>update("displayName",e.target.value)} maxLength={80} required placeholder="e.g. Amina W. or Amina’s Books"/></label>
      <label className="seller-wizard-field-wide">Which best describes you?<div className="seller-type-choices">{sellerTypes.map(type=><button type="button" key={type.value} onClick={()=>update("sellerType",type.value)} className={`seller-type-choice ${form.sellerType===type.value?"selected":""}`} aria-pressed={form.sellerType===type.value}><span className="seller-type-radio">{form.sellerType===type.value?<Check size={12}/>:null}</span><span><b>{type.label}</b><small>{type.hint}</small></span></button>)}</div></label>
      <label className="seller-wizard-field-wide">Phone number <span className="seller-optional">Optional for now</span><input value={form.phone} onChange={e=>update("phone",e.target.value)} autoComplete="tel" maxLength={30} placeholder="+254 7XX XXX XXX"/></label>
     </div><div className="seller-wizard-private-note"><ShieldCheck size={17}/><span>Your email and phone number are private. Buyers see only the seller name and general area you choose.</span></div>
    </section>}
    {step===2&&<section className="seller-wizard-panel"><div className="seller-wizard-panel-heading"><span>02 — YOUR LOCATION</span><h2>Where are you based?</h2><p>A general area helps buyers understand where an item can be collected. You can update this anytime.</p></div>
     <div className="seller-wizard-fields">
      <label className="seller-wizard-field-wide"><span className="seller-field-label-icon"><MapPin size={15}/> Your general location</span><input value={form.location} onChange={e=>update("location",e.target.value)} maxLength={100} required placeholder="e.g. Ruaka, Kiambu County"/><small>Town or neighbourhood only — never your home address.</small></label>
      <label className="seller-wizard-field-wide">A little about what you sell <span className="seller-optional">Optional</span><textarea value={form.bio} onChange={e=>update("bio",e.target.value)} maxLength={300} rows={3} placeholder="Optional. For example: Selling my Form 2 textbooks and a scientific calculator."/></label>
     </div>
     <div className="seller-delivery-choice"><b>How can buyers receive an item?</b><label><input type="checkbox" checked={form.pickup} onChange={e=>update("pickup",e.target.checked)}/> Collection from an agreed public place</label><label><input type="checkbox" checked={form.delivery} onChange={e=>update("delivery",e.target.checked)}/> I can arrange delivery</label></div>
     <div className="seller-wizard-private-note"><ShieldCheck size={17}/><span>Your exact address is never requested. Only the general area you choose appears on your seller page after approval.</span></div>
     {["bookshop","school_supplier","registered_business"].includes(form.sellerType)&&<section className="seller-store-setup"><label className="seller-store-toggle"><input type="checkbox" checked={form.storeEnabled} onChange={e=>update("storeEnabled",e.target.checked)}/><span><b>Create a public business store</b><small>Give your business a dedicated page and one link to share with customers.</small></span></label>{form.storeEnabled&&<div className="seller-wizard-fields"><label className="seller-wizard-field-wide">Store name<input value={form.storeName} onChange={e=>update("storeName",e.target.value)} maxLength={100} placeholder={form.displayName||"Your business name"}/></label><label className="seller-wizard-field-wide">Store introduction <span className="seller-optional">Optional</span><textarea value={form.storeDescription} onChange={e=>update("storeDescription",e.target.value)} maxLength={500} rows={3} placeholder="What learning essentials does your business offer?"/></label></div>}</section>}
    </section>}
    {step===3&&<section className="seller-wizard-panel"><div className="seller-wizard-panel-heading"><span>03 — KEEPING EDUSOKO SAFE</span><h2>An optional identity check for extra trust.</h2><p>You can publish ordinary listings after confirming your email. A National ID check is optional for additional trust privileges and higher-risk activity. You do not need a shop or registered business to sell here.</p></div>
     {identityStatus==="pending"||identityStatus==="approved"?<div className="seller-identity-complete"><span className="seller-identity-complete-icon"><CheckCircle2 size={25}/></span><div><h3>{identityStatus==="approved"?"You’re verified!":"Your ID is with our team."}</h3><p>{identityStatus==="approved"?"Your seller identity check has been approved.":"We’ll review your seller identity. You can continue to your account while that happens."}</p>{identityLastFour&&<small>ID ending {identityLastFour}</small>}</div></div>:
      <div className="seller-id-step-card"><div className="seller-id-step-icon"><ShieldCheck size={25}/></div><div className="seller-id-step-content"><b>National ID number</b><p>Optional identity check for additional trust privileges and higher-risk activity. Your ID is encrypted before storage and is never shown to buyers or on your public profile.</p><input aria-label="Kenyan National ID number" type="password" inputMode="numeric" autoComplete="off" maxLength={10} value={nationalId} onChange={e=>setNationalId(e.target.value.replace(/[^0-9]/g,""))} placeholder="Enter your National ID number"/><label className="seller-id-consent"><input type="checkbox" checked={idConsent} onChange={e=>setIdConsent(e.target.checked)}/> I understand and agree to this use of my National ID.</label><button type="button" className="seller-wizard-submit" onClick={submitNationalId} disabled={loading||!nationalId||!idConsent}>{loading?"Submitting securely…":"Submit ID securely"} <ArrowRight size={17}/></button></div></div>}
     <p className="seller-wizard-privacy"><ShieldCheck size={15}/> You can skip this step and continue. If you choose to submit an ID, only authorised EduSoko verification administrators can access it. Never submit another person’s ID. Sellers under 18 must use a parent or legal guardian-managed account.</p>
    </section>}
    {error&&<p className="seller-form-error" role="alert">{error}</p>}{message&&<p className="seller-form-success" role="status"><CheckCircle2 size={17}/>{message}</p>}
    <div className="seller-wizard-actions">{step>1?<button type="button" className="seller-wizard-back" onClick={()=>{setError("");setStep(v=>v-1);}}><ArrowLeft size={16}/> Back</button>:<span className="seller-wizard-skip-note">Just selling one item? That’s absolutely fine.</span>}
     {step<3?<button type="submit" className="seller-wizard-submit" disabled={loading || !emailVerified}>{loading?"Saving your details…":step===1?"Continue":"Save & continue"} <ArrowRight size={17}/></button>:<Link href="/account" className="seller-wizard-submit seller-wizard-finish">{identityStatus==="approved"?"Go to my account":identityStatus==="pending"?"Continue to my account":"I’ll do this later"} <ArrowRight size={17}/></Link>}</div>
   </form>
   <p className="seller-wizard-footer">Questions? <Link href="/help">Visit the help centre</Link> · Email: {email} · {emailVerified ? "Confirmed" : "Not confirmed"}</p>
  </div>
 </main>;
}
