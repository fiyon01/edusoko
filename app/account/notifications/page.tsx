import { redirect } from "next/navigation";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import { createClient } from "@/lib/supabase/server";
import NotificationPreferences from "@/components/notification-preferences";
export const metadata={title:"Notification settings | EduSoko"};
export default async function NotificationSettingsPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/notifications");
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="notifications"/><div className="seller-dashboard-main notification-settings-page seller-workspace-page-main"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR ACCOUNT PREFERENCES</span><h1>Notification settings</h1><p>Choose which EduSoko updates reach you and where.</p></div></div><section className="seller-dashboard-card"><NotificationPreferences userId={user.id}/></section></div></main>;
}
