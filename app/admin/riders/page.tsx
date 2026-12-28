import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Bike } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import AdminRiderManagement from "@/components/admin-rider-management";
export const metadata={title:"Rider management | EduSoko Admin"};
export default async function AdminRidersPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const {data:riders,error}=await db.from("rider_profiles").select("user_id,full_name,email,phone,vehicle_type,vehicle_registration,service_area,status,created_at").order("created_at",{ascending:false}).limit(200);
 return <main className="admin-review-page"><div className="admin-review-wrap"><div className="admin-review-heading"><span>MARKETPLACE OPERATIONS</span><h1><Bike size={25}/> Rider management</h1><p>Invite approved delivery partners, review registrations and control rider access.</p><div style={{display:"flex",gap:14,marginTop:14}}><Link href="/admin/deliveries"><ArrowLeft size={14}/> Delivery coordination</Link></div></div>{error?<p role="alert">Could not load rider accounts. Apply the rider management migration and refresh.</p>:<AdminRiderManagement initialRiders={riders||[]}/>}</div></main>;
}
