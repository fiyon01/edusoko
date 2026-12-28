import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, MessageCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
export const metadata={title:"Messages | EduSoko"};
export default async function SellerMessagesPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/messages");
 const {data:seller}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="messages"/><div className="seller-dashboard-main seller-messages-main"><section className="seller-messages-empty"><span className="seller-messages-icon"><MessageCircle size={27}/></span><span className="seller-dashboard-eyebrow">YOUR EDU SOKO INBOX</span><h1>Good conversations start here.</h1><p>Buyer and seller messaging is the next feature being built. We’re designing it around listing-specific conversations, clear request history and safer handovers.</p><div className="seller-messages-points"><span><ShieldCheck size={16}/> Keep arrangements in one place</span><span><MessageCircle size={16}/> Discuss an item before agreeing</span></div><Link href="/sell/listings" className="seller-dashboard-primary">Manage your listings <ArrowRight size={16}/></Link><small>Messages are not active yet. No messages will be missed while this inbox is being prepared.</small></section></div></main>;
}
