import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, MessageCircle, Package } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
export const metadata={title:"Messages | EduSoko"};
export default async function SellerMessagesPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/messages");
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 const {data:rows,error}=await supabase.from("conversations").select("id,listing_id,buyer_id,seller_id,buyer_last_read_at,seller_last_read_at,last_message_at,last_message_preview,last_message_sender_id").or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).order("last_message_at",{ascending:false,nullsFirst:false}).limit(50);
 const conversations=rows||[];const listingIds=[...new Set(conversations.map(c=>c.listing_id))];const otherIds=[...new Set(conversations.map(c=>c.buyer_id===user.id?c.seller_id:c.buyer_id))];
 const [{data:listings},{data:profiles}]=await Promise.all([
  listingIds.length?supabase.from("listings").select("id,title,image_urls").in("id",listingIds):Promise.resolve({data:[]}),
  otherIds.length?supabase.from("profiles").select("id,full_name").in("id",otherIds):Promise.resolve({data:[]})
 ]);
 const listingMap=new Map((listings||[]).map(x=>[x.id,x]));const profileMap=new Map((profiles||[]).map(x=>[x.id,x.full_name]));
 const unread=conversations.filter(c=>{const readAt=c.buyer_id===user.id?c.buyer_last_read_at:c.seller_last_read_at;return Boolean(c.last_message_at&&c.last_message_sender_id!==user.id&&(!readAt||new Date(c.last_message_at)>new Date(readAt)));}).length;
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="messages"/><div className="seller-dashboard-main seller-messages-main">
  <div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">YOUR EDU SOKO INBOX</span><h1>Messages</h1><p>Conversations about products you’re buying, selling or giving away.</p></div><div className="messages-inbox-count"><b>{unread}</b><small>unread</small></div></div>
  {error?<div className="seller-dashboard-card">We couldn’t load your conversations. Please refresh.</div>:!conversations.length?<section className="seller-messages-empty"><span className="seller-messages-icon"><MessageCircle size={27}/></span><span className="seller-dashboard-eyebrow">YOUR INBOX IS READY</span><h2>No conversations yet</h2><p>When you find a product, message its seller to ask about condition, availability, collection or delivery. Your conversation will stay attached to that product.</p><Link href="/search" className="seller-dashboard-primary">Explore products <ArrowRight size={16}/></Link><small>Your messages are private between you and the other member.</small></section>:<section className="messages-inbox-list">{conversations.map(c=>{const listing=listingMap.get(c.listing_id);const otherId=c.buyer_id===user.id?c.seller_id:c.buyer_id;const otherName=profileMap.get(otherId)||"EduSoko member";const last=c.last_message_at?{sender_id:c.last_message_sender_id,body:c.last_message_preview,created_at:c.last_message_at}:null;const readAt=c.buyer_id===user.id?c.buyer_last_read_at:c.seller_last_read_at;const isUnread=Boolean(last&&last.sender_id!==user.id&&(!readAt||new Date(last.created_at)>new Date(readAt)));return <Link href={"/account/messages/"+c.id} key={c.id} className={isUnread?"messages-inbox-row is-unread":"messages-inbox-row"}><div className="messages-product-thumb">{listing?.image_urls?.[0]?<img src={listing.image_urls[0]} alt=""/>:<Package size={21}/>}</div><div className="messages-inbox-copy"><div className="messages-inbox-title"><b>{otherName}</b><time>{last?new Date(last.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short"}):"New"}</time></div><small className="messages-product-title">{listing?.title||"Product no longer available"}</small><p>{last?.sender_id===user.id?"You: ":""}{last?.body||"Conversation started — send the first message."}</p></div>{isUnread&&<span className="messages-unread-indicator"/>}</Link>;})}</section>}
  <div className="messages-safety-note"><MessageCircle size={15}/><span>Keep conversations on EduSoko. Do not share your M-Pesa PIN, passwords or one-time codes.</span></div>
 </div></main>;
}