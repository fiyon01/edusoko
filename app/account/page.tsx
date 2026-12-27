import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bookmark, CheckCircle2, CircleUserRound, FilePlus2, LayoutDashboard, MessageCircle, Package, ShieldCheck, Store } from "lucide-react";
import SignOutButton from "@/components/sign-out-button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Seller dashboard" };

export default async function AccountPage() {
  const supabase = await createClient();
  if (!supabase) return <main className="account-page"><div className="account-card"><h1>Account setup pending</h1><p>Connect the Supabase project to activate account sessions.</p><Link href="/">Back to EduSoko</Link></div></main>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");
  const [{ data: profile }, { data: seller }, { data: identityRows }] = await Promise.all([
    supabase.from("profiles").select("full_name,account_type").eq("id", user.id).maybeSingle(),
    supabase.from("seller_profiles").select("display_name,public_location,status").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("get_my_seller_identity_status"),
  ]);
  const name = profile?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "there";
  const identity = identityRows?.[0]?.status || "not_submitted";
  const isSeller = Boolean(seller);
  const sellerStatus = seller?.status || "not_started";
  const statusLabel = sellerStatus === "approved" ? "Basic seller access active" : sellerStatus === "suspended" ? "Seller profile restricted" : sellerStatus === "pending_review" ? "Seller profile under review" : "Seller profile not completed";
  const identityLabel = identity === "approved" ? "Identity checked" : identity === "pending" ? "Identity review in progress" : identity === "rejected" ? "Identity check needs attention" : "Optional identity check";\n  const emailLabel = user.email_confirmed_at ? "Email confirmed" : "Email confirmation pending";
  return (
    <main className="seller-dashboard">
      <header className="seller-dashboard-header">
        <Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link>
        <div style={{display:"flex",alignItems:"center",gap:18}}><Link href="/" className="login-link">Explore marketplace</Link><SignOutButton/></div>
      </header>
      <div className="seller-dashboard-main">
        <div className="seller-dashboard-top">
          <div><span className="seller-dashboard-eyebrow">YOUR EDUSOKO WORKSPACE</span><h1>Good to see you, {name.split(" ")[0]}.</h1><p>{isSeller ? "Your seller space is ready. Keep track of your setup and what comes next." : "Your account is ready. Explore the marketplace or set up a seller profile whenever you need one."}</p></div>
          <Link href={isSeller ? "/sell/onboarding" : "/sell/onboarding"} className="seller-dashboard-primary"><FilePlus2 size={17}/> {isSeller ? "Edit seller profile" : "Start selling"} <ArrowRight size={16}/></Link>
        </div>
        <div className="seller-dashboard-grid">
          <section className="seller-dashboard-card">
            <h2>{isSeller ? "Your selling activity" : "Your marketplace space"}</h2>
            <p>{isSeller ? "Your seller tools and activity will live here." : "You can buy and sell using the same account. Selling is optional."}</p>
            <div className="seller-dashboard-empty">
              <div className="seller-dashboard-empty-icon"><Package size={23}/></div>
              <h3>{isSeller ? "Your listings will appear here" : "Ready when you are"}</h3>
              <p>{isSeller ? "The listing workspace is the next step. Your dashboard is ready to grow as you start adding school essentials." : "Have a textbook, uniform or calculator to pass on? Create a seller profile in a few simple steps."}</p>
              <Link className="seller-dashboard-secondary" href={isSeller ? "/sell/onboarding" : "/sell/onboarding"}>{isSeller ? "Review seller details" : "Set up seller profile"} <ArrowRight size={15}/></Link>
            </div>
          </section>
          <aside className="seller-dashboard-card">
            <h2>Account & trust</h2><p>Your account status at a glance.</p>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><CheckCircle2 size={17}/></span><span><b>{emailLabel}</b><small>{user.email}</small></span></div>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><Store size={17}/></span><span><b>{statusLabel}</b><small>{seller?.public_location || "No public seller location yet"}</small></span></div>
            <div className="seller-dashboard-status"><span className="seller-dashboard-status-icon"><ShieldCheck size={17}/></span><span><b>{identityLabel}</b><small>National ID is not required for ordinary listings.</small></span></div>
            <div className="seller-dashboard-links">
              <Link className="seller-dashboard-link" href="/sell/onboarding">Seller profile <ArrowRight size={15}/></Link>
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
