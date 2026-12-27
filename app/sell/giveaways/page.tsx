import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Gift, HeartHandshake, Inbox } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import GiveawayRequestActions from "@/components/giveaway-request-actions";
import NotificationCenter from "@/components/notification-center";

export const metadata:Metadata={title:"Giveaway requests | EduSoko"};
type GiveawayRow={id:string;message:string;status:string;created_at:string;listing_id:string;requester_id:string;giver_confirmed_at:string|null;recipient_confirmed_at:string|null;listings:{title:string}|{title:string}[]};
const statusLabel:Record<string,string>={pending:"Needs your decision",selected:"Recipient selected",declined:"Not selected",cancelled:"Cancelled",completed:"Handover complete",expired:"Expired"};
export default async function SellerGiveawaysPage(){
 const supabase=await createClient();
 if(!supabase)return <main className="account-page"><div className="account-card"><h1>Giveaway requests</h1><p>Connect Supabase to manage requests.</p></div></main>;
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/sell/giveaways");
 const {data,error}=await supabase.from("giveaway_requests").select("id,message,status,created_at,listing_id,requester_id,giver_confirmed_at,recipient_confirmed_at,listings!inner(title,seller_id)").eq("listings.seller_id",user.id).order("created_at",{ascending:false}).limit(100);
 const rows=(data||[]) as unknown as GiveawayRow[];
 const requesterIds=[...new Set(rows.map(row=>row.requester_id))];
 const {data:profiles}=requesterIds.length?await supabase.from("profiles").select("id,full_name").in("id",requesterIds):{data:[] as {id:string;full_name:string|null}[]};
 const names=new Map((profiles||[]).map(profile=>[profile.id,profile.full_name||"EduSoko member"]));
 const pending=rows.filter(row=>row.status==="pending").length;
 return <main className="seller-dashboard"><header className="seller-dashboard-header"><Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link><div className="listing-detail-header-actions"><NotificationCenter userId={user.id}/><Link href="/account" className="seller-back-link"><ArrowLeft size={16}/> Dashboard</Link></div></header>
 <div className="seller-dashboard-main"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">GIVING BACK TO THE LEARNING COMMUNITY</span><h1>Giveaway requests</h1><p>Review requests for your free items, choose a recipient and confirm the handover.</p></div><Link href="/sell/new" className="seller-dashboard-primary"><Gift size={17}/> Create a giveaway</Link></div>
 <div className="giveaway-workspace-summary"><div><b>{pending}</b><span>Requests to review</span></div><div><b>{rows.filter(r=>r.status==="selected").length}</b><span>Awaiting handover</span></div><div><b>{rows.filter(r=>r.status==="completed").length}</b><span>Completed</span></div></div>
 {error?<section className="seller-dashboard-card"><p>We couldn’t load giveaway requests. Refresh the page to try again.</p></section>:rows.length===0?<section className="seller-dashboard-card"><div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><HeartHandshake size={24}/></div><h3>No requests yet</h3><p>When someone requests one of your free items, you’ll find their request here. You choose the recipient; requests are not awarded automatically.</p><Link href="/sell/new" className="seller-dashboard-secondary">List something for free <Gift size={15}/></Link></div></section>:<div className="giveaway-request-list">{rows.map(row=>{const listing=Array.isArray(row.listings)?row.listings[0]:row.listings;return <article className="giveaway-request-card" key={row.id}><div className="giveaway-request-top"><div><small>GIVEAWAY ITEM</small><h2>{listing?.title||"Your giveaway"}</h2></div><span className={`giveaway-request-status status-${row.status}`}>{statusLabel[row.status]||row.status}</span></div><div className="giveaway-request-person"><span className="giveaway-avatar">{(names.get(row.requester_id)||"E").slice(0,1).toUpperCase()}</span><div><b>{names.get(row.requester_id)||"EduSoko member"}</b><small>Requested {new Date(row.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</small></div></div>{row.message&&<blockquote>{row.message}</blockquote>}<GiveawayRequestActions requestId={row.id} status={row.status} role="giver" giverConfirmedAt={row.giver_confirmed_at} recipientConfirmedAt={row.recipient_confirmed_at}/></article>;})}</div>}
 <p className="giveaway-safety-note"><Inbox size={16}/> Keep arrangements in EduSoko. Agree on a safe public collection point. A giveaway must remain free; do not request a deposit or compulsory purchase.</p>
 </div></main>;
}
