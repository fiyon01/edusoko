import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowLeft,Truck} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import BuyerDeliveries from "@/components/buyer-deliveries";
export const metadata={title:"My deliveries | EduSoko"};
export default async function MyDeliveriesPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login?next=/account/deliveries");
 const [{data:seller},{data:requests,error}]=await Promise.all([
  db.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle(),
  db.from("delivery_requests").select("id,transaction_id,status,quote_kes,quote_payer,quote_note,created_at,rider_name,rider_phone,rider_vehicle,tracking_code,buyer_received_at,delivery_issue_note").eq("buyer_id",user.id).order("created_at",{ascending:false}).limit(100)
 ]);
 if(error)return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main"><h1>My deliveries</h1><section className="seller-dashboard-card"><h2>Tracking is temporarily unavailable</h2><p>Apply the package tracking migration in Supabase, then refresh this page.</p></section></div></main>;
 const ids=(requests||[]).map(x=>x.id),transactionIds=(requests||[]).map(x=>x.transaction_id);
 const [{data:locations},{data:events},{data:transactions}]=await Promise.all([
  ids.length?db.from("delivery_locations").select("delivery_request_id,location_type,address_label,landmark,latitude,longitude").in("delivery_request_id",ids):Promise.resolve({data:[]}),
  ids.length?db.from("delivery_tracking_events").select("id,delivery_request_id,status,note,created_at").in("delivery_request_id",ids).order("created_at",{ascending:true}):Promise.resolve({data:[]}),
  transactionIds.length?db.from("marketplace_transactions").select("id,listing_title,listing_image_url,amount_kes").in("id",transactionIds):Promise.resolve({data:[]})
 ]);
 const mapped=(requests||[]).map(row=>{const tx=(transactions||[]).find(x=>x.id===row.transaction_id);return {...row,title:tx?.listing_title||"School essential",image:tx?.listing_image_url||null,amount:Number(tx?.amount_kes||0),locations:(locations||[]).filter(x=>x.delivery_request_id===row.id),events:(events||[]).filter(x=>x.delivery_request_id===row.id)};});
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main buyer-deliveries-page"><Link href="/account/transactions" className="sale-back-link"><ArrowLeft size={15}/> Transactions</Link><div className="buyer-deliveries-heading"><div><span className="seller-dashboard-eyebrow">BUYER PACKAGE TRACKING</span><h1>My deliveries</h1><p>Follow your package from rider assignment to your doorstep. Updates appear here as EduSoko coordinates each step.</p></div><span><Truck size={23}/></span></div><BuyerDeliveries initialRows={mapped as never} userId={user.id}/></div></main>;
}
