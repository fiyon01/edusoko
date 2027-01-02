import Link from "next/link";
import {redirect} from "next/navigation";
import {Activity,AlertCircle,ArrowRight,ArrowUpRight,Building2,ClipboardCheck,MessageSquareWarning,PackageCheck,ShieldCheck,Store,Truck,Users,WalletCards} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
export const metadata={title:"Admin overview | EduSoko"};
type Point={key:string;label:string;fees:number;users:number;sellers:number;stores:number;listings:number};
const kes=(n:number)=>"KSh "+Math.round(n).toLocaleString("en-KE");
const keyOf=(d:Date)=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");\nasync function allRows<T>(query:any):Promise<{data:T[];error:any}>{const rows:T[]=[];for(let start=0;;start+=500){const {data,error}=await query.range(start,start+499);if(error)return{data:rows,error};rows.push(...(data??[]));if(!data||data.length<500)return{data:rows,error:null};}}
function Chart({title,description,points,field,money=false}:{title:string;description:string;points:Point[];field:"fees"|"users"|"sellers"|"stores"|"listings";money?:boolean}){
 const max=Math.max(1,...points.map(p=>p[field]));const total=points.reduce((n,p)=>n+p[field],0);
 return <section className="admin-bi-chart"><header><div><h3>{title}</h3><p>{description}</p></div><strong>{money?kes(total):total.toLocaleString("en-KE")}<small>12-month total</small></strong></header><div className="admin-bi-bars" role="img" aria-label={title+" monthly bar chart"}>{points.map(p=><div className="admin-bi-bar-column" key={p.key} title={p.label+": "+(money?kes(p[field]):p[field])}><div className="admin-bi-bar-track"><span style={{height:Math.max(p[field]?4:0,p[field]/max*100)+"%"}}/></div><b>{p[field]?(money?kes(p[field]):p[field].toLocaleString("en-KE")):"—"}</b><small>{p.label.split(" ")[0]}</small></div>)}</div></section>;
}
export default async function AdminOverviewPage(){
 const db=await createClient();if(!db)redirect("/admin/login");const {data:{user}}=await db.auth.getUser();if(!user)redirect("/admin/login");const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const now=new Date(),first=new Date(now.getFullYear(),now.getMonth()-11,1),from=first.toISOString();
 const points:Point[]=Array.from({length:12},(_,i)=>{const d=new Date(first.getFullYear(),first.getMonth()+i,1);return{key:keyOf(d),label:d.toLocaleDateString("en-KE",{month:"short",year:"2-digit"}),fees:0,users:0,sellers:0,stores:0,listings:0};});const map=new Map(points.map(p=>[p.key,p]));
 const [active,pending,sales,exchanges,delivery,reports,verifications,users,sellers,stores,listings,payments,legacy]=await Promise.all([
 db.from("listings").select("id",{count:"exact",head:true}).eq("status","active"),
 db.from("seller_profiles").select("user_id",{count:"exact",head:true}).eq("status","pending_review"),
 db.from("marketplace_transactions").select("id",{count:"exact",head:true}).eq("status","disputed"),
 db.from("exchange_handoffs").select("id",{count:"exact",head:true}).eq("status","disputed"),
 db.from("delivery_requests").select("id",{count:"exact",head:true}).eq("status","issue"),
 db.from("conversation_reports").select("id",{count:"exact",head:true}).eq("status","open"),
 db.from("verification_requests").select("id",{count:"exact",head:true}).eq("status","pending"),
 db.from("profiles").select("created_at").gte("created_at",from),
 db.from("seller_profiles").select("created_at,store_enabled").gte("created_at",from),
 db.from("seller_profiles").select("user_id",{count:"exact",head:true}).eq("store_enabled",true),
 db.from("listings").select("created_at").gte("created_at",from),
 db.from("platform_payment_attempts").select("amount_kes,purpose,paid_at,created_at,connection_fee_payment_id").eq("status","paid").gte("paid_at",from),
 db.from("connection_fee_payments").select("id,amount_kes,paid_at,created_at").eq("provider","mpesa").eq("status","paid").gte("paid_at",from)
 ]);
 for(const r of users.data??[]){const p=map.get(keyOf(new Date(r.created_at)));if(p)p.users++;}
 for(const r of sellers.data??[]){const p=map.get(keyOf(new Date(r.created_at)));if(p){p.sellers++;if(r.store_enabled)p.stores++;}}
 for(const r of listings.data??[]){const p=map.get(keyOf(new Date(r.created_at)));if(p)p.listings++;}
 const mirrored=new Set((payments.data??[]).map(r=>r.connection_fee_payment_id).filter(Boolean));let feeTotal=0;
 for(const r of payments.data??[]){const p=map.get(keyOf(new Date(r.paid_at||r.created_at)));if(p){p.fees+=Number(r.amount_kes||0);feeTotal+=Number(r.amount_kes||0);}}
 for(const r of legacy.data??[]){if(mirrored.has(r.id))continue;const p=map.get(keyOf(new Date(r.paid_at||r.created_at)));if(p){p.fees+=Number(r.amount_kes||0);feeTotal+=Number(r.amount_kes||0);}}
 const c=(r:{count:number|null})=>r.count??0,issues=c(sales)+c(exchanges)+c(delivery),feeError=!!payments.error||!!legacy.error;
 const action=[{label:"Transaction & delivery issues",description:"Buyer and seller concerns that need review",count:issues,href:"/admin/issues",icon:AlertCircle,tone:"orange"},{label:"Message safety reports",description:"Reported messages and member conduct",count:c(reports),href:"/admin/message-reports",icon:MessageSquareWarning,tone:"blue"},{label:"Seller applications",description:"New sellers waiting for approval",count:c(pending),href:"/admin/verifications",icon:Users,tone:"green"},{label:"Verification requests",description:"Trust checks awaiting a decision",count:c(verifications),href:"/admin/verifications",icon:ShieldCheck,tone:"purple"}];
 return <main className="admin-overview-page"><AdminWorkspaceNav active="overview"/><div className="admin-v2-wrap">
 <section className="admin-bi-intro"><div><span className="admin-v2-eyebrow"><Activity size={13}/> EDUSOKO BUSINESS INTELLIGENCE</span><h1>Marketplace performance</h1><p>Track growth, supply, storefront adoption and verified platform collections over time.</p></div><Link href="/admin/finance" className="admin-v2-primary-link">Open finance ledger <ArrowRight size={15}/></Link></section>
 <section className="admin-bi-kpis">
 <article><span><Users size={17}/> New registered members</span><b>{users.error?"—":(users.data?.length??0).toLocaleString("en-KE")}</b><small>Last 12 months</small></article>
 <article><span><Store size={17}/> Active storefronts</span><b>{stores.error?"—":c(stores).toLocaleString("en-KE")}</b><small>Seller profiles with storefront enabled</small></article>
 <article><span><PackageCheck size={17}/> Active listings</span><b>{active.error?"—":c(active).toLocaleString("en-KE")}</b><small>Currently visible marketplace items</small></article>
 <article><span><WalletCards size={17}/> Verified fees collected</span><b>{feeError?"—":kes(feeTotal)}</b><small>Last 12 months · platform fees only</small></article></section>
 <section className="admin-bi-section"><div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">GROWTH & ACTIVITY</span><h2>Monthly performance</h2><p>Compare month by month to spot momentum, slowdowns and marketplace trends.</p></div><span className="admin-bi-period">LAST 12 MONTHS</span></div>
 <div className="admin-bi-chart-grid"><Chart title="Verified platform fees" description="Successful platform payments by payment date. Product payments to sellers are excluded." points={points} field="fees" money/><Chart title="Member registrations" description="New user profiles created each month." points={points} field="users"/><Chart title="Seller registrations" description="Seller profiles created, including setup in progress." points={points} field="sellers"/><Chart title="Store-enabled seller registrations" description="New seller profiles created with a public storefront enabled. The database does not yet record later storefront activation dates." points={points} field="stores"/><Chart title="Listings created" description="New marketplace items listed each month." points={points} field="listings"/></div>
 {([users,sellers,listings,payments,legacy].some(r=>r.error))&&<p className="admin-bi-note">Some monthly series could not be loaded. Check database permissions and table access; affected charts may be incomplete.</p>}</section>
 <section className="admin-v2-section"><div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">PRIORITY QUEUE</span><h2>What needs your attention</h2><p>Start with the items waiting for an administrator.</p></div><span className="admin-v2-live-label"><i/> Live counts</span></div><div className="admin-v2-action-grid">{action.map(item=>{const Icon=item.icon;return <Link href={item.href} key={item.label} className="admin-v2-action-card"><span className={"admin-v2-action-icon "+item.tone}><Icon size={19}/></span><span className="admin-v2-action-copy"><b>{item.label}</b><small>{item.description}</small></span><strong>{item.count.toLocaleString("en-KE")}</strong><ArrowUpRight className="admin-v2-action-arrow" size={16}/></Link>;})}</div></section>
 <section className="admin-v2-section admin-v2-health-section"><div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">MARKETPLACE SNAPSHOT</span><h2>Current operations</h2><p>Live counts for day-to-day oversight.</p></div></div><div className="admin-v2-health-grid">{[{label:"Active listings",value:c(active),icon:PackageCheck},{label:"Sale disputes",value:c(sales),icon:AlertCircle},{label:"Exchange disputes",value:c(exchanges),icon:Users},{label:"Delivery issues",value:c(delivery),icon:Truck}].map(item=>{const Icon=item.icon;return <article key={item.label} className="admin-v2-health-card"><span><Icon size={17}/></span><div><small>{item.label}</small><b>{item.value.toLocaleString("en-KE")}</b></div></article>;})}</div></section>
 <section className="admin-v2-section"><div className="admin-v2-section-heading"><div><span className="admin-v2-eyebrow">WORKSPACES</span><h2>Manage the marketplace</h2><p>Open a focused workspace to investigate a metric or operational issue.</p></div></div><div className="admin-v2-tools-grid">
 <Link href="/admin/sellers"><span className="admin-v2-tool-icon green"><Building2 size={19}/></span><span><b>Seller directory & storefronts</b><small>Review seller profiles, store status and public pages.</small></span><ArrowUpRight size={16}/></Link>
 <Link href="/admin/finance"><span className="admin-v2-tool-icon orange"><WalletCards size={19}/></span><span><b>Payments & finance</b><small>Inspect verified collections and payment records.</small></span><ArrowUpRight size={16}/></Link>
 <Link href="/admin/issues"><span className="admin-v2-tool-icon orange"><AlertCircle size={19}/></span><span><b>Issues & disputes</b><small>Review sale, exchange and delivery concerns.</small></span><ArrowUpRight size={16}/></Link>
 <Link href="/admin/deliveries"><span className="admin-v2-tool-icon blue"><Truck size={19}/></span><span><b>Delivery coordination</b><small>Coordinate optional deliveries and packages.</small></span><ArrowUpRight size={16}/></Link>
 <Link href="/admin/verifications"><span className="admin-v2-tool-icon purple"><ClipboardCheck size={19}/></span><span><b>Seller verification</b><small>Review seller applications and trust checks.</small></span><ArrowUpRight size={16}/></Link></div></section>
 <footer className="admin-v2-footer"><span>EDUSOKO ADMIN</span><span>Measure growth. Improve the marketplace.</span></footer></div></main>;
}