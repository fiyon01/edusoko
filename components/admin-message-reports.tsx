"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Report={id:string;conversation_id:string;reporter_id:string;reported_user_id:string;message_id:string|null;reason:string;details:string;status:string;admin_note:string|null;created_at:string;reviewed_at:string|null;reporter_name:string;reported_name:string};
const reasonLabels:Record<string,string>={harassment:"Harassment or abusive behaviour",scam_or_fraud:"Scam or suspected fraud",asking_for_payment_outside_agreement:"Pressure to pay or unexpected payment request",spam:"Spam or unwanted messages",unsafe_or_prohibited_item:"Unsafe or prohibited item",sharing_sensitive_information:"Sharing private or sensitive information",other:"Something else"};
export default function AdminMessageReports({initialReports}:{initialReports:Report[]}){
 const [reports,setReports]=useState(initialReports),[notes,setNotes]=useState<Record<string,string>>({}),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState("");
 async function update(report:Report,status:"reviewing"|"actioned"|"dismissed"){
  const supabase=createClient();if(!supabase)return;setBusy(report.id);setError("");
  const {error:rpcError}=await supabase.rpc("review_conversation_report",{p_report_id:report.id,p_status:status,p_admin_note:notes[report.id]||""});
  setBusy(null);if(rpcError){setError(rpcError.message);return;}
  setReports(current=>current.map(item=>item.id===report.id?{...item,status,admin_note:notes[report.id]||item.admin_note,reviewed_at:new Date().toISOString()}:item));
 }
 const open=reports.filter(r=>r.status==="open").length;
 return <section className="admin-message-reports"><div className="admin-message-report-summary"><div><b>{reports.length}</b><span>Total reports</span></div><div><b>{open}</b><span>Awaiting review</span></div><div><b>{reports.filter(r=>r.status==="actioned").length}</b><span>Actioned</span></div></div>
 {error&&<p className="admin-message-report-error" role="alert">{error}</p>}
 {!reports.length?<div className="admin-message-reports-empty"><ShieldCheck size={26}/><h2>No reports to review</h2><p>New member safety reports will appear here.</p></div>:<div className="admin-message-report-list">{reports.map(report=><article className="admin-message-report-card" key={report.id}><div className="admin-message-report-top"><span className={"admin-message-report-status status-"+report.status}>{report.status==="open"?<AlertTriangle size={13}/>:report.status==="actioned"?<CheckCircle2 size={13}/>:<Clock3 size={13}/>} {report.status.replace("_"," ")}</span><time>{new Date(report.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></div><h2>{reasonLabels[report.reason]||report.reason}</h2><div className="admin-message-report-parties"><div><small>Reported by</small><b>{report.reporter_name}</b></div><div><small>Reported member</small><b>{report.reported_name}</b></div></div><p className="admin-message-report-details">{report.details||"No additional details provided."}</p><label>Internal moderation note<textarea value={notes[report.id]??report.admin_note??""} onChange={e=>setNotes(current=>({...current,[report.id]:e.target.value}))} maxLength={1000} rows={2} placeholder="Record the review and action taken."/></label><div className="admin-message-report-actions"><button disabled={busy===report.id} onClick={()=>void update(report,"reviewing")}>{busy===report.id?<LoaderCircle size={14}/>:null} Mark reviewing</button><button disabled={busy===report.id} onClick={()=>void update(report,"dismissed")}>Dismiss</button><button disabled={busy===report.id} onClick={()=>void update(report,"actioned")}>Mark actioned</button></div></article>)}</div>}
 </section>;
}
