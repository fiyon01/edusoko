import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Gift, HeartHandshake } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import GiveawayRequestActions from "@/components/giveaway-request-actions";
import NotificationCenter from "@/components/notification-center";
import BrandLogo from "@/components/brand-logo";
export const metadata={title:"My giveaway requests | EduSoko"};
type RequestRow={id:string;status:string;message:string;created_at:string;giver_confirmed_at:string|null;recipient_confirmed_at:string|null;listings:{id:string;title:string;item_location:string}|{id:string;title:string;item_location:string}[]};
const labels:Record<string,string>={pending:"Waiting for giver",selected:"You were selected",declined:"Not selected",cancelled:"Cancelled",completed:"Handover complete",expired:"Request expired"};
export default async function MyGiveawayRequestsPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/giveaways");
 const {data,error}=await supabase.from("giveaway_requests").select("id,status,message,created_at,giver_confirmed_at,recipient_confirmed_at,listings!inner(id,title,item_location)").eq("requester_id",user.id).order("created_at",{ascending:false}).limit(100);
 const rows=(data||[]) as unknown as RequestRow[];
 return <main className="seller-dashboard"><header className="seller-dashboard-header"><BrandLogo/><div className="listing-detail-header-actions"><NotificationCenter userId={user.id}/><Link href="/account" className="seller-back-link"><ArrowLeft size={16}/> Dashboard</Link></div></header><div className="seller-dashboard-main"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR REQUESTS</span><h1>My giveaway requests</h1><p>Track the free items you have requested and confirm collection when you receive one.</p></div><Link href="/search" className="seller-dashboard-primary"><Gift size={17}/> Find more items</Link></div>
 {error?<section className="seller-dashboard-card"><p>We couldn’t load your requests. Please refresh.</p></section>:rows.length===0?<section className="seller-dashboard-card"><div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><HeartHandshake size={24}/></div><h3>You haven’t requested a giveaway</h3><p>When you find a free school item you need, send the giver a request. They choose the recipient.</p><Link href="/search" className="seller-dashboard-secondary">Explore school essentials</Link></div></section>:<div className="giveaway-request-list">{rows.map(row=>{const item=Array.isArray(row.listings)?row.listings[0]:row.listings;return <article className="giveaway-request-card" key={row.id}><div className="giveaway-request-top"><div><small>GIVEAWAY REQUEST</small><h2>{item?.title||"Free item"}</h2></div><span className={`giveaway-request-status status-${row.status}`}>{labels[row.status]||row.status}</span></div><p className="giveaway-request-location">{item?.item_location||"Collection location to be agreed"}</p><small className="giveaway-request-date">Requested {new Date(row.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</small>{row.status==="selected"&&<p className="giveaway-recipient-next-step">You have been selected. Arrange a safe collection with the giver, then confirm only after you receive the item.</p>}<GiveawayRequestActions requestId={row.id} status={row.status} role="recipient" giverConfirmedAt={row.giver_confirmed_at} recipientConfirmedAt={row.recipient_confirmed_at}/></article>;})}</div>}
 </div></main>;
}
