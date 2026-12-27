"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SellerType = "individual" | "parent_guardian" | "bookshop" | "school_supplier" | "registered_business";
type SellerForm = {
  fullName: string;
  phone: string;
  displayName: string;
  sellerType: SellerType;
  location: string;
  bio: string;
  pickup: boolean;
  delivery: boolean;
};

const initialForm: SellerForm = {
  fullName: "",
  phone: "",
  displayName: "",
  sellerType: "individual",
  location: "",
  bio: "",
  pickup: true,
  delivery: false,
};

const sellerTypes: { value: SellerType; label: string }[] = [
  { value: "individual", label: "Individual seller" },
  { value: "parent_guardian", label: "Parent or guardian" },
  { value: "bookshop", label: "Bookshop" },
  { value: "school_supplier", label: "School supplier" },
  { value: "registered_business", label: "Registered business" },
];

export default function SellerOnboardingForm({ userId, email, initialData }: {
  userId: string;
  email: string;
  initialData: Partial<SellerForm> & { status?: string; verificationStatus?: string; identityStatus?: string; identityLastFour?: string };
}) {
  const [form, setForm] = useState<SellerForm>({ ...initialForm, ...initialData });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [verificationType, setVerificationType] = useState<"phone" | "business">("phone");
  const [nationalId, setNationalId] = useState("");
  const [idConsent, setIdConsent] = useState(false);
  const [identityStatus, setIdentityStatus] = useState(initialData.identityStatus || "not_submitted");
  const [identityLastFour, setIdentityLastFour] = useState(initialData.identityLastFour || "");
  const [profileSaved, setProfileSaved] = useState(Boolean(initialData.status && initialData.status !== "draft"));


  function update<K extends keyof SellerForm>(key: K, value: SellerForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    const supabase = createClient();
    if (!supabase) {
      setError("Account services are not connected yet. Please try again after configuration.");
      setLoading(false);
      return;
    }
    const fullName = form.fullName.trim();
    const phone = form.phone.trim();
    const displayName = form.displayName.trim();
    const location = form.location.trim();
    if (fullName.length < 2 || displayName.length < 2 || location.length < 2) {
      setError("Please complete your name, seller name and general location.");
      setLoading(false);
      return;
    }
    const { error: profileError } = await supabase.from("profiles").upsert({
      id: userId,
      full_name: fullName,
      phone: phone || null,
      account_type: "seller",
    });
    if (profileError) {
      setError(profileError.message);
      setLoading(false);
      return;
    }
    const { error: sellerError } = await supabase.from("seller_profiles").upsert({
      user_id: userId,
      display_name: displayName,
      seller_type: form.sellerType,
      public_location: location,
      bio: form.bio.trim(),
      pickup_available: form.pickup,
      delivery_available: form.delivery,
      status: initialData.status === "approved" || initialData.status === "suspended" ? initialData.status : "pending_review",
    });
    if (sellerError) {
      setError(sellerError.message);
      setLoading(false);
      return;
    }
    setProfileSaved(true);
    setMessage("Your seller profile has been submitted for review. You can return here to update it if it needs changes.");
    setLoading(false);
  }


  async function submitNationalId() {
    setLoading(true);
    setError("");
    setMessage("");
    if (!profileSaved) {
      setError("Save your seller profile before submitting your National ID.");
      setLoading(false);
      return;
    }
    const cleanId = nationalId.replace(/\s+/g, "");
    if (!/^[0-9]{7,10}$/.test(cleanId)) {
      setError("Enter a valid Kenyan National ID number (7–10 digits).");
      setLoading(false);
      return;
    }
    if (!idConsent) {
      setError("Please read and accept the National ID use notice before submitting.");
      setLoading(false);
      return;
    }
    try {
      const response = await fetch("/api/seller/identity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nationalId: cleanId, consent: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not submit your identity details.");
      setIdentityStatus("pending");
      setIdentityLastFour(result.lastFour || cleanId.slice(-4));
      setNationalId("");
      setIdConsent(false);
      setMessage("Your National ID has been encrypted and submitted for seller identity review.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit your identity details.");
    } finally {
      setLoading(false);
    }
  }

  async function submitVerification() {
    setLoading(true);
    setError("");
    setMessage("");
    const supabase = createClient();
    if (!supabase) {
      setError("Account services are not connected yet.");
      setLoading(false);
      return;
    }
    const { data: existing, error: lookupError } = await supabase
      .from("verification_requests")
      .select("id")
      .eq("user_id", userId)
      .eq("verification_type", verificationType)
      .eq("status", "pending")
      .limit(1);
    if (lookupError) {
      setError(lookupError.message);
      setLoading(false);
      return;
    }
    if (existing?.length) {
      setMessage("You already have a verification request awaiting review.");
      setLoading(false);
      return;
    }
    const { error: requestError } = await supabase.from("verification_requests").insert({
      user_id: userId,
      verification_type: verificationType,
      applicant_note: verificationType === "phone"
        ? "Please advise on the supported phone verification process."
        : "Please advise on the business verification requirements.",
    });
    if (requestError) setError(requestError.message);
    else setMessage("Your request has been received. This is a review request, not confirmation that your phone or business is verified.");
    setLoading(false);
  }

  return (
    <main className="seller-onboarding-page">
      <header className="seller-onboarding-header">
        <Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link>
        <Link href="/account" className="seller-back-link"><ArrowLeft size={16}/> My account</Link>
      </header>
      <div className="seller-onboarding-wrap">
        <div className="seller-onboarding-intro">
          <span className="seller-step-label">SELLER SETUP · PROFILE</span>
          <h1>Build a seller profile people can trust.</h1>
          <p>Tell buyers who you are, what you offer and the general area you serve. You can browse EduSoko without completing this setup.</p>
        </div>

        <div className="seller-current-status"><span>Seller profile: <strong>{initialData.status === "approved" ? "Approved" : initialData.status === "pending_review" ? "Awaiting review" : initialData.status === "rejected" ? "Changes requested" : "Not submitted"}</strong></span><span>Latest verification request: <strong>{initialData.verificationStatus === "pending" ? "Pending" : initialData.verificationStatus === "approved" ? "Approved" : initialData.verificationStatus === "rejected" ? "Not approved" : "None"}</strong></span></div>

        <div className="seller-progress" aria-label="Seller setup progress">
          <span className="seller-progress-active"><i>1</i> Profile</span><span><i>2</i> Verification review</span><span><i>3</i> Start listing</span>
        </div>

        <form className="seller-form-card" onSubmit={saveProfile}>
          <div className="seller-form-heading"><div><span>YOUR DETAILS</span><h2>Seller information</h2></div><small>Signed in as {email}</small></div>
          <div className="seller-form-grid">
            <label>Full name<input value={form.fullName} onChange={(e) => update("fullName", e.target.value)} autoComplete="name" maxLength={120} required placeholder="Your full name"/></label>
            <label>Phone number <span className="seller-optional">Optional</span><input value={form.phone} onChange={(e) => update("phone", e.target.value)} autoComplete="tel" maxLength={30} placeholder="+254 7XX XXX XXX"/></label>
            <label>Seller or shop name<input value={form.displayName} onChange={(e) => update("displayName", e.target.value)} maxLength={80} required placeholder="Name buyers will see"/></label>
            <label>What best describes you?<select value={form.sellerType} onChange={(e) => update("sellerType", e.target.value as SellerType)}>{sellerTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
            <label className="seller-field-wide">General location<input value={form.location} onChange={(e) => update("location", e.target.value)} maxLength={100} required placeholder="e.g. Ruaka, Kiambu County"/><small>Use a town, estate or area only. Do not enter your home address.</small></label>
            <label className="seller-field-wide">About your shop or items <span className="seller-optional">Optional</span><textarea value={form.bio} onChange={(e) => update("bio", e.target.value)} maxLength={500} rows={4} placeholder="What do you sell? Which learning materials do you specialise in?"/></label>
          </div>
          <div className="seller-preferences">
            <span>How can buyers receive items?</span>
            <label><input type="checkbox" checked={form.pickup} onChange={(e) => update("pickup", e.target.checked)}/> Collection / pickup</label>
            <label><input type="checkbox" checked={form.delivery} onChange={(e) => update("delivery", e.target.checked)}/> Delivery by arrangement</label>
          </div>
          <div className="seller-privacy-note"><ShieldCheck size={19}/><p>Your phone number and account details are not displayed on your public seller profile. Only your seller name, general location, description and availability preferences are public once approved.</p></div>
          {error && <p className="seller-form-error" role="alert">{error}</p>}
          {message && <p className="seller-form-success" role="status"><CheckCircle2 size={17}/>{message}</p>}
          <button className="seller-submit-button" type="submit" disabled={loading}>{loading ? "Saving…" : "Save seller profile"} <ArrowRight size={17}/></button>
        </form>


        <section className="seller-verification-card seller-id-card">
          <div className="seller-verification-copy"><span>SELLER IDENTITY CHECK</span><h2>Verify who is behind this seller account.</h2><p>National ID is required for seller accounts, not buyer accounts. This information is used only to confirm the seller’s identity, reduce impersonation and fraudulent seller accounts, and support trust and safety reviews.</p></div>
          <div className="seller-id-form">
            <div className="seller-id-status">Status: <strong>{identityStatus === "approved" ? "Verified" : identityStatus === "pending" ? "Under review" : identityStatus === "rejected" ? "Action required" : "Not submitted"}</strong>{identityLastFour && <span> · ID ending {identityLastFour}</span>}</div>
            <label htmlFor="seller-national-id">Kenyan National ID number</label>
            <input id="seller-national-id" disabled={!profileSaved || loading || identityStatus === "approved"} inputMode="numeric" autoComplete="off" maxLength={10} value={nationalId} onChange={(event) => setNationalId(event.target.value.replace(/[^0-9]/g, ""))} placeholder="Enter your National ID number" aria-describedby="seller-id-explanation"/>
            <p id="seller-id-explanation" className="seller-id-explanation">Your ID number is encrypted before it is saved. Only authorised EduSoko verification administrators can access it for this check. It is never displayed on your public profile or to buyers.</p>
            <label className="seller-id-consent"><input type="checkbox" checked={idConsent} onChange={(event) => setIdConsent(event.target.checked)}/> I understand and consent to EduSoko using my National ID for seller identity verification and account safety.</label>
            <button type="button" className="seller-secondary-button" onClick={submitNationalId} disabled={!profileSaved || loading || identityStatus === "approved" || !nationalId || !idConsent}>{loading ? "Submitting…" : identityStatus === "approved" ? "Identity verified" : identityStatus === "pending" ? "Resubmit ID for review" : "Submit National ID securely"}</button>
          </div>
          <p className="seller-verification-footnote">EduSoko does not use your National ID for advertising, publish it, or share it with buyers. Do not submit another person’s ID. Under-18 users must use a parent or legal guardian-managed seller account.</p>
        </section>

        <section className="seller-verification-card">
          <div className="seller-verification-copy"><span>TRUST & SAFETY</span><h2>Verification comes next.</h2><p>Phone, identity and business checks are separate from your seller profile. Request a review first; do not upload identity documents or send ID numbers through messages.</p></div>
          <div className="seller-verification-controls">
            <label htmlFor="verification-type">What would you like reviewed?</label>
            <select id="verification-type" value={verificationType} onChange={(e) => setVerificationType(e.target.value as "phone" | "business")}>
              <option value="phone">Phone verification</option>
              <option value="business">Business verification</option>
            </select>
            <button type="button" className="seller-secondary-button" onClick={submitVerification} disabled={loading}>Request verification review</button>
          </div>
          <p className="seller-verification-footnote">A request is not a verified badge. EduSoko will only display a verification badge after an authorised review is completed.</p>
        </section>
        <p className="seller-minor-note">If you are under 18, seller activity and any identity checks must be managed by a parent or legal guardian. Do not upload a child’s identity document.</p>
      </div>
    </main>
  );
}
