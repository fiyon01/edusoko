import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
import AdminIssuesWorkspace,{type AdminIssue} from "@/components/admin-issues-workspace";
export const metadata={title:"Issues & disputes | EduSoko Admin"};
export default async function AdminIssuesPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const [sales,exchanges,deliveries]=await Promise.all([
  db.from("marketplace_transactions").select("id,listing_title,amount_kes,buyer_id,seller_id,dispute_reason,dispute_details,dispute_raised_by,admin_note,reviewed_at,created_at,payment_status,handover_status").eq("status","disputed").order("updated_at",{ascending:false}).limit(100),
  db.from("exchange_handoffs").select("id,listing_title,buyer_id,seller_id,dispute_reason,dispute_details,dispute_raised_by,admin_note,reviewed_at,created_at").eq("status","disputed").order("created_at",{ascending:false}).limit(100),
  db.from("delivery_requests").select("id,transaction_id,buyer_id,seller_id,delivery_issue_note,delivery_issue_admin_note,delivery_issue_reviewed_at,created_at,tracking_code").eq("status","issue").order("updated_at",{ascending:false}).limit(100)
 ]);
 const errors=[sales.error,exchanges.error,deliveries.error].filter(Boolean);
 if(errors.length)return <main className="admin-review-page"><AdminWorkspaceNav active="issues"/><div className="admin-review-wrap"><h1>Issue monitor unavailable</h1><p>Could not load one or more issue queues. Apply the admin issue monitoring migration and confirm the delivery tracking migration is installed, then refresh.</p><small>{errors.map(e=>e?.message).join(" · ")}</small></div></main>;
 const deliveryIds=(deliveries.data||[]).map(x=>x.id);
 type IssueEvent={delivery_request_id:string;created_by:string;note:string;created_at:string};
 const {data:issueEvents}=deliveryIds.length?await db.from("delivery_tracking_events").select("delivery_request_id,created_by,note,created_at").eq("status","issue").in("delivery_request_id",deliveryIds).order("created_at",{ascending:false}):{data:[] as IssueEvent[]};
 const latestEvent=new Map<string,IssueEvent>();
 for(const event of issueEvents||[])if(!latestEvent.has(event.delivery_request_id))latestEvent.set(event.delivery_request_id,event);
 const userIds=[...new Set([
  ...(sales.data||[]).flatMap(x=>[x.buyer_id,x.seller_id,x.dispute_raised_by].filter(Boolean)),
  ...(exchanges.data||[]).flatMap(x=>[x.buyer_id,x.seller_id,x.dispute_raised_by].filter(Boolean)),
  ...(deliveries.data||[]).flatMap(x=>[x.buyer_id,x.seller_id,latestEvent.get(x.id)?.created_by].filter(Boolean))
 ])] as string[];
 const {data:profiles}=userIds.length?await db.from("profiles").select("id,full_name").in("id",userIds):{data:[] as {id:string;full_name:string|null}[]};
 const names=new Map((profiles||[]).map(x=>[x.id,x.full_name||"EduSoko member"]));
 const reporter=(raisedBy:string|null,buyer:string,seller:string)=>raisedBy===buyer?"Buyer":raisedBy===seller?"Seller":raisedBy?(names.get(raisedBy)||"Rider / operations"):"Not recorded (older issue)";
 const rows:AdminIssue[]=[
  ...(sales.data||[]).map(x=>({id:"sale-"+x.id,kind:"sale" as const,reference_id:x.id,title:x.listing_title,reason:x.dispute_reason||"other",details:x.dispute_details||"",buyer_id:x.buyer_id,seller_id:x.seller_id,buyer_name:names.get(x.buyer_id)||"EduSoko member",seller_name:names.get(x.seller_id)||"EduSoko member",raised_by:x.dispute_raised_by,raised_by_name:reporter(x.dispute_raised_by,x.buyer_id,x.seller_id),created_at:x.created_at,admin_note:x.admin_note,reviewed_at:x.reviewed_at,amount_kes:x.amount_kes,payment_status:x.payment_status,handover_status:x.handover_status,status_label:"Disputed",link:"/account/transactions/"+x.id})),
  ...(exchanges.data||[]).map(x=>({id:"exchange-"+x.id,kind:"exchange" as const,reference_id:x.id,title:x.listing_title,reason:x.dispute_reason||"other",details:x.dispute_details||"",buyer_id:x.buyer_id,seller_id:x.seller_id,buyer_name:names.get(x.buyer_id)||"EduSoko member",seller_name:names.get(x.seller_id)||"EduSoko member",raised_by:x.dispute_raised_by,raised_by_name:reporter(x.dispute_raised_by,x.buyer_id,x.seller_id),created_at:x.created_at,admin_note:x.admin_note,reviewed_at:x.reviewed_at,status_label:"Disputed",link:"/account/exchanges/"+x.id})),
  ...(deliveries.data||[]).map(x=>{const event=latestEvent.get(x.id);const raisedBy=event?.created_by||null;return {id:"delivery-"+x.id,kind:"delivery" as const,reference_id:x.id,title:"Delivery for transaction "+x.transaction_id.slice(0,8),reason:"delivery_issue",details:x.delivery_issue_note||event?.note||"No issue details supplied.",buyer_id:x.buyer_id,seller_id:x.seller_id,buyer_name:names.get(x.buyer_id)||"EduSoko member",seller_name:names.get(x.seller_id)||"EduSoko member",raised_by:raisedBy,raised_by_name:reporter(raisedBy,x.buyer_id,x.seller_id),created_at:event?.created_at||x.created_at,admin_note:x.delivery_issue_admin_note,reviewed_at:x.delivery_issue_reviewed_at,tracking_code:x.tracking_code,status_label:"Needs attention",link:"/account/deliveries"};})
 ].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
 return <main className="admin-review-page"><AdminWorkspaceNav active="issues"/><div className="admin-issues-page-wrap"><div className="admin-issues-page-heading"><span>TRUST, SAFETY & MARKETPLACE OPERATIONS</span><h1>Issues & disputes</h1><p>One place to monitor buyer and seller concerns across sales, exchanges and deliveries. Review the details, record actions and keep a clear follow-up trail.</p></div><AdminIssuesWorkspace initialIssues={rows}/></div></main>;
}