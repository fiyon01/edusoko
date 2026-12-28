import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminMessageReports from "@/components/admin-message-reports";

export const metadata={title:"Message safety reports | EduSoko Admin"};

export default async function AdminMessageReportsPage(){
 const supabase=await createClient();
 if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await supabase.rpc("is_app_admin");
 if(adminError||!isAdmin)redirect("/account");

 const {data:reports,error}=await supabase.from("conversation_reports")
  .select("id,conversation_id,reporter_id,reported_user_id,message_id,reason,details,status,admin_note,created_at,reviewed_at")
  .order("created_at",{ascending:false}).limit(100);
 if(error)return <main className="admin-review-page"><div className="admin-review-wrap"><h1>Safety queue unavailable</h1><p>Could not load messaging reports. Confirm the messaging safety migration has been applied.</p></div></main>;
 const ids=[...new Set((reports||[]).flatMap(r=>[r.reporter_id,r.reported_user_id]))];
 const {data:profiles}=ids.length?await supabase.from("profiles").select("id,full_name").in("id",ids):{data:[] as {id:string;full_name:string|null}[]};
 const names=new Map((profiles||[]).map(p=>[p.id,p.full_name||"EduSoko member"]));
 return <main className="admin-review-page"><div className="admin-review-wrap"><div className="admin-review-heading"><span>TRUST & SAFETY</span><h1>Messaging reports</h1><p>Review member reports and record moderation outcomes.</p></div><AdminMessageReports initialReports={(reports||[]).map(r=>({...r,reporter_name:names.get(r.reporter_id)||"EduSoko member",reported_name:names.get(r.reported_user_id)||"EduSoko member"}))}/></div></main>;
}
