import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
import AdminContentWorkspace from "@/components/admin-content-workspace";
export const metadata={title:"Homepage content | EduSoko Admin"};
export default async function AdminContentPage(){
 const db=await createClient();if(!db)redirect("/login");
 const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const [{data:settings},{data:offers}]=await Promise.all([
  db.from("marketplace_homepage_settings").select("hero_image_url,hero_headline,hero_description,hero_cta_label,hero_cta_url").eq("id",true).maybeSingle(),
  db.from("marketplace_offer_banners").select("id,title,description,image_url,target_url,is_active,starts_at,ends_at,sort_order,created_at").order("sort_order").order("created_at",{ascending:false})
 ]);
 return <main className="admin-review-page"><AdminWorkspaceNav active="content"/><div className="admin-content-wrap"><AdminContentWorkspace initialSettings={settings||{hero_image_url:null,hero_headline:"Find what they need.",hero_description:"Shop textbooks, uniforms, calculators and more from sellers across Kenya.",hero_cta_label:"Explore listings",hero_cta_url:"/search"}} initialOffers={offers||[]}/></div></main>;
}
