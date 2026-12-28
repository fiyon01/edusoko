import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
import AdminFinanceWorkspace from "@/components/admin-finance-workspace";
export const metadata={title:"Payments & finance | EduSoko Admin"};
export default async function AdminFinancePage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const {data,error}=await db.rpc("admin_platform_financial_overview",{p_from:null,p_to:null});
 const initialData=data||{summary:{connection_collected_kes:0,delivery_collected_kes:0,total_collected_kes:0,connection_paid_count:0,delivery_paid_count:0,paid_count:0,pending_count:0,failed_count:0},payments:[]};
 return <main className="admin-review-page"><AdminWorkspaceNav active="finance"/><div className="admin-content-wrap">{error?<div className="admin-content-alert is-error">Finance data is unavailable. Apply the admin content and finance migration, then refresh.</div>:<AdminFinanceWorkspace initialData={initialData}/>}</div></main>;
}
