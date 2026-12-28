import { notFound,redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import ConversationThread from "@/components/conversation-thread";
export const metadata={title:"Conversation | EduSoko"};
export default async function ConversationPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/messages/"+id);
 const {data:conversation}=await supabase.from("conversations").select("id,listing_id,buyer_id,seller_id").eq("id",id).maybeSingle();
 if(!conversation||![conversation.buyer_id,conversation.seller_id].includes(user.id))notFound();
 const otherId=conversation.buyer_id===user.id?conversation.seller_id:conversation.buyer_id;
 const [{data:listing},{data:profile},{data:messages},{data:block}]=await Promise.all([
  supabase.from("listings").select("title").eq("id",conversation.listing_id).maybeSingle(),
  supabase.from("profiles").select("full_name").eq("id",otherId).maybeSingle(),
  supabase.from("messages").select("id,conversation_id,sender_id,client_message_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:false}).limit(200),
  supabase.from("user_blocks").select("id").eq("blocker_id",user.id).eq("blocked_user_id",otherId).maybeSingle()
 ]);
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} active="messages"/><div className="seller-dashboard-main conversation-page-main"><ConversationThread conversationId={id} userId={user.id} otherName={profile?.full_name||"EduSoko member"} productTitle={listing?.title||"Product no longer available"} productHref={"/listings/"+conversation.listing_id} initialMessages={(messages||[]).reverse()} initiallyBlocked={Boolean(block)} otherUserId={otherId}/></div></main>;
}