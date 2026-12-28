import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
export const metadata={title:"Sale disputes | EduSoko Admin"};
export default async function AdminSaleDisputesPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error}=await db.rpc("is_app_admin");if(error||!isAdmin)redirect("/account");
 redirect("/admin/issues");
}