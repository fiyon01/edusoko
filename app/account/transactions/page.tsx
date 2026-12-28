import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ReceiptText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
export const metadata={title:"My transactions | EduSoko"};
export default async function TransactionsPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/transactions");
 const {data:rows,error}=await supabase.from("marketplace_transactions").select("id,listing_id,buyer_id,seller_id,amount_kes,status,payment_status,handover_status,created_at").or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).order("created_at",{ascending:false}).limit(100);
 const listingIds=[...new Set((rows||[]).map(t=>t.listing_id))];
 const {data:listings}=listingIds.length?await supabase.from("listings").select("id,title,image_urls").in("id",listingIds):{data:[] as {id:string;title:string;image_urls:string[]}[]};
 const listingMap=new Map((listings||[]).map(item=>[item.id,item]));
 const statusLabel:Record<string,string>={awaiting_payment:"Awaiting payment",payment_confirmed:"Payment confirmed",completed:"Completed",cancelled:"Cancelled",disputed:"Needs review"};
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">BUYING & SELLING</span><h1>Transactions</h1><p>Track direct payments and item handovers with the other member.</p></div></div>
 {error?<section className="seller-dashboard-card">We couldn’t load your transactions. Please refresh.</section>:!rows?.length?<section className="seller-dashboard-card"><div className="seller-dashboard-empty"><div className="seller-dashboard-empty-icon"><ReceiptText size={23}/></div><h3>No transactions yet</h3><p>When a seller starts a sale arrangement from your conversation, the payment and handover steps will appear here.</p><Link href="/search" className="seller-dashboard-secondary">Explore products <ArrowRight size={15}/></Link></div></section>:<div className="sale-transaction-list">{rows.map(t=>{const item=listingMap.get(t.listing_id);const isSeller=t.seller_id===user.id;return <Link href={"/account/transactions/"+t.id} key={t.id} className="sale-transaction-row"><div className="sale-transaction-thumb">{item?.image_urls?.[0]?<img src={item.image_urls[0]} alt=""/>:<ReceiptText size={21}/>}</div><div className="sale-transaction-row-copy"><b>{item?.title||"School essential"}</b><small>{isSeller?"You are the seller":"You are the buyer"} · {new Date(t.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</small><span>{statusLabel[t.status]||t.status.replaceAll("_"," ")}</span></div><strong>KSh {Number(t.amount_kes).toLocaleString("en-KE")}</strong><ArrowRight size={16}/></Link>;})}</div>}
 </div></main>;
}
