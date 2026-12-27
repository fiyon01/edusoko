import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bookmark, CheckCircle2, CircleUserRound, FilePlus2, LayoutDashboard, MessageCircle, Package, ShieldCheck, Store } from "lucide-react";
import SignOutButton from "@/components/sign-out-button";
import NotificationCenter from "@/components/notification-center";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Seller dashboard" };

export default async function AccountPage() {
  const supabase = await createClient();
  if (!supabase) return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");
  const [{ data: profile }, { data: seller }, { data: identityRows }, { data: listings }, { count: activeCount }, { count: reservedCount }, { count: completedCount }, { count: giveawayRequestCount }] = await Promise.all([
    supabase.from("profiles").select("full_name,account_type").eq("id", user.id).maybeSingle(),
    supabase.from("seller_profiles").select("display_name,public_location,status").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("get_my_seller_identity_status"),
    supabase.from("listings").select("id,title,listing_type,price_kes,status,image_urls,created_at").eq("seller_id",user.id).order("created_at",{ascending:false}).limit(4),
    supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).eq("status","active"),
    supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).eq("status","reserved"),
    supabase.from("listings").select("id",{count:"exact",head:true}).eq("seller_id",user.id).in("status",["sold","given_away"]),
    supabase.from("giveaway_requests").select("id",{count:"exact",head:true}).eq("status","pending").in("listing_id",(await supabase.from("listings").select("id").eq("seller_id",user.id).eq("listing_type","giveaway")).data?.map(row=>row.id)||[]),
  ]);
  const name = profile?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "there";
  const identity = identityRows?.[0]?.status || "not_submitted";
  const isSeller = Boolean(seller);
  const sellerStatus = seller?.status || "not_started";
  const statusLabel = sellerStatus === "approved" ? "Basic seller access active" : sellerStatus === "suspended" ? "Seller profile restricted" : sellerStatus === "pending_review" ? "Seller profile under review" : "Seller profile not completed";
  const identityLabel = identity === "approved" ? "Identity checked" : identity === "pending" ? "Identity review in progress" : identity === "rejected" ? "Identity check needs attention" : "Optional identity check";
  const emailLabel = user.email_confirmed_at ? "Email confirmed" : "Email confirmation pending";
  return (
    <main className="seller-dashboard">
      <header className="seller-dashboard-header">
        <Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link>
        <div style={{display:"flex",alignItems:"center",gap:18}}><NotificationCenter userId={user.id}/><Link href="/" className="login-link">Explore marketplace</Link><SignOutButton/></div>
      </header>
      <div className="seller-dashboard-main">
        <div className="seller-dashboard-top">
          <div><span className="seller-dashboard-eyebrow">YOUR EDUSOKO WORKSPACE</span><h1>Good to see you, {name.split(" ")[0]}.</h1><p>{isSeller ? "Your seller space is ready. Keep track of your setup and what comes next." : "Your account is ready. Explore the marketplace or set up a seller profile whenever you need one."}</p></div>
          <Link href={isSeller ? "/sell/new" : "/sell/onboarding"} className="seller-dashboard-primary"><FilePlus2 size={17}/> {isSeller ? "Add a listing" : "Start selling"} <ArrowRight size={16}/></Link>
        </div>
        {isSeller&&<section className="seller-metrics-grid" aria-label="Seller activity overview">
          <div className="seller-metric"><span>Active listings</span><b>{activeCount||0}</b><small>Visible in the marketplace</small></div>
          <div className="seller-metric"><span>Reserved</span><b>{reservedCount||0}</b><small>Awaiting handover</small></div>
          <div className="seller-metric"><span>Giveaway requests</span><b>{giveawayRequestCount||0}</b><small>Waiting for your decision</small></div>
          <div className="seller-metric"><span>Completed</span><b>{completedCount||0}</b><small>Sales and giveaways</small></div>
        </section>}
        <div className="seller-dashboard-grid">
          <section className="seller-dashboard-card">
            <h2>{isSeller ? "Your selling activity" : "Your marketplace space"}</h2>
            <p>{isSeller ? "Your seller tools and activity will live here." : "You can buy and sell using the same account. Selling is optional."}</p>
            {isSeller && listings?.length ? <div className="dashboard-recent-listings">{listings.map(item=><div className="dashboard-recent-listing" key={item.id}><div><b>{item.title}</b><small>{item.status.replace("_"," ")} · {item.listing_type==="sale"?`KSh ${Number(item.price_kes).toLocaleString("en-KE")}`:item.listing_type}</small></div><Link href="/sell/listings">Manage <ArrowRight size={14}/></Link></div>)}<Link className="seller-dashboard-secondary" href="/sell/listings">View all listings <ArrowRight size={15}/></Link></div> : <div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><Package size={23}/></div><h3>{isSeller ? "Your first listing starts here" : "Ready when you are"}</h3><p>{isSeller ? "Add a textbook, uniform, calculator or other school essential. Buyers can discover your listing once it is published." : "Have a textbook, uniform or calculator to pass on? Create a seller profile in a few simple steps."}</p><Link className="seller-dashboard-secondary" href={isSeller ? "/sell/new" : "/sell/onboarding"}>{isSeller ? "Create a listing" : "Set up seller profile"} <ArrowRight size={15}/></Link></div>}
          </section>
          <aside className="seller-dashboard-card">
            <h2>Account & trust</h2><p>Your account status at a glance.</p>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><CheckCircle2 size={17}/></span><span><b>{emailLabel}</b><small>{user.email}</small></span></div>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><Store size={17}/></span><span><b>{statusLabel}</b><small>{seller?.public_location || "No public seller location yet"}</small></span></div>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><ShieldCheck size={17}/></span><span><b>{identityLabel}</b><small>National ID is not required for ordinary listings.</small></span></div>
            <div className="seller-dashboard-links">
              <Link className="seller-dashboard-link" href="/sell/onboarding">Seller profile <ArrowRight size={15}/></Link>
              {isSeller&&<Link className="seller-dashboard-link" href="/sell/listings">Manage listings <ArrowRight size={15}/></Link>}
              {isSeller&&<Link className="seller-dashboard-link" href="/sell/giveaways">Giveaway requests <ArrowRight size={15}/></Link>}
              <Link className="seller-dashboard-link" href="/account/notifications">Notification settings <ArrowRight size={15}/></Link>
              {false&&<Link className="seller-dashboard-link" href="/sell/listings">Manage listings <ArrowRight size={15}/></Link>}
              <Link className="seller-dashboard-link" href="/search">Saved & discover <ArrowRight size={15}/></Link>
              <Link className="seller-dashboard-link" href="/">Help & safety <ArrowRight size={15}/></Link>
            </div>
            <div className="seller-dashboard-note">Keep conversations on EduSoko where possible. Never rely on a payment screenshot as proof of payment; confirm funds independently before handing over an item.</div>
          </aside>
        </div>
      </div>
      <nav className="seller-dashboard-mobile-nav" aria-label="Account navigation">
        <Link className="active" href="/account"><LayoutDashboard size={18}/>Home</Link>
        <Link href="/search"><Bookmark size={18}/>Explore</Link>
        <Link href="/sell/onboarding"><FilePlus2 size={18}/>Sell</Link>
        <Link href="/help"><MessageCircle size={18}/>Help</Link>
        <Link href="/account"><CircleUserRound size={18}/>Account</Link>
      </nav>
    </main>
  );
}
