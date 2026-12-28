import Link from "next/link";
import {redirect} from "next/navigation";
import {AlertCircle,ArrowUpRight,CheckCircle2,ClipboardCheck,MessageSquareWarning,PackageCheck,ShieldCheck,Truck,Users} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
export const metadata={title:"Admin overview | EduSoko"};
export default async function AdminOverviewPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const counts=await Promise.all([
  db.from("listings").select("id",{count:"exact",head:true}).eq("status","active"),
  db.from("seller_profiles").select("user_id",{count:"exact",head:true}).eq("status","pending_review"),
  db.from("marketplace_transactions").select("id",{count:"exact",head:true}).eq("status","disputed"),
  db.from("exchange_handoffs").select("id",{count:"exact",head:true}).eq("status","disputed"),
  db.from("delivery_requests").select("id",{count:"exact",head:true}).eq("status","issue"),
  db.from("conversation_reports").select("id",{count:"exact",head:true}).eq("status","open"),
  db.from("verification_requests").select("id",{count:"exact",head:true}).eq("status","pending")
 ]);
 const value=(i:number)=>counts[i].count??0;
 const issueCount=value(2)+value(3)+value(4);
 const cards=[
  {label:"Active listings",count:value(0),hint:"Currently available",href:"/admin/verifications",icon:PackageCheck,tone:"green"},
  {label:"Seller applications",count:value(1),hint:"Awaiting review",href:"/admin/verifications",icon:Users,tone:"orange"},
  {label:"Issues & disputes",count:issueCount,hint:"Sales, exchanges and deliveries",href:"/admin/issues",icon:AlertCircle,tone:"orange"},
  {label:"Message safety reports",count:value(5),hint:"Awaiting moderation",href:"/admin/message-reports",icon:MessageSquareWarning,tone:"blue"},
  {label:"Verification requests",count:value(6),hint:"Trust checks pending",href:"/admin/verifications",icon:ShieldCheck,tone:"green"},
  {label:"Delivery problems",count:value(4),hint:"Packages needing attention",href:"/admin/issues",icon:Truck,tone:"blue"}
 ];
 return <main className="admin-overview-page"><AdminWorkspaceNav active="overview"/><div className="admin-overview-wrap"><section className="admin-overview-welcome"><div><span>EDUSOKO · ADMINISTRATION</span><h1>Marketplace overview</h1><p>Monitor activity, resolve member concerns and keep the marketplace running safely.</p></div><div className="admin-overview-date"><CheckCircle2 size={15}/> Operations workspace</div></section>
 <section className="admin-overview-section"><div className="admin-overview-section-heading"><div><span>AT A GLANCE</span><h2>What needs your attention</h2></div><Link href="/admin/issues">Open issue monitor <ArrowUpRight size={15}/></Link></div><div className="admin-overview-grid">{cards.map((card,i)=>{const Icon=card.icon;return <Link href={card.href} key={card.label} className="admin-overview-card"><span className={"admin-overview-card-icon "+card.tone}><Icon size={19}/></span><span className="admin-overview-card-label">{card.label}</span><b>{card.count.toLocaleString("en-KE")}</b><small>{card.hint}</small><ArrowUpRight className="admin-overview-card-arrow" size={16}/></Link>;})}</div></section>
 <section className="admin-overview-section"><div className="admin-overview-section-heading"><div><span>WORKSPACES</span><h2>Operations tools</h2></div></div><div className="admin-overview-tools"><Link href="/admin/issues"><AlertCircle/><span><b>Issues & disputes</b><small>Buyer/seller sale and exchange issues, delivery problems, review notes.</small></span><ArrowUpRight/></Link><Link href="/admin/message-reports"><MessageSquareWarning/><span><b>Message reports</b><small>Review reported conversations and moderation evidence.</small></span><ArrowUpRight/></Link><Link href="/admin/deliveries"><Truck/><span><b>Delivery coordination</b><small>Quote optional deliveries and monitor packages.</small></span><ArrowUpRight/></Link><Link href="/admin/verifications"><ClipboardCheck/><span><b>Seller verification</b><small>Review seller and trust verification requests.</small></span><ArrowUpRight/></Link></div></section>
 </div></main>;
}