import {redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import AdminDeliveryQueue from "@/components/admin-delivery-queue";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
export const metadata={title:"Delivery coordination | EduSoko Admin"};
export default async function AdminDeliveryPage(){
 const db=await createClient();if(!db)redirect("/login");const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const [{data:requests,error},{data:activeRiders}]=await Promise.all([
  db.from("delivery_requests").select("id,transaction_id,buyer_id,seller_id,status,quote_kes,quote_payer,quote_note,delivery_payment_status,delivery_payment_reference,created_at,quoted_at,buyer_quote_accepted_at,seller_quote_accepted_at,rider_user_id,rider_name,rider_phone,rider_vehicle,tracking_code").not("status","in",'("cancelled","quote_declined")').order("created_at",{ascending:false}).limit(100),
  db.from("rider_profiles").select("user_id,full_name,phone,vehicle_type,vehicle_registration,service_area").eq("status","active").order("full_name")
 ]);
 if(error)return <main className="admin-review-page"><AdminWorkspaceNav active="deliveries"/><div className="admin-review-wrap"><h1>Delivery queue unavailable</h1><p>Apply the optional delivery and rider management migrations, then refresh.</p></div></main>;
 const ids=(requests||[]).map(x=>x.id),transactionIds=[...new Set((requests||[]).map(x=>x.transaction_id))],userIds=[...new Set((requests||[]).flatMap(x=>[x.buyer_id,x.seller_id]))];
 const [{data:locations},{data:profiles},{data:transactions}]=await Promise.all([
  ids.length?db.from("delivery_locations").select("delivery_request_id,location_type,address_label,landmark,latitude,longitude").in("delivery_request_id",ids):Promise.resolve({data:[]}),
  userIds.length?db.from("profiles").select("id,full_name").in("id",userIds):Promise.resolve({data:[]}),\n  transactionIds.length?db.from("marketplace_transactions").select("id,payment_status").in("id",transactionIds):Promise.resolve({data:[]})
 ]);
 const names=new Map((profiles||[]).map(x=>[x.id,x.full_name||"EduSoko member"]));const paymentStates=new Map((transactions||[]).map(x=>[x.id,x.payment_status]));
 return <main className="admin-review-page"><AdminWorkspaceNav active="deliveries"/><div className="admin-review-wrap"><div className="admin-review-heading"><span>MARKETPLACE OPERATIONS · NAIROBI PILOT</span><h1>Delivery coordination</h1><p>Review private pickup and destination details, quote delivery and assign active registered riders.</p><div style={{display:"flex",gap:16,marginTop:14}}><Link href="/admin/riders">Manage delivery riders →</Link></div></div><AdminDeliveryQueue activeRiders={activeRiders||[]} initialRows={(requests||[]).map(x=>({...x,buyer_name:names.get(x.buyer_id)||"EduSoko member",seller_name:names.get(x.seller_id)||"EduSoko member",product_payment_status:paymentStates.get(x.transaction_id)||"awaiting_buyer",locations:(locations||[]).filter(l=>l.delivery_request_id===x.id)}))}/></div></main>;
}