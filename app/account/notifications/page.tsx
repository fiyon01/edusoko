import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import NotificationPreferences from "@/components/notification-preferences";
export const metadata={title:"Notification settings | EduSoko"};
export default async function NotificationSettingsPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/notifications");
 return <main className="seller-dashboard"><header className="seller-dashboard-header"><Link href="/" className="account-brand">edu<strong>soko</strong><i>.</i></Link><Link href="/account" className="seller-back-link"><ArrowLeft size={16}/> Dashboard</Link></header><div className="seller-dashboard-main notification-settings-page"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR ACCOUNT PREFERENCES</span><h1>Notification settings</h1><p>Choose which EduSoko updates reach you and where.</p></div></div><section className="seller-dashboard-card"><NotificationPreferences userId={user.id}/></section></div></main>;
}
