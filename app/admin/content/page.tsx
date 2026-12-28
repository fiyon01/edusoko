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
  db.from("marketplace_homepage_settings").select("hero_image_url,hero_headline,hero_description,hero_cta_label,hero_cta_url,updated_by,updated_at").eq("id",true).maybeSingle(),
  db.from("marketplace_offer_banners").select("id,title,description,image_url,target_url,is_active,starts_at,ends_at,sort_order,created_at,created_by").order("sort_order").order("created_at",{ascending:false})
 ]);
 const adminIds=[...new Set([settings?.updated_by,...(offers||[]).map((offer:any)=>offer.created_by)].filter(Boolean))] as string[];
 const {data:adminProfiles}=adminIds.length?await db.from("profiles").select("id,full_name").in("id",adminIds):{data:[] as {id:string;full_name:string|null}[]};
 const adminNames=new Map((adminProfiles||[]).map(profile=>[profile.id,profile.full_name||"EduSoko administrator"]));
 const settingsWithAudit={...(settings||{}),updated_by_name:settings?.updated_by?adminNames.get(settings.updated_by)||"EduSoko administrator":null};
 const offersWithAudit=(offers||[]).map(offer=>({...offer,created_by_name:adminNames.get(offer.created_by)||"EduSoko administrator"}));
 return <main className="admin-review-page"><AdminWorkspaceNav active="content"/><div className="admin-content-wrap"><AdminContentWorkspace initialSettings={settingsWithAudit.hero_image_url?settingsWithAudit:{...settingsWithAudit,hero_image_url:null,hero_headline:settingsWithAudit.hero_headline||"Find what they need.",hero_description:settingsWithAudit.hero_description||"Shop textbooks, uniforms, calculators and more from sellers across Kenya.",hero_cta_label:settingsWithAudit.hero_cta_label||"Explore listings",hero_cta_url:settingsWithAudit.hero_cta_url||"/search"}} initialOffers={offersWithAudit}/></div></main>;
}
