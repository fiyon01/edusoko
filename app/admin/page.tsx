import Link from "next/link";
import {redirect} from "next/navigation";
import {
  AlertCircle, ArrowRight, ArrowUpRight, ClipboardCheck, MessageSquareWarning,
  PackageCheck, ShieldCheck, Truck, Users, Activity, CheckCircle2, WalletCards, Link2
} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";

export const metadata={title:"Admin overview | EduSoko"};

export default async function AdminOverviewPage(){
  const db=await createClient();
  if(!db)redirect("/admin/login");
  const {data:{user}}=await db.auth.getUser();
  if(!user)redirect("/admin/login");
  const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");
  if(adminError||!isAdmin)redirect("/account");

  const results=await Promise.all([
    db.from("listings").select("id",{count:"exact",head:true}).eq("status","active"),
    db.from("seller_profiles").select("user_id",{count:"exact",head:true}).eq("status","pending_review"),
    db.from("marketplace_transactions").select("id",{count:"exact",head:true}).eq("status","disputed"),
    db.from("exchange_handoffs").select("id",{count:"exact",head:true}).eq("status","disputed"),
    db.from("delivery_requests").select("id",{count:"exact",head:true}).eq("status","issue"),
    db.from("conversation_reports").select("id",{count:"exact",head:true}).eq("status","open"),
    db.from("verification_requests").select("id",{count:"exact",head:true}).eq("status","pending")
  ]);
  const {data:financeData,error:financeError}=await db.rpc("admin_platform_financial_overview",{p_from:null,p_to:null});
  const finance=financeData?.summary;
  const formatKes=(value:number|string|undefined)=>financeError?"—":"KSh "+Number(value||0).toLocaleString("en-KE");
  const count=(index:number)=>results[index].count??0;
  const countsUnavailable=results.some(result=>!!result.error);
  const saleIssues=count(2),exchangeIssues=count(3),deliveryIssues=count(4);
  const totalIssues=saleIssues+exchangeIssues+deliveryIssues;
  const actionItems=[
    {label:"Transaction & delivery issues",description:"Buyer and seller concerns that need review",count:totalIssues,href:"/admin/issues",icon:AlertCircle,tone:"orange"},
    {label:"Message safety reports",description:"Reported messages and member conduct",count:count(5),href:"/admin/message-reports",icon:MessageSquareWarning,tone:"blue"},
    {label:"Seller applications",description:"New sellers waiting for approval",count:count(1),href:"/admin/verifications",icon:Users,tone:"green"},
    {label:"Verification requests",description:"Trust checks awaiting a decision",count:count(6),href:"/admin/verifications",icon:ShieldCheck,tone:"purple"}
  ];
  const healthItems=[
    {label:"Active listings",value:count(0),icon:PackageCheck},
    {label:"Sale disputes",value:saleIssues,icon:AlertCircle},
    {label:"Exchange disputes",value:exchangeIssues,icon:Users},
    {label:"Delivery issues",value:deliveryIssues,icon:Truck}
  ];
  return <main className="admin-overview-page">
    <AdminWorkspaceNav active="overview"/>
    <div className="admin-v2-wrap">
      <section className="admin-v2-hero">
        <div className="admin-v2-hero-copy">
          <span className="admin-v2-eyebrow"><Activity size={13}/> EDUSOKO OPERATIONS</span>
          <h1>Good work starts with a clear view.</h1>
          <p>Your central workspace for marketplace health, member support and trust operations.</p>
          <Link href="/admin/issues" className="admin-v2-primary-link">Review open issues <ArrowRight size={16}/></Link>
        </div>
        <div className="admin-v2-hero-art" aria-hidden="true">
          <div className="admin-v2-orbit admin-v2-orbit-one"/>
          <div className="admin-v2-orbit admin-v2-orbit-two"/>
          <div className="admin-v2-hero-mark">E</div>
          <span className="admin-v2-float admin-v2-float-top"><CheckCircle2 size={15}/> Marketplace operations</span>
          <span className="admin-v2-float admin-v2-float-bottom"><ShieldCheck size={15}/> Trust & safety</span>
        </div>
      </section>

      <section className="admin-v2-section">
        <div className="admin-v2-section-heading">
          <div><span className="admin-v2-eyebrow">PRIORITY QUEUE</span><h2>What needs your attention</h2><p>Start with the items waiting for an administrator.</p></div>
          <span className="admin-v2-live-label"><i/> Live counts</span>
        </div>
        <div className="admin-v2-action-grid">
          {actionItems.map(item=>{const Icon=item.icon;return <Link href={item.href} key={item.label} className="admin-v2-action-card">
            <span className={"admin-v2-action-icon "+item.tone}><Icon size={19}/></span>
            <span className="admin-v2-action-copy"><b>{item.label}</b><small>{item.description}</small></span>
            <strong>{item.count.toLocaleString("en-KE")}</strong>
            <ArrowUpRight className="admin-v2-action-arrow" size={16}/>
          </Link>;})}
        </div>
        {countsUnavailable&&<p className="admin-v2-data-note" role="status">Some totals could not be loaded. Open the relevant workspace to check its queue.</p>}
      </section>

      <section className="admin-v2-section admin-v2-health-section">
        <div className="admin-v2-section-heading">
          <div><span className="admin-v2-eyebrow">MARKETPLACE SNAPSHOT</span><h2>At a glance</h2><p>A quick read on the marketplace and its active workflows.</p></div>
        </div>
        <div className="admin-v2-health-grid">
          {healthItems.map(item=>{const Icon=item.icon;return <article key={item.label} className="admin-v2-health-card"><span><Icon size={17}/></span><div><small>{item.label}</small><b>{item.value.toLocaleString("en-KE")}</b></div></article>;})}
        </div>
      </section>

      <section className="admin-v2-section admin-v2-finance-snapshot">
        <div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">PLATFORM COLLECTIONS</span><h2>Verified fees collected</h2><p>Verified platform-fee collections, including historical M-Pesa connection fees. Product payments made directly to sellers are excluded.</p></div><Link href="/admin/finance" className="admin-v2-primary-link">Open finance <ArrowRight size={15}/></Link></div>
        <div className="admin-v2-finance-grid">
          <article><span><WalletCards size={16}/> Total collected</span><b>{formatKes(finance?.total_collected_kes)}</b><small>{finance?.paid_count??"—"} successful payments</small></article>
          <article><span><Link2 size={16}/> Connection unlocks</span><b>{formatKes(finance?.connection_collected_kes)}</b><small>{finance?.connection_paid_count??"—"} successful payments</small></article>
          <article><span><Truck size={16}/> Delivery fees</span><b>{formatKes(finance?.delivery_collected_kes)}</b><small>{finance?.delivery_paid_count??"—"} successful payments · not profit</small></article>
        </div>
      </section>

      <section className="admin-v2-section">
        <div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">WORKSPACES</span><h2>Tools for running EduSoko</h2><p>Go directly to the team handling each part of the marketplace.</p></div></div>
        <div className="admin-v2-tools-grid">
          <Link href="/admin/issues"><span className="admin-v2-tool-icon orange"><AlertCircle size={19}/></span><span><b>Issues & disputes</b><small>Review sale, exchange and delivery concerns.</small></span><ArrowUpRight size={16}/></Link>
          <Link href="/admin/message-reports"><span className="admin-v2-tool-icon blue"><MessageSquareWarning size={19}/></span><span><b>Message safety</b><small>Review reports and moderation evidence.</small></span><ArrowUpRight size={16}/></Link>
          <Link href="/admin/deliveries"><span className="admin-v2-tool-icon green"><Truck size={19}/></span><span><b>Delivery coordination</b><small>Coordinate optional deliveries and packages.</small></span><ArrowUpRight size={16}/></Link>
          <Link href="/admin/verifications"><span className="admin-v2-tool-icon purple"><ClipboardCheck size={19}/></span><span><b>Seller verification</b><small>Review seller applications and trust checks.</small></span><ArrowUpRight size={16}/></Link>
        </div>
      </section>
      <footer className="admin-v2-footer"><span>EDUSOKO ADMIN</span><span>Keep the marketplace useful, fair and safe.</span></footer>
    </div>
  </main>;
}
