import Link from "next/link";
import {redirect} from "next/navigation";
import {ArrowRight,ReceiptText,RefreshCw,Truck} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
export const metadata={title:"My transactions | EduSoko"};
export default async function TransactionsPage(){
 const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/transactions");
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 const [{data:rows,error},{data:exchanges, error:exchangeError}]=await Promise.all([
  supabase.from("marketplace_transactions").select("id,listing_title,listing_image_url,buyer_id,seller_id,amount_kes,status,created_at").or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).order("created_at",{ascending:false}).limit(100),
  supabase.from("exchange_handoffs").select("id,listing_title,listing_image_url,buyer_id,seller_id,status,created_at").or("buyer_id.eq."+user.id+",seller_id.eq."+user.id).order("created_at",{ascending:false}).limit(100)
 ]);
 const labels:Record<string,string>={awaiting_payment:"Awaiting payment",payment_confirmed:"Payment confirmed",completed:"Completed",cancelled:"Cancelled",disputed:"Needs review"};
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main"><div className="seller-dashboard-top"><div><span className="seller-dashboard-eyebrow">BUYING & SELLING</span><h1>Transactions</h1><p>Track payments, exchanges and item handovers with other members.</p></div><Link className="buyer-deliveries-shortcut" href="/account/deliveries"><Truck size={16}/> Track my packages <ArrowRight size={14}/></Link></div>
 {error||exchangeError?<section className="seller-dashboard-card">We couldn’t load your transaction history. Please refresh.</section>:null}
 <div className="seller-section-heading" style={{marginTop:20}}><div><span className="seller-dashboard-eyebrow">DIRECT SALES</span><h2>Sales & purchases</h2></div></div>
 {rows?.length?<div className="sale-transaction-list">{rows.map(t=><Link href={"/account/transactions/"+t.id} key={t.id} className="sale-transaction-row"><div className="sale-transaction-thumb">{t.listing_image_url?<img src={t.listing_image_url} alt=""/>:<ReceiptText size={21}/>}</div><div className="sale-transaction-row-copy"><b>{t.listing_title}</b><small>{t.seller_id===user.id?"You are the seller":"You are the buyer"} · {new Date(t.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</small><span>{labels[t.status]||t.status.replaceAll("_"," ")}</span></div><strong>KSh {Number(t.amount_kes).toLocaleString("en-KE")}</strong><ArrowRight size={16}/></Link>)}</div>:<section className="seller-dashboard-card"><p>No sales or purchases yet.</p></section>}
 <div className="seller-section-heading" style={{marginTop:28}}><div><span className="seller-dashboard-eyebrow">ITEM SWAPS</span><h2>Exchange handovers</h2></div></div>
 {exchanges?.length?<div className="sale-transaction-list">{exchanges.map(h=><Link href={"/account/exchanges/"+h.id} key={h.id} className="sale-transaction-row"><div className="sale-transaction-thumb">{h.listing_image_url?<img src={h.listing_image_url} alt=""/>:<RefreshCw size={21}/>}</div><div className="sale-transaction-row-copy"><b>{h.listing_title}</b><small>{h.seller_id===user.id?"You listed this item":"You are the exchange partner"} · {new Date(h.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</small><span>{h.status.replaceAll("_"," ")}</span></div><strong>Exchange</strong><ArrowRight size={16}/></Link>)}</div>:<section className="seller-dashboard-card"><p>No exchange handovers yet.</p></section>}
 </div></main>;
}
