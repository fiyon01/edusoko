"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {AlertTriangle,ArrowUpRight,CheckCircle2,Clock3,LoaderCircle,Search,ShieldCheck} from "lucide-react";
import {createClient} from "@/lib/supabase/client";
export type AdminIssue={
 id:string;kind:"sale"|"exchange"|"delivery";reference_id:string;title:string;reason:string;details:string;
 buyer_id:string;seller_id:string;buyer_name:string;seller_name:string;raised_by:string|null;raised_by_name:string;
 created_at:string;admin_note:string|null;reviewed_at:string|null;amount_kes?:number|null;tracking_code?:string|null;
 payment_status?:string|null;handover_status?:string|null;status_label:string;link:string;
};
const reasonLabels:Record<string,string>={payment_not_received:"Payment disagreement",item_not_received:"Item not received",item_different:"Item differs from agreement",other:"Other issue"};
const kindLabels={sale:"Sale",exchange:"Exchange",delivery:"Delivery"};
export default function AdminIssuesWorkspace({initialIssues}:{initialIssues:AdminIssue[]}){
 const [issues,setIssues]=useState(initialIssues),[notes,setNotes]=useState<Record<string,string>>({}),[filter,setFilter]=useState("open"),[kind,setKind]=useState("all"),[query,setQuery]=useState(""),[busy,setBusy]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const filtered=useMemo(()=>issues.filter(issue=>(filter==="all"||(filter==="open"?!issue.reviewed_at:!!issue.reviewed_at))&&(kind==="all"||issue.kind===kind)&&(!query.trim()||[issue.title,issue.buyer_name,issue.seller_name,issue.reason,issue.details,issue.tracking_code||""].join(" ").toLowerCase().includes(query.toLowerCase()))),[issues,filter,kind,query]);
 const open=issues.filter(x=>!x.reviewed_at).length;
 async function save(issue:AdminIssue){
  const db=createClient();if(!db){setError("Account services are unavailable.");return;}
  setBusy(issue.id);setError("");setNotice("");const note=notes[issue.id]??issue.admin_note??"";
  const rpc=issue.kind==="sale"?"review_sale_transaction_dispute":issue.kind==="exchange"?"admin_review_exchange_issue":"admin_review_delivery_issue";
  const args=issue.kind==="sale"?{p_transaction_id:issue.reference_id,p_admin_note:note}:issue.kind==="exchange"?{p_handover_id:issue.reference_id,p_admin_note:note}:{p_delivery_request_id:issue.reference_id,p_admin_note:note};
  const {error:e}=await db.rpc(rpc,args);setBusy("");if(e){setError(e.message);return;}
  const reviewedAt=new Date().toISOString();setIssues(current=>current.map(x=>x.id===issue.id?{...x,admin_note:note,reviewed_at:reviewedAt}:x));setNotice("Review note saved. This issue is now marked as reviewed.");
 }
 return <section className="admin-issues-workspace">
  <div className="admin-issues-summary"><article><span>All issues</span><b>{issues.length}</b></article><article><span>Awaiting review</span><b>{open}</b></article><article><span>Reviewed</span><b>{issues.length-open}</b></article></div>
  <div className="admin-issues-toolbar"><div className="admin-issues-tabs" role="group" aria-label="Filter issue status"><button className={filter==="open"?"selected":""} onClick={()=>setFilter("open")}>Needs review <b>{open}</b></button><button className={filter==="reviewed"?"selected":""} onClick={()=>setFilter("reviewed")}>Reviewed</button><button className={filter==="all"?"selected":""} onClick={()=>setFilter("all")}>All issues</button></div><div className="admin-issues-filters"><label><span className="sr-only">Issue type</span><select value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All issue types</option><option value="sale">Sales</option><option value="exchange">Exchanges</option><option value="delivery">Deliveries</option></select></label><label className="admin-issues-search"><Search size={15}/><span className="sr-only">Search issues</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search people, items or details"/></label></div></div>
  {error&&<p className="admin-message-report-error" role="alert">{error}</p>}{notice&&<p className="admin-review-notice" role="status">{notice}</p>}
  {!filtered.length?<div className="admin-issues-empty"><ShieldCheck size={30}/><h2>{issues.length?"No matching issues":"No issues to monitor"}</h2><p>{issues.length?"Try changing your filters or search phrase.":"Buyer and seller transaction issues, exchange disputes and delivery problems will appear here."}</p></div>:<div className="admin-issues-list">{filtered.map(issue=><article className="admin-issue-card" key={issue.id}>
   <div className="admin-issue-card-top"><div className="admin-issue-tags"><span className={"admin-issue-type "+issue.kind}>{kindLabels[issue.kind]}</span><span className={"admin-issue-status "+(issue.reviewed_at?"reviewed":"open")}>{issue.reviewed_at?<CheckCircle2 size={13}/>:<AlertTriangle size={13}/ >}{issue.reviewed_at?"Reviewed":"Needs review"}</span></div><time>{new Date(issue.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></div>
   <div className="admin-issue-title-row"><div><h2>{issue.title}</h2><p>{reasonLabels[issue.reason]||issue.reason||"Delivery issue"}{issue.tracking_code?" · "+issue.tracking_code:""}</p></div><Link href={issue.link} target="_blank">Open record <ArrowUpRight size={14}/></Link></div>
   <div className="admin-issue-parties"><div><small>BUYER</small><b>{issue.buyer_name}</b></div><div><small>SELLER</small><b>{issue.seller_name}</b></div><div><small>RAISED BY</small><b>{issue.raised_by_name}</b></div></div>
   <p className="admin-issue-details">{issue.details||"No additional details were provided."}</p>
   {(issue.amount_kes!=null||issue.payment_status||issue.handover_status)&&<div className="admin-issue-context">{issue.amount_kes!=null&&<span>KSh {Number(issue.amount_kes).toLocaleString("en-KE")}</span>}{issue.payment_status&&<span>Payment: {issue.payment_status.replaceAll("_"," ")}</span>}{issue.handover_status&&<span>Handover: {issue.handover_status.replaceAll("_"," ")}</span>}</div>}
   <label className="admin-issue-note">Internal review note<textarea rows={2} maxLength={1000} value={notes[issue.id]??issue.admin_note??""} onChange={e=>setNotes(v=>({...v,[issue.id]:e.target.value}))} placeholder="Record what was checked, who was contacted and the agreed next step."/></label>
   <div className="admin-issue-footer"><span>{issue.reviewed_at?"Last reviewed "+new Date(issue.reviewed_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"}):"Not yet reviewed"}</span><button disabled={busy===issue.id} onClick={()=>void save(issue)}>{busy===issue.id?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>} {issue.reviewed_at?"Update review":"Save review & mark reviewed"}</button></div>
  </article>)}</div>}
 </section>;
}
