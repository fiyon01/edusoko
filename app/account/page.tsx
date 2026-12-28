import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bell, CheckCircle2, CircleAlert, Clock3, Gift, Handshake, MessageCircle, Plus, ReceiptText, ShieldCheck, Store, UserRound, WalletCards } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import ShareSellerPageButton from "@/components/share-seller-page-button";
import MarketplaceSearch from "@/components/marketplace-search";
import BuyerRecommendations from "@/components/buyer-recommendations";
import { rankRecommendedProducts } from "@/lib/recommendations";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My EduSoko account" };

type Activity={id:string;title:string;body:string;href:string;read_at:string|null;created_at:string};
export default async function AccountPage(){
 const supabase=await createClient();
 if(!supabase)return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/account");
 const [{data:profile},{data:seller},{data:salesSummaryRows},{count:giveawayRequestCount},{data:activity},{data:buyerConversationRows},{count:buyerPurchaseCount},{count:buyerGiveawayCount}]=await Promise.all([
  supabase.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
  supabase.from("seller_profiles").select("display_name,seller_type,public_location,status,bio,pickup_available,delivery_available,public_slug,store_enabled,store_name").eq("user_id",user.id).maybeSingle(),
  supabase.rpc("seller_sales_summary"),
  supabase.from("giveaway_requests").select("id,listings!inner(seller_id)",{count:"exact",head:true}).eq("status","pending").eq("listings.seller_id",user.id),
  supabase.from("notifications").select("id,title,body,href,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(5),
  supabase.from("conversations").select("id,buyer_last_read_at,last_message_at,last_message_sender_id").eq("buyer_id",user.id),
  supabase.from("marketplace_transactions").select("id",{count:"exact",head:true}).eq("buyer_id",user.id),
  supabase.from("giveaway_requests").select("id",{count:"exact",head:true}).eq("requester_id",user.id)
 ]);
 const salesSummary=(salesSummaryRows||[])[0] as {confirmed_sales_total:number;confirmed_sales_count:number;awaiting_payment_count:number;awaiting_handover_count:number;completed_sales_count:number}|undefined;
 const buyerUnreadMessages=(buyerConversationRows||[]).filter(c=>c.last_message_at&&c.last_message_sender_id!==user.id&&(!c.buyer_last_read_at||new Date(c.last_message_at)>new Date(c.buyer_last_read_at))).length;
 let recommendedProducts: ReturnType<typeof rankRecommendedProducts> = [];
 let hasPersonalSignals = false;
 if (!seller) {
  const [{data:signals},{data:candidates}] = await Promise.all([
   supabase.from("listing_interactions").select("category,item_variant,listing_type,item_location,event_type,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(80),
   supabase.from("listings").select("id,title,category,condition,listing_type,price_kes,item_location,image_urls,item_variant,brand,created_at,seller_id").eq("status","active").neq("seller_id",user.id).order("created_at",{ascending:false}).limit(100)
  ]);
  hasPersonalSignals = Boolean(signals?.length);
  recommendedProducts = rankRecommendedProducts(candidates||[],signals||[],6);
 }
 const name=profile?.full_name||user.user_metadata?.full_name||user.email?.split("@")[0]||"there";
 const isSeller=Boolean(seller),sellerStatus=seller?.status||"not_started";
 const checks=[Boolean(seller?.display_name),Boolean(seller?.public_location),Boolean(seller?.bio&&seller.bio.trim().length>=30),seller?.pickup_available===true||seller?.delivery_available===true,Boolean(user.email_confirmed_at)];
 const profileScore=Math.round(checks.filter(Boolean).length/checks.length*100);
 const missing=["Add a display name","Add your collection location","Write a short introduction","Choose pickup or delivery","Confirm your email"];
 const nextStep=missing[checks.findIndex(done=>!done)]||"Your seller profile is ready";
 const rows=(activity||[]) as Activity[];
 return <main className="seller-dashboard">
  <SellerWorkspaceNav userId={user.id} isSeller={isSeller} active="overview"/>
  <div className="seller-dashboard-main seller-overview-main">
   <div className="seller-overview-heading"><div><span className="seller-dashboard-eyebrow">YOUR EDU SOKO WORKSPACE</span><h1>Good to see you, {name.split(" ")[0]}.</h1><p>Your activity, decisions and next steps — all in one place.</p></div><div className="seller-overview-heading-actions">{!isSeller&&<><Link href="/account/messages" className="buyer-header-action"><MessageCircle size={15}/> Messages</Link><Link href="/account/notifications" className="buyer-header-action"><Bell size={15}/> Updates</Link></>}{isSeller&&seller?.public_slug&&<ShareSellerPageButton slug={seller.public_slug} storeEnabled={Boolean(seller.store_enabled)} />}{isSeller&&<span className={sellerStatus==="suspended"?"seller-status-chip is-warning":"seller-status-chip"}><i/>{sellerStatus==="suspended"?"Account restricted":sellerStatus==="approved"?"Ready to sell":"Profile in progress"}</span>}</div></div>
   {!isSeller?<>
    <section className="buyer-dashboard-discovery"><div className="buyer-discovery-heading"><div><span className="seller-dashboard-eyebrow">DISCOVER YOUR NEXT FIND</span><h2>What are you looking for?</h2><p>Search listings across school essentials from people and suppliers in Kenya.</p></div><Link href="/search">Browse everything <ArrowRight size={14}/></Link></div><MarketplaceSearch className="buyer-dashboard-search" placeholder="Search textbooks, calculators, uniforms…" buttonLabel="Search"/></section>
    <BuyerRecommendations products={recommendedProducts} personalised={hasPersonalSignals}/>
    <section className="buyer-welcome-panel"><div><span className="seller-dashboard-eyebrow">YOUR BUYER WORKSPACE</span><h2>Find what you need for learning.</h2><p>Keep track of your conversations, purchases and giveaway requests in one simple place.</p><div className="buyer-welcome-actions"><Link href="/search" className="seller-dashboard-primary">Explore school items <ArrowRight size={16}/></Link><Link href="/account/giveaways" className="buyer-secondary-action">My giveaway requests</Link><Link href="/sell/onboarding" className="buyer-secondary-action">Start selling</Link></div></div><div className="buyer-welcome-art"><Store size={42}/><span>Buy thoughtfully.<br/>Learn confidently.</span></div></section>
    <section className="buyer-metrics-grid" aria-label="Buyer activity">
     <Link href="/account/messages" className="buyer-metric-card"><span><Bell size={16}/> Conversations</span><b>{buyerConversationRows?.length||0}</b><small>{buyerUnreadMessages>0?buyerUnreadMessages+" unread · ":""}Chats with sellers</small></Link>
     <Link href="/account/transactions" className="buyer-metric-card"><span><WalletCards size={16}/> Purchases</span><b>{buyerPurchaseCount}</b><small>Sale records where you are the buyer</small></Link>
     <Link href="/account/giveaways" className="buyer-metric-card"><span><Gift size={16}/> Giveaway requests</span><b>{buyerGiveawayCount}</b><small>Free items you have requested</small></Link>
    </section>
    <div className="buyer-dashboard-columns">
     <section className="seller-dashboard-card buyer-next-steps"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">GETTING STARTED</span><h2>Make the most of EduSoko</h2></div></div>
      <Link href="/search" className="buyer-task-row"><span className="buyer-task-icon"><Store size={18}/></span><span><b>Find school essentials</b><small>Search textbooks, uniforms, calculators and more.</small></span><ArrowRight size={16}/></Link>
      <Link href="/account/messages" className="buyer-task-row"><span className="buyer-task-icon"><MessageCircle size={18}/></span><span><b>Talk to a seller</b><small>Ask about condition, availability and collection.</small></span><ArrowRight size={16}/></Link>
      <Link href="/account/transactions" className="buyer-task-row"><span className="buyer-task-icon"><ReceiptText size={18}/></span><span><b>Track a purchase</b><small>Review payment and handover steps.</small></span><ArrowRight size={16}/></Link>
      <Link href="/account/settings" className="buyer-task-row"><span className="buyer-task-icon"><UserRound size={18}/></span><span><b>Manage your account</b><small>Update your name, email preferences and security.</small></span><ArrowRight size={16}/></Link>
     </section>
     <aside className="seller-dashboard-card buyer-recent-activity"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">RECENT UPDATES</span><h2>Your activity</h2></div><Link href="/account/notifications">See all <ArrowRight size={14}/></Link></div>
      {rows.length===0?<div className="seller-activity-empty"><span><Bell size={20}/></span><div><b>Nothing new yet</b><p>Your messages, requests and account updates will appear here.</p></div></div>:<div className="seller-activity-list">{rows.map(item=><Link href={item.href||"/account/notifications"} key={item.id} className={item.read_at?"":"is-unread"}><span className="seller-activity-dot"/><span className="seller-activity-copy"><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></span><ArrowRight size={15}/></Link>)}</div>}
     </aside>
    </div>
    <section className="buyer-dashboard-tools" aria-label="Account shortcuts"><div className="buyer-tools-heading"><div><span className="seller-dashboard-eyebrow">YOUR ACCOUNT, YOUR WAY</span><h2>Everything in its place.</h2><p>Stay connected and keep your EduSoko activity organised.</p></div><Link href="/account/settings">Manage settings <ArrowRight size={14}/></Link></div><div className="buyer-tools-grid"><Link href="/account/notifications"><span className="buyer-tool-icon"><Bell size={18}/></span><b>Notifications</b><small>Important updates and activity</small><ArrowRight size={15}/></Link><Link href="/account/messages"><span className="buyer-tool-icon"><MessageCircle size={18}/></span><b>Messages</b><small>Talk directly with sellers</small><ArrowRight size={15}/></Link><Link href="/account/transactions"><span className="buyer-tool-icon"><ReceiptText size={18}/></span><b>Transactions</b><small>Purchases and exchanges</small><ArrowRight size={15}/></Link><Link href="/account/settings"><span className="buyer-tool-icon"><UserRound size={18}/></span><b>Profile & settings</b><small>Personal details and preferences</small><ArrowRight size={15}/></Link></div></section>
    <section className="buyer-trust-note"><ShieldCheck size={17}/><span>Pay sellers directly only after agreeing on the item and collection. EduSoko never asks for your M-Pesa PIN or one-time password. The KSh 50 connection fee unlocks contact sharing; it is not payment for the item.</span></section>
   </>:<>
    <section className="seller-metrics-grid seller-overview-metrics" aria-label="Seller sales and activity">
     <article className="seller-metric seller-metric-earnings"><span><WalletCards size={15}/> Confirmed sales value</span><b>{salesSummary?"KSh "+Number(salesSummary.confirmed_sales_total).toLocaleString("en-KE"):"—"}</b><small>{salesSummary?.confirmed_sales_count??"—"} sales · payment receipt confirmed by seller</small><Link href="/account/transactions">View transactions <ArrowRight size={13}/></Link></article>
     <article className="seller-metric seller-metric-attention"><span><Clock3 size={15}/> Payment to confirm</span><b>{salesSummary?.awaiting_payment_count??"—"}</b><small>Awaiting buyer payment report or seller receipt confirmation</small><Link href="/account/transactions">Review payments <ArrowRight size={13}/></Link></article>
     <article className="seller-metric seller-metric-attention"><span><Handshake size={15}/> Handover to confirm</span><b>{salesSummary?.awaiting_handover_count??"—"}</b><small>Payment confirmed; both parties must confirm handover</small><Link href="/account/transactions">Complete handovers <ArrowRight size={13}/></Link></article>
     <article className="seller-metric"><span><Gift size={15}/> Giveaway requests</span><b>{giveawayRequestCount||0}</b><small>People waiting for your decision</small><Link href="/sell/giveaways">Review requests <ArrowRight size={13}/></Link></article>
     <article className="seller-metric"><span><CheckCircle2 size={15}/> Completed sales</span><b>{salesSummary?.completed_sales_count??0}</b><small>Payment and handover confirmed by both parties</small><Link href="/account/transactions">View completed sales <ArrowRight size={13}/></Link></article>
    </section>
    <section className="seller-quick-actions"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">COMMON TASKS</span><h2>What would you like to do?</h2></div></div><div className="seller-quick-action-grid">
     <Link href="/sell/new" className="seller-quick-action seller-quick-action-featured"><span><Plus size={21}/></span><b>Add a product</b><small>Offer an item for sale or exchange</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
     <Link href="/sell/new?type=giveaway" className="seller-quick-action"><span><Gift size={20}/></span><b>Give something away</b><small>Pass a useful school item on for free</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
     <Link href="/sell/giveaways" className="seller-quick-action"><span><Handshake size={20}/></span><b>Review giveaway requests</b><small>Choose recipients and manage handovers</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
     <Link href="/account/transactions" className="seller-quick-action"><span><WalletCards size={20}/></span><b>Sales & handovers</b><small>Confirm payments and track collection</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
     <Link href="/sell/onboarding" className="seller-quick-action"><span><UserRound size={20}/></span><b>Edit seller profile / store</b><small>Update your public details and business storefront</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
    </div></section>
    <div className="seller-overview-columns seller-overview-activity-layout">
     <section className="seller-dashboard-card seller-activity-card"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">RECENT UPDATES</span><h2>Activity</h2></div><Link href="/account/notifications">Open notifications <ArrowRight size={14}/></Link></div>
      {rows.length===0?<div className="seller-activity-empty"><span><Bell size={20}/></span><div><b>No activity yet</b><p>New giveaway requests, account updates and other important events will appear here.</p></div></div>:<div className="seller-activity-list">{rows.map(item=><Link href={item.href||"/account/notifications"} key={item.id} className={item.read_at?"":"is-unread"}><span className="seller-activity-dot"/><span className="seller-activity-copy"><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></span><ArrowRight size={15}/></Link>)}</div>}
     </section>
     <aside className="seller-overview-side"><section className="seller-dashboard-card seller-profile-health"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">SELLER PROFILE</span><h2>Build buyer confidence</h2></div><ShieldCheck size={18}/></div>
      <div className="seller-profile-score"><b>{profileScore}%</b><span>complete</span></div><div className="seller-profile-progress"><span style={{width:profileScore+"%"}}/></div><p>Clear seller details help people understand who they are arranging a handover with.</p>
      <ul>{[["Display name",checks[0]],["Collection location",checks[1]],["Seller introduction",checks[2]],["Pickup or delivery",checks[3]],["Email confirmed",checks[4]]].map(([label,done])=><li key={String(label)} className={done?"is-done":""}><CheckCircle2 size={14}/><span>{String(label)}</span><b>{done?"Done":"Add"}</b></li>)}</ul>
      <Link href="/sell/onboarding" className="seller-profile-edit-link">Complete your profile <ArrowRight size={14}/></Link>{!checks.every(Boolean)&&<p className="seller-profile-next-step"><CircleAlert size={13}/> Next: {nextStep}</p>}
     </section></aside>
    </div>
   {isSeller&&<div className="seller-overview-footer-note"><ShieldCheck size={16}/><span>EduSoko never receives or holds buyer money. Sales value counts only when the seller confirms receipt; a sale completes only after both people confirm handover. Giveaways remain free.</span></div>}
   </>}
  </div>
 </main>;
}