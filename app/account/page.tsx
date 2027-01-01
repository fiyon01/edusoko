import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bell, CheckCircle2, CircleAlert, Clock3, Gift, Handshake, MessageCircle, Plus, ReceiptText, ShieldCheck, Store, UserRound, WalletCards } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import ShareSellerPageButton from "@/components/share-seller-page-button";
import MarketplaceSearch from "@/components/marketplace-search";
import BuyerMarketplaceHome from "@/components/buyer-marketplace-home";
import { rankRecommendedProducts } from "@/lib/recommendations";
import { createClient } from "@/lib/supabase/server";
import MemberBadges, { type MemberBadge } from "@/components/member-badges";

export const metadata: Metadata = { title: "My EduSoko account" };

type Activity={id:string;title:string;body:string;href:string;read_at:string|null;created_at:string};
export default async function AccountPage(){
 const supabase=await createClient();
 if(!supabase)return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/account");
 const [{data:profile},{data:seller},{data:heroSettings},{data:offerBanners},{data:salesSummaryRows},{count:giveawayRequestCount},{data:activity},{data:buyerConversationRows},{count:buyerPurchaseCount},{count:buyerGiveawayCount},{data:connectionCreditBalance}]=await Promise.all([
  supabase.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
  supabase.from("seller_profiles").select("display_name,seller_type,public_location,status,bio,pickup_available,delivery_available,public_slug,store_enabled,store_name").eq("user_id",user.id).maybeSingle(),
  supabase.from("marketplace_homepage_settings").select("hero_image_url,hero_headline,hero_description,hero_cta_label,hero_cta_url").eq("id",true).maybeSingle(),
  supabase.from("marketplace_offer_banners").select("id,title,description,image_url,target_url").order("sort_order").limit(3),
  supabase.rpc("seller_sales_summary"),
  supabase.from("giveaway_requests").select("id,listings!inner(seller_id)",{count:"exact",head:true}).eq("status","pending").eq("listings.seller_id",user.id),
  supabase.from("notifications").select("id,title,body,href,read_at,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(5),
  supabase.from("conversations").select("id,buyer_last_read_at,last_message_at,last_message_sender_id").eq("buyer_id",user.id),
  supabase.from("marketplace_transactions").select("id",{count:"exact",head:true}).eq("buyer_id",user.id),
  supabase.from("giveaway_requests").select("id",{count:"exact",head:true}).eq("requester_id",user.id),
  supabase.rpc("connection_fee_credit_balance")
 ]);
 const {data:badgeRows}=await supabase.rpc("get_member_activity_badges",{p_user_id:user.id});
 const memberBadges=(badgeRows||[]) as MemberBadge[];
 const salesSummary=(salesSummaryRows||[])[0] as {confirmed_sales_total:number;confirmed_sales_count:number;awaiting_payment_count:number;awaiting_handover_count:number;completed_sales_count:number}|undefined;
 const buyerUnreadMessages=(buyerConversationRows||[]).filter(c=>c.last_message_at&&c.last_message_sender_id!==user.id&&(!c.buyer_last_read_at||new Date(c.last_message_at)>new Date(c.buyer_last_read_at))).length;
 let recommendedProducts: ReturnType<typeof rankRecommendedProducts> = [];
 let buyerProducts: ReturnType<typeof rankRecommendedProducts> = [];
 let hasPersonalSignals = false;
 if (!seller) {
  const [{data:signals},{data:candidates}] = await Promise.all([
   supabase.from("listing_interactions").select("category,item_variant,listing_type,item_location,event_type,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(80),
   supabase.from("listings").select("id,title,category,condition,listing_type,price_kes,item_location,image_urls,item_variant,brand,created_at,seller_id").eq("status","active").neq("seller_id",user.id).order("created_at",{ascending:false}).limit(100)
  ]);
  hasPersonalSignals = Boolean(signals?.length);
  buyerProducts = candidates||[];
  recommendedProducts = rankRecommendedProducts(buyerProducts,signals||[],6);
 }
 const connectionCreditsKes=Number(connectionCreditBalance||0);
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
   {isSeller&&<div className="seller-overview-heading"><div><span className="seller-dashboard-eyebrow">YOUR SELLER WORKSPACE</span><h1>Good to see you, {name.split(" ")[0]}.</h1></div><div className="seller-overview-heading-actions">{seller?.public_slug&&<ShareSellerPageButton slug={seller.public_slug} storeEnabled={Boolean(seller.store_enabled)} />}<span className={sellerStatus==="suspended"?"seller-status-chip is-warning":"seller-status-chip"}><i/>{sellerStatus==="suspended"?"Account restricted":sellerStatus==="approved"?"Ready to sell":"Profile in progress"}</span></div></div>}
   <section className="seller-dashboard-card connection-credit-dashboard-card" aria-label="Available connection credit">
    <div><span className="seller-dashboard-eyebrow">YOUR EDU SOKO WALLET</span><h2>KSh {connectionCreditsKes.toLocaleString("en-KE")} connection credit available</h2><p>{connectionCreditsKes>=35?"Use your credit when connecting with a buyer or seller. Open a conversation and choose “Use KSh 35 connection credit” — no M-Pesa number or prompt needed.":"Your reusable connection credit will appear here when available. Credits can be used from any eligible buyer or seller conversation."}</p></div>
    <Link href="/account/messages" className="seller-profile-edit-link">Find a conversation <ArrowRight size={14}/></Link>
   </section>
   {!isSeller?<><BuyerMarketplaceHome products={buyerProducts} recommendations={recommendedProducts} personalised={hasPersonalSignals} heroSettings={heroSettings||null} offerBanners={offerBanners||[]}/><MemberBadges badges={memberBadges}/></>:<>
    <MemberBadges badges={memberBadges}/><section className="seller-metrics-grid seller-overview-metrics" aria-label="Seller sales and activity">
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