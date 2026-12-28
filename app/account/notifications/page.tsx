import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bell, Settings2 } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import NotificationInbox from "@/components/notification-inbox";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Notifications | EduSoko" };

export default async function NotificationsPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account/notifications");
  const { data: seller } = await supabase.from("seller_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id,type,title,body,href,read_at,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const unreadCount = (notifications || []).filter(item => !item.read_at).length;

  return (
    <main className="seller-dashboard">
      <SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="notifications" />
      <div className="seller-dashboard-main seller-workspace-page-main notification-inbox-page">
        <div className="seller-dashboard-top">
          <div><span className="seller-dashboard-eyebrow">YOUR EDU SOKO UPDATES</span><h1>Notifications</h1><p>Messages, requests and important activity — all in one place.</p></div>
          <div className="notification-inbox-heading-actions">
            <span className="notification-inbox-unread">{unreadCount} unread</span>
            <Link href="/account/settings" className="seller-dashboard-secondary"><Settings2 size={15}/> Preferences</Link>
          </div>
        </div>
        {error ? <section className="seller-dashboard-card">We couldn’t load your notifications. Please refresh.</section> : <NotificationInbox initialItems={notifications || []} />}
        <div className="notification-inbox-help"><Bell size={16}/><span>Control optional email and in-app updates in your account settings.</span><Link href="/account/settings">Open settings <ArrowRight size={14}/></Link></div>
      </div>
    </main>
  );
}
