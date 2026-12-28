import { notFound,redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import ConversationThread from "@/components/conversation-thread";
import StartSaleTransactionButton from "@/components/start-sale-transaction-button";
import StartExchangeHandoverButton from "@/components/start-exchange-handover-button";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
export const metadata={title:"Conversation | EduSoko"};
export default async function ConversationPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/messages/"+id);
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 const {data:conversation}=await supabase.from("conversations").select("id,listing_id,buyer_id,seller_id,buyer_last_read_at,seller_last_read_at").eq("id",id).maybeSingle();
 if(!conversation||![conversation.buyer_id,conversation.seller_id].includes(user.id))notFound();
 const otherId=conversation.buyer_id===user.id?conversation.seller_id:conversation.buyer_id;
 const [{data:listing},{data:profile},{data:otherSeller},{data:messages},{data:block},{data:transaction},{data:exchange},{data:feeStatus},{data:otherPresence}]=await Promise.all([
  supabase.from("listings").select("title,listing_type,status").eq("id",conversation.listing_id).maybeSingle(),
  supabase.from("profiles").select("full_name,email_verified,avatar_url").eq("id",otherId).maybeSingle(),
  supabase.from("seller_profiles").select("display_name,store_name,store_enabled,status").eq("user_id",otherId).maybeSingle(),
  supabase.from("messages").select("id,conversation_id,sender_id,client_message_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:false}).limit(200),
  supabase.from("user_blocks").select("id").eq("blocker_id",user.id).eq("blocked_user_id",otherId).maybeSingle(),
  supabase.from("marketplace_transactions").select("id").eq("conversation_id",id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  supabase.from("exchange_handoffs").select("id").eq("conversation_id",id).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  supabase.rpc("connection_fee_status",{p_conversation_id:id}),
  supabase.from("user_presence").select("last_seen_at").eq("user_id",otherId).maybeSingle()
 ]);
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="messages"/><div className="seller-dashboard-main conversation-page-main">{listing?.listing_type==="exchange"&&["active","reserved"].includes(listing.status)&&(conversation.seller_id===user.id||exchange)&&<div className="conversation-transaction-entry">{exchange?<Link href={"/account/exchanges/"+exchange.id}><ReceiptText size={16}/> Open exchange handover <span>Track both members’ confirmations</span></Link>:<><b>Ready to reserve this item for this exchange?</b><small>This creates a shared handover checklist. Both members will be notified and confirm after the physical exchange.</small><StartExchangeHandoverButton conversationId={id} handoverId={null}/></>}</div>}{listing?.listing_type==="sale"&&["active","reserved"].includes(listing.status)&&(conversation.seller_id===user.id||transaction)&&<div className="conversation-transaction-entry">{transaction?<Link href={"/account/transactions/"+transaction.id}><ReceiptText size={16}/> Open sale payment & handover <span>Track payment and both handover confirmations</span></Link>:<><b>Ready to reserve this item for this buyer?</b><small>This reserves the listing and opens a shared transaction checklist. The buyer is notified and both of you can track payment and handover there.</small><StartSaleTransactionButton conversationId={id} transactionId={null}/></>}</div>}<ConversationThread conversationId={id} userId={user.id} otherAvatarUrl={profile?.avatar_url||null} otherName={otherSeller?.status==="approved"?(otherSeller.store_enabled&&otherSeller.store_name?otherSeller.store_name:otherSeller.display_name):profile?.full_name||"EduSoko member"} otherIsSeller={otherSeller?.status==="approved"} otherEmailVerified={Boolean(otherSeller?.status==="approved"&&profile?.email_verified)} productTitle={listing?.title||"Product no longer available"} productHref={"/listings/"+conversation.listing_id} initialMessages={(messages||[]).reverse()} initiallyBlocked={Boolean(block)} otherUserId={otherId} isBuyer={conversation.buyer_id===user.id} feeInitialState={feeStatus?.[0]||null} feeEnabled={Boolean(listing&&["sale","exchange"].includes(listing.listing_type))} initialOtherReadAt={conversation.buyer_id===user.id?conversation.seller_last_read_at:conversation.buyer_last_read_at} initialOtherLastSeenAt={otherPresence?.last_seen_at||null}/></div></main>;
}