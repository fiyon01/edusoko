"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {Download,RefreshCw,LoaderCircle,Wallet,Truck,Link2,CheckCircle2,Clock3,XCircle} from "lucide-react";
type Summary={connection_collected_kes:number;delivery_collected_kes:number;total_collected_kes:number;connection_paid_count:number;delivery_paid_count:number;paid_count:number;pending_count:number;failed_count:number};
type Payment={id:string;purpose:string;amount_kes:number;currency:string;reference:string;status:string;provider_message:string;created_at:string;paid_at:string|null;payer_id:string;payer_name:string};
type Snapshot={summary:Summary;payments:Payment[]};
const money=(n:number)=>"KSh "+Number(n||0).toLocaleString("en-KE");
export default function AdminFinanceWorkspace({initialData}:{initialData:Snapshot}){
 const [data,setData]=useState(initialData),[from,setFrom]=useState(""),[to,setTo]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(p_from:string|null,p_to:string|null){const db=createClient();if(!db)return;setBusy(true);setError("");const {data:result,error:e}=await db.rpc("admin_platform_financial_overview",{p_from,p_to});setBusy(false);if(e){setError(e.message);return;}setData(result as Snapshot);}
 async function apply(){const p_from=from?new Date(from+"T00:00:00").toISOString():null;const end=to?new Date(to+"T00:00:00"):null;if(end)end.setDate(end.getDate()+1);await load(p_from,end?.toISOString()||null);}
 function exportCsv(){const rows=[["Date","Payer","Purpose","Amount (KES)","Status","Reference"],...data.payments.map(p=>[p.paid_at||p.created_at,p.payer_name,p.purpose,p.amount_kes,p.status,p.reference])];const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="edusoko-platform-payments.csv";a.click();URL.revokeObjectURL(url);}
 const s=data.summary;
 return <div className="admin-finance-workspace">
  <div className="admin-content-intro"><span>PLATFORM REVENUE & COLLECTIONS</span><h1>Payments & finance</h1><p>Verified platform-fee records, including Paystack payments and older confirmed M-Pesa connection fees. Buyer-to-seller product payments are not collected by EduSoko and are excluded.</p></div>
  {error&&<p className="admin-content-alert is-error" role="alert">{error}</p>}
  <section className="admin-finance-filter"><div><b>Payment period</b><small>Totals and activity update together for the selected period.</small></div><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button disabled={busy} onClick={()=>void apply()}>{busy?<LoaderCircle size={15}/>:<RefreshCw size={15}/>} Apply</button><button className="admin-content-secondary" onClick={()=>{setFrom("");setTo("");void load(null,null);}}>All time</button></section>
  <section className="admin-finance-total"><span><Wallet size={18}/> TOTAL VERIFIED PLATFORM COLLECTIONS</span><strong>{money(s.total_collected_kes)}</strong><small>{s.paid_count.toLocaleString("en-KE")} successful payments · not a profit figure</small></section>
  <div className="admin-finance-metrics">
   <article><span><Link2 size={17}/> Connection unlocks</span><b>{money(s.connection_collected_kes)}</b><small>{s.connection_paid_count} successful payments · KSh 50 fee</small></article>
   <article><span><Truck size={17}/> Delivery fees collected</span><b>{money(s.delivery_collected_kes)}</b><small>{s.delivery_paid_count} successful buyer payments · not automatically profit</small></article>
   <article><span><Clock3 size={17}/> Pending</span><b>{s.pending_count.toLocaleString("en-KE")}</b><small>Awaiting provider confirmation</small></article>
   <article><span><XCircle size={17}/> Failed</span><b>{s.failed_count.toLocaleString("en-KE")}</b><small>Unsuccessful payment attempts</small></article>
  </div>
  <section className="admin-finance-ledger"><div className="admin-finance-ledger-heading"><div><span>PAYMENT LEDGER</span><h2>Recent platform payments</h2><p>Showing up to 500 records in the selected period.</p></div><button onClick={exportCsv}><Download size={15}/> Export CSV</button></div>
   {data.payments.length?<div className="admin-finance-table-wrap"><table><thead><tr><th>Payment</th><th>Payer</th><th>Amount</th><th>Status</th><th>Reference</th><th>Date</th></tr></thead><tbody>{data.payments.map(p=><tr key={p.id}><td><b>{p.purpose==="connection_fee"?"Connection unlock":"Delivery fee"}</b><small>{p.purpose.replaceAll("_"," ")}</small></td><td>{p.payer_name}</td><td><b>{money(p.amount_kes)}</b></td><td><span className={"admin-finance-status status-"+p.status}>{p.status==="paid"?<CheckCircle2 size={13}/>:p.status==="failed"?<XCircle size={13}/>:<Clock3 size={13}/>} {p.status}</span></td><td><code>{p.reference}</code></td><td>{new Date(p.paid_at||p.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</td></tr>)}</tbody></table></div>:<div className="admin-content-empty">No platform payment records in this period.</div>}
  </section>
  <p className="admin-finance-note">Only successful, server-verified Paystack payments count as collected. Pending and failed attempts are shown separately. This ledger does not include product prices paid directly to sellers.</p>
 </div>;
}
