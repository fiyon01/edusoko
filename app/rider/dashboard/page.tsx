import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RiderDashboard from "@/components/rider-dashboard";
export const metadata={title:"Rider dashboard | EduSoko"};
export default async function RiderDashboardPage(){
 const db=await createClient();if(!db)redirect("/rider/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/rider/login");
 const [{data:profile},{data:rider}]=await Promise.all([
  db.from("profiles").select("full_name,account_type").eq("id",user.id).maybeSingle(),
  db.from("rider_profiles").select("full_name,status").eq("user_id",user.id).maybeSingle()
 ]);
 if(profile?.account_type!=="rider"||!rider)redirect("/account");
 const status=rider.status;
 const {data:deliveries}=status==="active"?await db.from("delivery_requests").select("id,transaction_id,status,tracking_code,created_at,rider_name,rider_vehicle,delivery_issue_note").eq("rider_user_id",user.id).order("created_at",{ascending:false}).limit(100):{data:[]};
 const ids=(deliveries||[]).map(x=>x.id);
 const [{data:locations},{data:events}]=await Promise.all([
  ids.length?db.from("delivery_locations").select("delivery_request_id,location_type,address_label,landmark,latitude,longitude").in("delivery_request_id",ids):Promise.resolve({data:[]}),
  ids.length?db.from("delivery_tracking_events").select("id,delivery_request_id,status,note,created_at").in("delivery_request_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[]})
 ]);
 const rows=(deliveries||[]).map(d=>({...d,locations:(locations||[]).filter(l=>l.delivery_request_id===d.id),events:(events||[]).filter(e=>e.delivery_request_id===d.id)}));
 return <RiderDashboard name={rider.full_name||profile?.full_name||"Rider"} status={status} initialRows={rows}/>;
}
