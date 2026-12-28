"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {CheckCircle2,Clock3,ExternalLink,MapPin,Package,Phone,RefreshCw,Truck} from "lucide-react";
import {createClient} from "@/lib/supabase/client";

type Event={id:string;status:string;note:string;created_at:string};
type Location={location_type:"pickup"|"dropoff";address_label:string;landmark:string;latitude:number|null;longitude:number|null};
type Delivery={id:string;transaction_id:string;status:string;quote_kes:number|null;quote_payer:string;quote_note:string;created_at:string;rider_name:string|null;rider_phone:string|null;rider_vehicle:string|null;tracking_code:string|null;buyer_received_at:string|null;delivery_issue_note:string|null;title:string;image:string|null;amount:number;locations:Location[];events:Event[]};
const labels:Record<string,string>={requested:"Request sent",awaiting_quote:"Preparing delivery quote",quote_offered:"Quote awaiting acceptance",ready_for_assignment:"Finding your rider",rider_assigned:"Rider assigned",picked_up:"Package collected",in_transit:"On the way",delivered:"Delivered",issue:"Needs attention",cancelled:"Cancelled",quote_declined:"Quote declined"};
const steps=["ready_for_assignment","rider_assigned","picked_up","in_transit","delivered"];
function mapUrl(location:Location){return location.latitude==null||location.longitude==null?null:"https://www.openstreetmap.org/?mlat="+location.latitude+"&mlon="+location.longitude+"#map=16/"+location.latitude+"/"+location.longitude;}
function date(value:string){return new Date(value).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"});}
export default function BuyerDeliveries({initialRows,userId}:{initialRows:Delivery[];userId:string}){
 const [rows,setRows]=useState(initialRows),[busy,setBusy]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const router=useRouter();
 useEffect(()=>{const db=createClient();if(!db)return;const channel=db.channel("buyer-deliveries-"+userId).on("postgres_changes",{event:"UPDATE",schema:"public",table:"delivery_requests",filter:"buyer_id=eq."+userId},()=>router.refresh()).on("postgres_changes",{event:"INSERT",schema:"public",table:"delivery_tracking_events"},payload=>{const event=payload.new as {delivery_request_id?:string};if(rows.some(row=>row.id===event.delivery_request_id))router.refresh();}).subscribe();return()=>{void db.removeChannel(channel);};},[userId,router,rows]);
 async function confirmReceived(id:string){const db=createClient();if(!db){setError("Account services are unavailable.");return;}setBusy(id);setError("");setNotice("");const {error:e}=await db.rpc("confirm_delivery_received",{p_delivery_request_id:id});setBusy("");if(e){setError(e.message);return;}setRows(v=>v.map(row=>row.id===id?{...row,buyer_received_at:new Date().toISOString()}:row));setNotice("You confirmed that the package was received.");router.refresh();}
 const active=rows.filter(row=>!["delivered","cancelled","quote_declined"].includes(row.status));
 const history=rows.filter(row=>["delivered","cancelled","quote_declined"].includes(row.status));
 function card(row:Delivery){const pickup=row.locations.find(x=>x.location_type==="pickup"),drop=row.locations.find(x=>x.location_type==="dropoff"),stage=steps.indexOf(row.status),hasTracking=steps.includes(row.status);
 return <article className="buyer-delivery-card" key={row.id}>
  <div className="buyer-delivery-card-top"><div className="buyer-delivery-item">{row.image?<img src={row.image} alt=""/>:<span><Package size={21}/></span>}<div><b>{row.title||"School essential"}</b><small>Ordered {date(row.created_at)}</small></div></div><span className={"buyer-delivery-status status-"+row.status}>{labels[row.status]||row.status.replaceAll("_"," ")}</span></div>
  <div className="buyer-delivery-code-row">{row.tracking_code?<><span>TRACKING CODE</span><strong>{row.tracking_code}</strong></>:<span>Tracking code appears after a rider is assigned.</span>}<Link href={"/account/transactions/"+row.transaction_id}>Transaction details ↗</Link></div>
  {hasTracking&&<div className="buyer-delivery-progress" aria-label="Package progress">{steps.map((step,i)=><div key={step} className={i<=stage?"is-complete":""}><i>{i<stage?<CheckCircle2 size={12}/>:i+1}</i><span>{labels[step]}</span></div>)}</div>}
  {row.status==="issue"&&<div className="buyer-delivery-alert"><b>Delivery needs attention</b><p>{row.delivery_issue_note||"EduSoko operations is reviewing an issue with this delivery. We will update this page when there is progress."}</p></div>}
  {row.status==="ready_for_assignment"&&<p className="buyer-delivery-waiting"><Clock3 size={15}/> Both parties accepted the quote. EduSoko is coordinating an approved rider manually.</p>}
  {row.status==="requested"&&<p className="buyer-delivery-waiting"><Clock3 size={15}/> Waiting for the seller to confirm the pickup point.</p>}
  {row.status==="awaiting_quote"&&<p className="buyer-delivery-waiting"><Clock3 size={15}/> Pickup and destination are saved. EduSoko is preparing your delivery quote.</p>}
  {row.status==="quote_offered"&&<div className="buyer-delivery-quote"><span>DELIVERY QUOTE</span><strong>KSh {Number(row.quote_kes||0).toLocaleString("en-KE")}</strong><small>{row.quote_payer==="seller"?"Seller pays":"Buyer pays"} · {row.quote_note}</small><Link href={"/account/transactions/"+row.transaction_id}>Review and respond to quote</Link></div>}
  {row.rider_name&&<div className="buyer-delivery-rider"><div><span>YOUR RIDER</span><b>{row.rider_name}</b>{row.rider_vehicle&&<small>{row.rider_vehicle}</small>}</div>{row.rider_phone&&<a href={"tel:"+row.rider_phone}><Phone size={15}/> Call rider</a>}</div>}
  <div className="buyer-delivery-route">{[["PICKUP",pickup],["DELIVERY ADDRESS",drop]].map(([label,loc])=>{const point=loc as Location|undefined;return <div key={label as string}><span><MapPin size={14}/>{label as string}</span><b>{point?.address_label||"Location pending"}</b>{point?.landmark&&<small>{point.landmark}</small>}{point&&mapUrl(point)&&<a href={mapUrl(point)!} target="_blank" rel="noreferrer">Open map <ExternalLink size={12}/></a>}</div>;})}</div>
  {row.events.length>0&&<details className="buyer-delivery-history"><summary>Delivery updates ({row.events.length})</summary><ol>{row.events.map(event=><li key={event.id}><i/><div><b>{labels[event.status]||event.status.replaceAll("_"," ")}</b>{event.note&&<p>{event.note}</p>}<time>{date(event.created_at)}</time></div></li>)}</ol></details>}
  {row.status==="delivered"&&<div className="buyer-delivery-confirm">{row.buyer_received_at?<p><CheckCircle2 size={16}/> You confirmed receipt on {date(row.buyer_received_at)}.</p>:<><p>The rider has marked this package delivered. Please confirm once you have received it.</p><button type="button" disabled={busy===row.id} onClick={()=>void confirmReceived(row.id)}>{busy===row.id?<RefreshCw size={15}/>:<CheckCircle2 size={15}/>} Confirm package received</button></>}</div>}
  <div className="buyer-delivery-card-footer"><span>Item payment is paid directly to the seller. Delivery fee is separate.</span><Link href={"/account/transactions/"+row.transaction_id}>View transaction</Link></div>
 </article>;}
 return <section className="buyer-deliveries">
  {error&&<p className="buyer-delivery-error" role="alert">{error}</p>}{notice&&<p className="buyer-delivery-notice" role="status">{notice}</p>}
  <div className="buyer-deliveries-section-heading"><div><span>IN PROGRESS</span><h2>Your packages</h2></div><b>{active.length}</b></div>
  {active.length?active.map(card):<div className="buyer-deliveries-empty"><span><Truck size={25}/></span><h3>No packages on the way</h3><p>When you request motorcycle delivery and a request is accepted, your package will appear here.</p><Link href="/account/transactions">View your transactions</Link></div>}
  {history.length>0&&<details className="buyer-delivery-completed"><summary>Past deliveries ({history.length})</summary><div>{history.map(card)}</div></details>}
 </section>;
}
