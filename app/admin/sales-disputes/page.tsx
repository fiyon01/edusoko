import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminSaleDisputes from "@/components/admin-sale-disputes";
export const metadata={title:"Sale disputes | EduSoko Admin"};
export default async function AdminSaleDisputesPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await supabase.rpc("is_app_admin");
 if(adminError||!isAdmin)redirect("/account");
 const {data:rows,error}=await supabase.from("marketplace_transactions")
  .select("id,listing_title,amount_kes,buyer_id,seller_id,dispute_reason,dispute_details,admin_note,reviewed_at,created_at,payment_status,handover_status")
  .eq("status","disputed").order("updated_at",{ascending:false}).limit(100);
 if(error)return <main className="admin-review-page"><div className="admin-review-wrap"><h1>Sale dispute queue unavailable</h1><p>Apply the direct sale workflow migration, then refresh.</p></div></main>;
 const ids=[...new Set((rows||[]).flatMap(r=>[r.buyer_id,r.seller_id]))];
 const {data:profiles}=ids.length?await supabase.from("profiles").select("id,full_name").in("id",ids):{data:[] as {id:string;full_name:string|null}[]};
 const names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"EduSoko member"]));
 return <main className="admin-review-page"><div className="admin-review-wrap"><div className="admin-review-heading"><span>MARKETPLACE OPERATIONS</span><h1>Sale disputes</h1><p>Review payment and handover issues. EduSoko does not hold funds; verify claims independently before any resolution.</p></div><AdminSaleDisputes initialRows={(rows||[]).map(r=>({...r,buyer_name:names.get(r.buyer_id)||"EduSoko member",seller_name:names.get(r.seller_id)||"EduSoko member"}))}/></div></main>;
}
