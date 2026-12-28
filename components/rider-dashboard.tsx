"use client";
import { useState } from "react";
import Link from "next/link";
import { Bike, CheckCircle2, LoaderCircle, MapPin, PackageCheck, TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import SignOutButton from "@/components/sign-out-button";

type Location={location_type:string;address_label:string;landmark:string;latitude:number|null;longitude:number|null};
type Event={id:string;status:string;note:string;created_at:string};
type Delivery={id:string;transaction_id:string;status:string;tracking_code:string|null;created_at:string;rider_name:string|null;rider_vehicle:string|null;delivery_issue_note:string|null;locations:Location[];events:Event[]};

function mapLink(location:Location){return location.latitude==null||location.longitude==null?null:"https://www.openstreetmap.org/?mlat="+location.latitude+"&mlon="+location.longitude+"#map=16/"+location.latitude+"/"+location.longitude;}
export default function RiderDashboard({name,status,initialRows}:{name:string;status:string;initialRows:Delivery[]}) {
 const [rows,setRows]=useState(initialRows),[busy,setBusy]=useState(""),[note,setNote]=useState<Record<string,string>>({}),[issueOpen,setIssueOpen]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function update(row:Delivery,next:string){
  const db=createClient();if(!db){setError("Account services are unavailable.");return;}
  setBusy(row.id);setError("");setNotice("");
  const {error:e}=await db.rpc("rider_update_delivery_status",{p_delivery_request_id:row.id,p_status:next,p_note:note[row.id]||""});
  setBusy("");if(e){setError(e.message);return;}
  setRows(v=>v.map(x=>x.id===row.id?{...x,status:next,delivery_issue_note:next==="issue"?(note[row.id]||""):x.delivery_issue_note}:x));
  setNotice("Delivery update saved. The buyer and seller have been notified.");setIssueOpen("");
 }
 const active=rows.filter(x=>!["delivered","cancelled"].includes(x.status));
 const completed=rows.filter(x=>["delivered","cancelled"].includes(x.status));
 return <main className="rider-dashboard-page">
  <header className="rider-topbar"><div className="rider-topbar-brand"><span><Bike size={20}/></span><div><b>EduSoko Delivery</b><small>Rider workspace</small></div></div><div className="rider-topbar-actions"><Link href="/">Marketplace</Link><SignOutButton redirectTo="/rider/login"/></div></header>
  <div className="rider-dashboard-main">
   <div className="rider-dashboard-heading"><div><span>YOUR DELIVERY WORKSPACE</span><h1>Hello, {name.split(" ")[0]}.</h1><p>Only packages assigned to your rider account appear here.</p></div><span className={"rider-status-chip "+status}>{status==="active"?"Approved rider":status==="pending"?"Awaiting approval":"Account suspended"}</span></div>
   {status==="pending"?<div className="rider-dashboard-message">Your registration is complete. EduSoko operations will review and activate your rider account before assigning packages.</div>:status==="suspended"?<div className="rider-dashboard-error">Your rider access is suspended. Please contact EduSoko operations.</div>:<>
    <section className="rider-metrics"><article className="rider-metric"><span>Active deliveries</span><b>{active.length}</b></article><article className="rider-metric"><span>Completed packages</span><b>{rows.filter(x=>x.status==="delivered").length}</b></article><article className="rider-metric"><span>Assigned packages</span><b>{rows.length}</b></article></section>
    {error&&<p className="rider-dashboard-error" role="alert">{error}</p>}{notice&&<p className="rider-dashboard-message" role="status">{notice}</p>}
    <section className="rider-delivery-list"><div className="rider-dashboard-heading"><div><span>YOUR ASSIGNMENTS</span><h1 style={{fontSize:22}}>Package queue</h1></div></div>
    {!active.length&&<div className="rider-empty"><PackageCheck size={28}/><h2>No active packages</h2><p>When EduSoko assigns a delivery to you, its route and package details will appear here.</p></div>}
    {active.map(row=>{const pickup=row.locations.find(x=>x.location_type==="pickup"),drop=row.locations.find(x=>x.location_type==="dropoff");const next=row.status==="rider_assigned"?"picked_up":row.status==="picked_up"?"in_transit":row.status==="in_transit"?"delivered":"";return <article className="rider-delivery-card" key={row.id}>
      <div className="rider-delivery-card-head"><div><h2>Package delivery</h2><p>Assigned {new Date(row.created_at).toLocaleDateString("en-KE",{dateStyle:"medium"})} · {row.status.replaceAll("_"," ")}</p></div><span className="rider-delivery-code">{row.tracking_code||"EDUSOKO"}</span></div>
      <div className="rider-route"><div><span><MapPin size={12}/> PICKUP</span><b>{pickup?.address_label||"Pickup location pending"}</b>{pickup?.landmark&&<small>Near {pickup.landmark}</small>}{pickup&&mapLink(pickup)&&<a href={mapLink(pickup)!} target="_blank" rel="noreferrer">Open pickup map ↗</a>}</div><div><span><MapPin size={12}/> DROP-OFF</span><b>{drop?.address_label||"Drop-off location pending"}</b>{drop?.landmark&&<small>Near {drop.landmark}</small>}{drop&&mapLink(drop)&&<a href={mapLink(drop)!} target="_blank" rel="noreferrer">Open destination map ↗</a>}</div></div>
      {row.delivery_issue_note&&<p className="rider-dashboard-error">{row.delivery_issue_note}</p>}
      <div className="rider-delivery-actions">{next&&<button disabled={busy===row.id} onClick={()=>void update(row,next)}>{busy===row.id?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>}{next==="picked_up"?"Confirm package collected":next==="in_transit"?"Start delivery":"Mark delivered"}</button>}<button className="secondary" disabled={busy===row.id} onClick={()=>setIssueOpen(issueOpen===row.id?"":row.id)}><TriangleAlert size={14}/> Report an issue</button></div>
      {issueOpen===row.id&&<div className="rider-issue-form"><textarea value={note[row.id]||""} onChange={e=>setNote(v=>({...v,[row.id]:e.target.value}))} maxLength={500} placeholder="Describe the issue so EduSoko operations can help."/><button disabled={busy===row.id||!(note[row.id]||"").trim()} onClick={()=>void update(row,"issue")}>Send issue report</button></div>}
      {row.events.length>0&&<details><summary>Package activity ({row.events.length})</summary><ol>{row.events.map(event=><li key={event.id}>{event.status.replaceAll("_"," ")} · {new Date(event.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}{event.note&&" — "+event.note}</li>)}</ol></details>}
    </article>;})}
    </section>
    {completed.length>0&&<section className="rider-delivery-list" style={{marginTop:28}}><div className="rider-dashboard-heading"><div><span>HISTORY</span><h1 style={{fontSize:22}}>Completed deliveries</h1></div></div>{completed.map(row=><article className="rider-delivery-card" key={row.id}><div className="rider-delivery-card-head"><div><h2>{row.tracking_code||"Package delivery"}</h2><p>{row.status==="delivered"?"Delivered":"Cancelled"}</p></div><CheckCircle2 size={20}/></div></article>)}</section>}
   </>}
  </div>
 </main>;
}
