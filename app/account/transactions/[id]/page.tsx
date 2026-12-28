import Link from "next/link";
import { notFound,redirect } from "next/navigation";
import { ArrowLeft, MapPin, ReceiptText, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SaleTransactionActions from "@/components/sale-transaction-actions";
import DeliveryRequestPanel from "@/components/delivery-request-panel";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
export const metadata={title:"Sale handover | EduSoko"};
export default async function SaleTransactionPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const supabase=await createClient();if(!supabase)redirect("/login");
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=/account/transactions/"+id);
 const {data:sellerProfile}=await supabase.from("seller_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 const {data:t}=await supabase.from("marketplace_transactions").select("*").eq("id",id).maybeSingle();
 if(!t||![t.buyer_id,t.seller_id].includes(user.id))notFound();
 const [{data:otherProfile},{data:delivery},{data:feeRows},{data:sharedPins}]=await Promise.all([
  supabase.from("profiles").select("full_name").eq("id",t.buyer_id===user.id?t.seller_id:t.buyer_id).maybeSingle(),
  supabase.from("delivery_requests").select("id,status,quote_kes,quote_payer,quote_note,buyer_quote_accepted_at,seller_quote_accepted_at,seller_package_ready_at,seller_package_ready_note,delivery_payment_status,delivery_payment_reference").eq("transaction_id",id).maybeSingle(),
  supabase.from("connection_fee_payments").select("status,paid_at").eq("listing_id",t.listing_id).eq("buyer_id",t.buyer_id).eq("seller_id",t.seller_id).eq("status","paid").limit(1).maybeSingle(),
  t.conversation_id?supabase.from("conversation_location_pins").select("id,label,landmark,latitude,longitude,created_by,created_at").eq("conversation_id",t.conversation_id).order("created_at",{ascending:false}).limit(20):Promise.resolve({data:[]})
 ]);
 const {data:deliveryLocations}=delivery
  ? await supabase.from("delivery_locations").select("location_type,address_label,landmark,latitude,longitude").eq("delivery_request_id",delivery.id)
  : {data:[] as {location_type:"pickup"|"dropoff";address_label:string;landmark:string;latitude:number|null;longitude:number|null}[]};
 const connectionUnlocked=feeRows?.status==="paid";
 return <main className="seller-dashboard"><SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="transactions"/><div className="seller-dashboard-main seller-workspace-page-main sale-transaction-page"><Link href="/account/transactions" className="sale-back-link"><ArrowLeft size={15}/> All transactions</Link><div className="sale-transaction-heading"><div><span className="seller-dashboard-eyebrow">SALE HANDOVER</span><h1>{t.listing_title||"School essential"}</h1><p>{t.seller_id===user.id?"You are selling to":"You are buying from"} {otherProfile?.full_name||"EduSoko member"}</p></div><strong>KSh {Number(t.amount_kes).toLocaleString("en-KE")}</strong></div>
 <div className="sale-transaction-summary"><div><span>Payment status</span><b>{t.payment_status.replaceAll("_"," ")}</b></div><div><span>Handover status</span><b>{t.handover_status.replaceAll("_"," ")}</b></div><div><span>Transaction started</span><b>{new Date(t.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</b></div></div>
 <section className="seller-dashboard-card sale-transaction-instructions"><h2>How this sale works</h2><ol><li><b>Buyer chooses collection</b><span>Self-collection is the default. The buyer can instead request optional motorcycle delivery. The seller is notified and shares the pickup details needed for the chosen method.</span></li><li><b>Buyer sends payment</b><span>The buyer and seller follow their own agreed payment terms. They may agree on payment before collection, on delivery or another method. EduSoko does not collect the item price.</span></li><li><b>Seller confirms receipt</b><span>If the agreed terms require payment before handover, the seller checks their own account and confirms receipt. Do not confirm money that has not arrived.</span></li><li><b>Both confirm handover</b><span>After the item physically changes hands, the buyer and seller each confirm. The listing is then marked sold.</span></li></ol></section>
 <section className="seller-dashboard-card sale-transaction-controls"><div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">NEXT STEP</span><h2>Payment & handover</h2></div><ReceiptText size={19}/></div><SaleTransactionActions transaction={t} userId={user.id}/></section>
 {!["completed","cancelled","disputed"].includes(t.status) && <DeliveryRequestPanel transactionId={t.id} conversationId={t.conversation_id||null} buyerId={t.buyer_id} sellerId={t.seller_id} userId={user.id} connectionUnlocked={connectionUnlocked} paymentConfirmed={t.payment_status === "confirmed"} initialDelivery={delivery} initialLocations={deliveryLocations||[]} sharedPins={connectionUnlocked?sharedPins||[]:[]}/>}
 <p className="sale-location-note"><MapPin size={15}/> For self-collection, agree on a safe public collection point. Do not share M-Pesa PINs, OTPs or banking passwords. <ShieldCheck size={15}/></p>
 </div></main>;
}
