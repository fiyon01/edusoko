import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {ArrowLeft,CheckCircle2,Clock3,MapPin,RefreshCw,ShieldAlert} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import ExchangeHandoverActions from "@/components/exchange-handover-actions";
export const metadata={title:"Exchange handover | EduSoko"};
export default async function ExchangePage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/exchanges/"+id);
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 const {data:h}=await supabase.from("exchange_handoffs").select("*").eq("id",id).maybeSingle();
 if(!h||![h.buyer_id,h.seller_id].includes(user.id))notFound();
 const {data:other}=await supabase.from("profiles").select("full_name").eq("id",h.buyer_id===user.id?h.seller_id:h.buyer_id).maybeSingle();
 const seller=h.seller_id===user.id;
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main sale-transaction-page"><Link href="/account/transactions" className="sale-back-link"><ArrowLeft size={15}/> Back to transactions</Link><div className="sale-transaction-heading"><div><span className="seller-dashboard-eyebrow">TWO-WAY EXCHANGE</span><h1>{h.listing_title}</h1><p>{seller?"You are exchanging with":"You are exchanging with"} {other?.full_name||"EduSoko member"}</p></div><RefreshCw size={28}/></div>
 <div className="sale-transaction-summary"><div><span>Your role</span><b>{seller?"Listing owner":"Exchange partner"}</b></div><div><span>Handover</span><b>{h.status.replaceAll("_"," ")}</b></div><div><span>Started</span><b>{new Date(h.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</b></div></div>
 <section className="seller-dashboard-card sale-transaction-instructions"><h2>How this exchange works</h2><ol><li><b>Agree in messages</b><span>Confirm what each person is giving and receiving, and agree a safe collection or delivery plan.</span></li><li><b>Meet and exchange items</b><span>Inspect both items before confirming. EduSoko does not manage delivery or custody.</span></li><li><b>Both confirm</b><span>Each person independently confirms only after the physical exchange has happened. The listing closes after both confirmations.</span></li></ol></section>
 <section className="seller-dashboard-card sale-transaction-controls"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">HANDOVER STATUS</span><h2>Exchange confirmation</h2></div><RefreshCw size={19}/></div><ExchangeHandoverActions handover={h} userId={user.id}/></section>
 <p className="sale-location-note"><MapPin size={15}/> Meet in a safe public place. Inspect the items before confirming. <ShieldAlert size={15}/> Raise an issue if the exchange does not happen as agreed.</p>
 </div></main>;
}
