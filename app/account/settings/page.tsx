import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bell, LockKeyhole, Mail, ShieldCheck, Store, UserRound } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import NotificationPreferences from "@/components/notification-preferences";
import ProfileAvatarPicker from "@/components/profile-avatar-picker";
import { createClient } from "@/lib/supabase/server";

export const metadata={title:"Settings | EduSoko"};
export default async function AccountSettingsPage(){
 const supabase=await createClient();
 if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/account/settings");
 const [{data:profile},{data:seller}]=await Promise.all([
  supabase.from("profiles").select("full_name,account_type,avatar_url").eq("id",user.id).maybeSingle(),
  supabase.from("seller_profiles").select("display_name,seller_type,public_location,status,public_slug,store_enabled,store_name").eq("user_id",user.id).maybeSingle()
 ]);
 const fullName=profile?.full_name||user.user_metadata?.full_name||"Not added";
 const accountType=profile?.account_type||"buyer";
 const sellerTypeLabel:Record<string,string>={individual:"Individual seller",parent_guardian:"Parent / guardian",bookshop:"Bookshop",school_supplier:"School supplier",registered_business:"Registered business"};
 return <main className="seller-dashboard">
  <SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="notifications"/>
  <div className="seller-dashboard-main seller-workspace-page-main account-settings-main">
   <div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR ACCOUNT</span><h1>Settings</h1><p>Manage your identity, seller details, notifications and account security.</p></div></div>
   <div className="account-settings-layout">
    <div className="account-settings-primary">
     <section className="seller-dashboard-card account-settings-card"><ProfileAvatarPicker userId={user.id} initialAvatarUrl={profile?.avatar_url||null}/></section>
     <section className="seller-dashboard-card account-settings-card">
      <div className="account-settings-section-heading"><span><UserRound size={18}/></span><div><h2>Personal information</h2><p>Details connected to your EduSoko account.</p></div></div>
      <div className="account-settings-rows">
       <div><small>Full name</small><b>{fullName}</b></div>
       <div><small>Email address</small><b>{user.email||"Not available"}</b><span className={user.email_confirmed_at?"account-security-state is-good":"account-security-state is-warning"}>{user.email_confirmed_at?"Email confirmed":"Email confirmation pending"}</span></div>
       <div><small>Account type</small><b>{accountType==="seller"?"Buyer and seller":"Buyer"}</b></div>
      </div>
     </section>
     <section className="seller-dashboard-card account-settings-card">
      <div className="account-settings-section-heading"><span><Store size={18}/></span><div><h2>Seller profile</h2><p>Your public-facing details and collection arrangements.</p></div></div>
      {seller?<><div className="account-settings-rows"><div><small>Display name</small><b>{seller.display_name||"Not added"}</b></div><div><small>Seller type</small><b>{sellerTypeLabel[seller.seller_type]||"Seller"}</b></div><div><small>Public location</small><b>{seller.public_location||"Not added"}</b></div><div><small>Profile status</small><b>{seller.status==="suspended"?"Restricted":seller.status==="approved"?"Ready":"In progress"}</b></div></div><Link className="account-settings-action" href="/sell/onboarding">Edit seller profile / store <ArrowRight size={15}/></Link>{seller.public_slug&&<Link className="account-settings-action" href={`${seller.store_enabled?"/store/":"/seller/"}${seller.public_slug}`} target="_blank">View public {seller.store_enabled?"store":"seller page"} <ArrowRight size={15}/></Link>}</>:<div className="account-settings-callout"><p>You have not set up a seller profile. You can still browse and request items.</p><Link className="account-settings-action" href="/sell/onboarding">Set up seller profile <ArrowRight size={15}/></Link></div>}
     </section>
     <section className="seller-dashboard-card account-settings-card account-notification-settings-card">
      <div className="account-settings-section-heading"><span><Bell size={18}/></span><div><h2>Notifications</h2><p>Choose the updates EduSoko should send and where.</p></div></div>
      <NotificationPreferences userId={user.id}/>
     </section>
    </div>
    <aside className="account-settings-aside">
     <section className="seller-dashboard-card account-settings-card">
      <div className="account-settings-section-heading"><span><LockKeyhole size={18}/></span><div><h2>Security & privacy</h2><p>How your account information is protected.</p></div></div>
      <div className="account-settings-info"><ShieldCheck size={17}/><p>Your email confirmation helps protect account access. Stronger seller identity checks may be requested for additional trust privileges and higher-risk activity.</p></div>
      <div className="account-settings-info"><Mail size={17}/><p>Your private contact details and identity information are not displayed as public seller details.</p></div>
     </section>
     <section className="seller-dashboard-card account-settings-card">
      <div className="account-settings-section-heading"><span><ShieldCheck size={18}/></span><div><h2>Account safety</h2><p>Keep your sign-in and personal information secure.</p></div></div>
      <div className="account-settings-info"><LockKeyhole size={17}/><p>EduSoko will never ask you to share your password or one-time sign-in code with another member. Be cautious of requests to pay a deposit for a free giveaway.</p></div>
      <Link className="account-settings-action" href="/">Return to the marketplace <ArrowRight size={15}/></Link>
     </section>
    </aside>
   </div>
  </div>
 </main>;
}