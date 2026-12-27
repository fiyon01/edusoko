"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ShieldCheck, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type VerificationItem = {
  id: string;
  user_id: string;
  verification_type: "phone" | "identity" | "business";
  status: string;
  applicant_note: string;
  submitted_at: string;
  applicant_name: string;
  phone: string;
};

type IdentityRecord = { user_id: string; last_four: string; status: string; submitted_at: string; applicant_name: string };

type SellerItem = {
  user_id: string;
  display_name: string;
  seller_type: string;
  public_location: string;
  bio: string;
  created_at: string;
};

export default function AdminVerificationWorkspace({ initialRequests, initialSellers, initialIdentityRecords, adminId }: {
  initialRequests: VerificationItem[];
  initialSellers: SellerItem[];
  initialIdentityRecords: IdentityRecord[];
  adminId: string;
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [sellers, setSellers] = useState(initialSellers);
  const [identityRecords, setIdentityRecords] = useState(initialIdentityRecords);
  const [revealedIds, setRevealedIds] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");


  async function revealNationalId(userId: string) {
    setBusy(userId);
    setNotice("");
    try {
      const response = await fetch(`/api/admin/seller-identity/${userId}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not retrieve the ID.");
      setRevealedIds((current) => ({ ...current, [userId]: result.nationalId }));
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not retrieve the ID.");
    } finally {
      setBusy("");
    }
  }

  async function decideIdentity(item: IdentityRecord, decision: "approved" | "rejected") {
    const note = (notes[item.user_id] || "").trim();
    if (note.length < 5) {
      setNotice("Add a reviewer note before recording an identity decision.");
      return;
    }
    setBusy(item.user_id);
    setNotice("");
    const supabase = createClient();
    if (!supabase) {
      setNotice("Supabase is not configured.");
      setBusy("");
      return;
    }
    const { error } = await supabase.rpc("review_seller_identity", {
      p_user_id: item.user_id,
      p_status: decision,
      p_reviewer_note: note,
    });
    if (error) setNotice(error.message);
    else {
      setIdentityRecords((current) => current.filter((record) => record.user_id !== item.user_id));
      setRevealedIds((current) => { const next = { ...current }; delete next[item.user_id]; return next; });
      setNotice(decision === "approved" ? "Seller identity verified." : "Seller identity verification rejected.");
    }
    setBusy("");
  }

  async function reviewRequest(item: VerificationItem, decision: "approved" | "rejected") {
    setBusy(item.id);
    setNotice("");
    const supabase = createClient();
    if (!supabase) {
      setNotice("Supabase is not configured.");
      setBusy("");
      return;
    }
    const note = (notes[item.id] || "").trim();
    if (note.length < 5) {
      setNotice("Add a short reviewer note before recording a decision.");
      setBusy("");
      return;
    }
    const reviewedAt = new Date().toISOString();
    const { error } = await supabase.from("verification_requests").update({
      status: decision,
      reviewer_note: note,
      reviewed_by: adminId,
      reviewed_at: reviewedAt,
    }).eq("id", item.id);
    if (error) {
      setNotice(error.message);
      setBusy("");
      return;
    }
    const { error: eventError } = await supabase.from("verification_events").insert({
      request_id: item.id,
      actor_id: adminId,
      event_type: decision,
      note,
    });
    if (eventError) {
      setNotice("Decision saved, but the audit event could not be recorded. Contact the system administrator.");
    } else {
      setNotice("Verification decision recorded.");
    }
    setRequests((current) => current.filter((request) => request.id !== item.id));
    setBusy("");
  }

  async function reviewSeller(item: SellerItem, decision: "approved" | "rejected") {
    setBusy(item.user_id);
    setNotice("");
    const supabase = createClient();
    if (!supabase) {
      setNotice("Supabase is not configured.");
      setBusy("");
      return;
    }
    const { error } = await supabase.from("seller_profiles").update({ status: decision }).eq("user_id", item.user_id);
    if (error) {
      setNotice(error.message);
      setBusy("");
      return;
    }
    setSellers((current) => current.filter((seller) => seller.user_id !== item.user_id));
    setNotice(decision === "approved" ? "Seller profile approved. It can now appear publicly." : "Seller profile rejected. The seller can edit and resubmit it.");
    setBusy("");
  }

  return (
    <main className="admin-review-page">
      <header className="admin-review-header"><Link className="account-brand" href="/">edu<strong>soko</strong><i>.</i></Link><span><ShieldCheck size={16}/> Admin review workspace</span></header>
      <div className="admin-review-wrap">
        <span className="seller-step-label">EDUSOKO OPERATIONS</span>
        <h1>Trust & verification</h1>
        <p className="admin-review-intro">Review seller profiles and verification requests separately. Record a clear reason for every decision.</p>
        {notice && <p className="admin-review-notice" role="status">{notice}</p>}

        <section className="admin-review-section">
          <div className="admin-review-section-heading"><div><span>SELLER PROFILES</span><h2>Profiles awaiting approval</h2></div><b>{sellers.length}</b></div>
          {sellers.length === 0 ? <p className="admin-review-empty">No seller profiles are waiting for review.</p> : sellers.map((seller) => (
            <article className="admin-review-card" key={seller.user_id}>
              <div className="admin-review-card-top"><div><h3>{seller.display_name}</h3><p>{seller.seller_type.replaceAll("_", " ")} · {seller.public_location}</p></div><span>PROFILE REVIEW</span></div>
              {seller.bio && <p className="admin-review-description">{seller.bio}</p>}
              <div className="admin-review-actions"><button disabled={busy === seller.user_id} onClick={() => reviewSeller(seller, "approved")}><Check size={15}/> Approve profile</button><button className="admin-reject" disabled={busy === seller.user_id} onClick={() => reviewSeller(seller, "rejected")}><X size={15}/> Request changes</button></div>
            </article>
          ))}
        </section>

        <section className="admin-review-section">
          <div className="admin-review-section-heading"><div><span>NATIONAL ID CHECKS</span><h2>Seller identity submissions</h2></div><b>{identityRecords.length}</b></div>
          {identityRecords.length === 0 ? <p className="admin-review-empty">No National ID submissions are waiting for review.</p> : identityRecords.map((item) => (
            <article className="admin-review-card" key={item.user_id}>
              <div className="admin-review-card-top"><div><h3>{item.applicant_name}</h3><p>Kenyan National ID · ending {item.last_four}</p></div><span>{new Date(item.submitted_at).toLocaleDateString()}</span></div>
              <div className="admin-id-reveal">{revealedIds[item.user_id] ? <p>National ID: <strong>{revealedIds[item.user_id]}</strong></p> : <button type="button" onClick={() => revealNationalId(item.user_id)} disabled={busy === item.user_id}>Reveal ID for identity check</button>}</div>
              <label className="admin-review-note">Reviewer note<textarea rows={2} maxLength={500} value={notes[item.user_id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [item.user_id]: event.target.value }))} placeholder="Record the verification method and outcome."/></label>
              <div className="admin-review-actions"><button disabled={busy === item.user_id || !revealedIds[item.user_id]} onClick={() => decideIdentity(item, "approved")}><Check size={15}/> Verify identity</button><button className="admin-reject" disabled={busy === item.user_id} onClick={() => decideIdentity(item, "rejected")}><X size={15}/> Reject</button></div>
            </article>
          ))}
        </section>

        <section className="admin-review-section">
          <div className="admin-review-section-heading"><div><span>VERIFICATION REQUESTS</span><h2>Requests awaiting review</h2></div><b>{requests.length}</b></div>
          {requests.length === 0 ? <p className="admin-review-empty">No verification requests are waiting for review.</p> : requests.map((item) => (
            <article className="admin-review-card" key={item.id}>
              <div className="admin-review-card-top"><div><h3>{item.verification_type.charAt(0).toUpperCase() + item.verification_type.slice(1)} verification</h3><p>{item.applicant_name || "EduSoko member"} · {item.phone || "No phone on profile"}</p></div><span>{new Date(item.submitted_at).toLocaleDateString()}</span></div>
              <p className="admin-review-description">{item.applicant_note}</p>
              <label className="admin-review-note">Reviewer note<textarea rows={2} maxLength={500} value={notes[item.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Record what was checked and the reason for the decision."/></label>
              {item.verification_type === "identity" && <p className="admin-review-warning">Identity documents are not collected in this workflow. Only approve after completing the approved identity check outside this app and recording the method in your note.</p>}
              {item.verification_type === "phone" && <p className="admin-review-warning">This request does not prove phone ownership. Only approve after completing an authorised phone check and recording the method in your note.</p>}
              <div className="admin-review-actions"><button disabled={busy === item.id} onClick={() => reviewRequest(item, "approved")}><Check size={15}/> Approve verification</button><button className="admin-reject" disabled={busy === item.id} onClick={() => reviewRequest(item, "rejected")}><X size={15}/> Reject request</button></div>
            </article>
          ))}
        </section>
        <p className="admin-review-footnote">Admin access is controlled by the private app_admins table. Never grant admin membership through client-side profile settings.</p>
      </div>
    </main>
  );
}
