import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, Gift, ImagePlus, ListChecks, Package, PackagePlus, Plus, ShieldCheck, Sparkles, Store, UserRound } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Seller overview" };
const statusLabel:Record<string,string>={active:"Live",reserved:"Reserved",sold:"Sold",given_away:"Given away",unavailable:"Paused",removed:"Removed",expired:"Expired"};

export default async function AccountPage(){
 const supabase=await createClient();
 if(!supabase)return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account");
 const [{data:profile},{data:seller},{data:identityRows},{data:listings},{count:activeCount},{count:reservedCount},{count:completedCount},{count:pausedCount},{count:giveawayRequestCount}]=await Promise.all([
  supabase.from("profiles").select("full_name,account_type").eq("id",user.id).maybeSingle(),
  supabase.from("seller_profiles").select("display_name,seller_type,public_location,status,bio,pickup_available,delivery_available").eq("user_id",user.id).maybeSingle(),
  supabase.rpc("get_my_seller_identity_status"),
  supabase.from("listings").select("id,title,listing_type,price_kes,status,image_urls,description,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}).limit(5),
  supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).eq("status","active"),
  supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).eq("status","reserved"),
  supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).in("status",["sold","given_away"]),
  supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).eq("status","unavailable"),
  supabase.from("giveaway_requests").select("id,listings!inner(seller_id)",{count:"exact",head:true}).eq("status","pending").eq("listings.seller_id",user.id)
 ]);
 const name=profile?.full_name||user.user_metadata?.full_name||user.email?.split("@")[0]||"there";
 const isSeller=Boolean(seller),sellerStatus=seller?.status||"not_started";
 const recent=listings||[];
 const needsPhoto=recent.filter(item=>item.status==="active"&&(!item.image_urls||item.image_urls.length===0));
 const needsDescription=recent.filter(item=>item.status==="active"&&(!item.description||item.description.trim().length<35));
 const profileChecks=[Boolean(seller?.display_name),Boolean(seller?.public_location),Boolean(seller?.bio&&seller.bio.trim().length>=30),seller?.pickup_available===true||seller?.delivery_available===true,Boolean(user.email_confirmed_at)];
 const profileScore=Math.round(profileChecks.filter(Boolean).length/profileChecks.length*100);
 return <main className="seller-dashboard">
  <SellerWorkspaceNav userId={user.id} isSeller={isSeller} active="overview"/>
  <div className="seller-dashboard-main seller-overview-main">
   <div className="seller-overview-heading"><div><span className="seller-dashboard-eyebrow">SELLER WORKSPACE / OVERVIEW</span><h1>Good {new Date().getHours()<12?"morning":new Date().getHours()<17?"afternoon":"evening"}, {name.split(" ")[0]}.</h1><p>Here’s what’s happening with your EduSoko store.</p></div><div className="seller-overview-date"><span>YOUR SELLER STATUS</span><b className={sellerStatus==="suspended"?"is-warning":"is-good"}><i/>{!isSeller?"Setup needed":sellerStatus==="suspended"?"Restricted":sellerStatus==="approved"?"Ready to sell":"Profile in progress"}</b></div></div>
   {!isSeller?<section className="seller-activation-panel"><div className="seller-activation-icon"><Store size={24}/></div><div><span className="seller-dashboard-eyebrow">YOUR SELLER SPACE IS WAITING</span><h2>Turn unused school essentials into someone else’s next success.</h2><p>Set up a simple seller profile. You can sell one item, exchange it or give it away. No shop registration is needed.</p></div><Link href="/sell/onboarding" className="seller-dashboard-primary">Set up seller profile <ArrowRight size={16}/></Link></section>:<>
    <section className="seller-metrics-grid seller-overview-metrics" aria-label="Seller performance metrics">
     <article className="seller-metric seller-metric-primary"><span><Package size={15}/> Active listings</span><b>{activeCount||0}</b><small>Items currently visible</small><Link href="/sell/listings">View inventory <ArrowUpRight size={14}/></Link></article>
     <article className="seller-metric"><span><Clock3 size={15}/> Reserved</span><b>{reservedCount||0}</b><small>Items awaiting handover</small><Link href="/sell/listings">Review reservations <ArrowUpRight size={14}/></Link></article>
     <article className="seller-metric seller-metric-attention"><span><Gift size={15}/> Giveaway requests</span><b>{giveawayRequestCount||0}</b><small>People waiting for your decision</small><Link href="/sell/giveaways">Review requests <ArrowUpRight size={14}/></Link></article>
     <article className="seller-metric"><span><CheckCircle2 size={15}/> Completed</span><b>{completedCount||0}</b><small>Sales and successful handovers</small><Link href="/sell/listings">See completed <ArrowUpRight size={14}/></Link></article>
    </section>
    <section className="seller-quick-actions"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">GET THINGS DONE</span><h2>Quick actions</h2></div><span>Common seller tasks, one tap away</span></div>
     <div className="seller-quick-action-grid">
      <Link href="/sell/new" className="seller-quick-action seller-quick-action-featured"><span><Plus size={21}/></span><b>Add a product</b><small>Create a sale or exchange listing</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
      <Link href="/sell/new" className="seller-quick-action"><span><Gift size={20}/></span><b>Give something away</b><small>Pass useful items on for free</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
      <Link href="/sell/listings" className="seller-quick-action"><span><ListChecks size={20}/></span><b>Manage listings</b><small>Update, pause or mark items complete</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
      <Link href="/sell/onboarding" className="seller-quick-action"><span><UserRound size={20}/></span><b>Edit seller profile</b><small>Keep your details and pickup options current</small><ArrowRight className="seller-action-arrow" size={17}/></Link>
     </div>
    </section>
    <div className="seller-overview-columns">
     <section className="seller-dashboard-card seller-recent-card"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">YOUR INVENTORY</span><h2>Recent listings</h2></div><Link href="/sell/listings">All listings <ArrowRight size={14}/></Link></div>
      {recent.length===0?<div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><PackagePlus size={23}/></div><h3>Your first listing starts here</h3><p>Add a textbook, uniform, calculator or other school essential. Buyers can discover it once published.</p><Link className="seller-dashboard-secondary" href="/sell/new">Create your first listing <ArrowRight size={15}/></Link></div>:<div className="seller-recent-list">{recent.map(item=><article className="seller-recent-item" key={item.id}><div className="seller-recent-thumb">{item.image_urls?.[0]?<img src={item.image_urls[0]} alt="" loading="lazy"/>:<Package size={19}/>}</div><div className="seller-recent-copy"><b>{item.title}</b><small>{item.listing_type==="sale"?"KSh "+Number(item.price_kes).toLocaleString("en-KE"):item.listing_type==="exchange"?"Exchange":"Free"} · {new Date(item.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short"})}</small></div><span className={"seller-recent-status status-"+item.status}>{statusLabel[item.status]||item.status}</span><Link href={"/sell/listings/"+item.id+"/edit"} aria-label={"Edit "+item.title}><ArrowUpRight size={16}/></Link></article>)}</div>}
     </section>
     <aside className="seller-overview-side">
      <section className="seller-dashboard-card seller-profile-health"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">TRUST & DISCOVERY</span><h2>Seller profile strength</h2></div><Sparkles size={18}/></div>
       <div className="seller-profile-score"><b>{profileScore}%</b><span>complete</span></div><div className="seller-profile-progress"><span style={{width:profileScore+"%"}}/></div><p>A complete profile helps buyers understand who they’re dealing with and how collection works.</p>
       <ul>{[["Display name",Boolean(seller?.display_name)],["Pickup location",Boolean(seller?.public_location)],["Seller introduction",Boolean(seller?.bio&&seller.bio.trim().length>=30)],["Collection option",seller?.pickup_available===true||seller?.delivery_available===true],["Email confirmed",Boolean(user.email_confirmed_at)]].map(([label,done])=><li key={String(label)} className={done?"is-done":""}><CheckCircle2 size={14}/><span>{String(label)}</span><b>{done?"Done":"Add"}</b></li>)}</ul>
       <Link href="/sell/onboarding" className="seller-profile-edit-link">Improve seller profile <ArrowRight size={14}/></Link>
      </section>
      <section className="seller-dashboard-card seller-listing-quality"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">LISTING QUALITY</span><h2>Make items easier to choose</h2></div><ImagePlus size={18}/></div>
       {needsPhoto.length||needsDescription.length?<><p>Some of your five latest active listings could give buyers more confidence with a little more detail.</p>{needsPhoto.length>0&&<Link href="/sell/listings"><CircleAlert size={15}/><span><b>{needsPhoto.length}</b> recent listing(s) without a photo</span><ArrowRight size={14}/></Link>}{needsDescription.length>0&&<Link href="/sell/listings"><CircleAlert size={15}/><span><b>{needsDescription.length}</b> recent listing(s) with a short description</span><ArrowRight size={14}/></Link>}</>:<div className="seller-quality-good"><CheckCircle2 size={18}/><span>Your recent active listings have the basics buyers need.</span></div>}
       <small>Based on your five most recent listings. Views and enquiry metrics will appear when tracking is implemented.</small>
      </section>
     </aside>
    </div>
   </>}
   <div className="seller-overview-footer-note"><ShieldCheck size={16}/><span>EduSoko does not hold buyer payments. Confirm money independently before handing over sold items. For giveaways, agree on a safe public collection point.</span></div>
  </div>
 </main>;
}
