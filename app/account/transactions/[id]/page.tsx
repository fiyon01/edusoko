import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, ReceiptText, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import SaleTransactionActions from "@/components/sale-transaction-actions";
import DeliveryRequestPanel from "@/components/delivery-request-panel";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";

export const metadata = { title: "Sale handover | EduSoko" };

export default async function SaleTransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  if (!supabase) redirect("/login");

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account/transactions/" + id);

  const { data: sellerProfile } = await supabase.from("seller_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  const { data: transaction } = await supabase.from("marketplace_transactions").select("*").eq("id", id).maybeSingle();
  if (!transaction || ![transaction.buyer_id, transaction.seller_id].includes(user.id)) notFound();

  const [{ data: otherProfile }, { data: delivery }, { data: sharedPins }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", transaction.buyer_id === user.id ? transaction.seller_id : transaction.buyer_id).maybeSingle(),
    supabase.from("delivery_requests").select("id,status,quote_kes,quote_payer,quote_note,buyer_quote_accepted_at,seller_quote_accepted_at,seller_package_ready_at,seller_package_ready_note,delivery_payment_status,delivery_payment_reference").eq("transaction_id", id).maybeSingle(),
    transaction.conversation_id
      ? supabase.from("conversation_location_pins").select("id,label,landmark,latitude,longitude,created_by,created_at").eq("conversation_id", transaction.conversation_id).order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);

  const { data: deliveryLocations } = delivery
    ? await supabase.from("delivery_locations").select("location_type,address_label,landmark,latitude,longitude").eq("delivery_request_id", delivery.id)
    : { data: [] as { location_type: "pickup" | "dropoff"; address_label: string; landmark: string; latitude: number | null; longitude: number | null }[] };

  const connectionUnlocked = Boolean(transaction.connection_fee_unlocked_at);
  const isBuyer = transaction.buyer_id === user.id;
  const isClosed = ["completed", "cancelled", "disputed"].includes(transaction.status);

  return (
    <main className="seller-dashboard">
      <SellerWorkspaceNav userId={user.id} isSeller={Boolean(sellerProfile)} active="transactions" />
      <div className="seller-dashboard-main seller-workspace-page-main sale-transaction-page">
        <Link href="/account/transactions" className="sale-back-link"><ArrowLeft size={15} /> All transactions</Link>

        <header className="sale-transaction-heading">
          <div>
            <span className="seller-dashboard-eyebrow">YOUR TRANSACTION</span>
            <h1>{transaction.listing_title || "School essential"}</h1>
            <p>{isBuyer ? "You are buying from" : "You are selling to"} {otherProfile?.full_name || "EduSoko member"}</p>
          </div>
          <strong>KSh {Number(transaction.amount_kes).toLocaleString("en-KE")}</strong>
        </header>

        <section className="sale-transaction-summary" aria-label="Transaction overview">
          <div><span>Payment</span><b>{transaction.payment_status.replaceAll("_", " ")}</b></div>
          <div><span>Item handover</span><b>{transaction.handover_status.replaceAll("_", " ")}</b></div>
          <div><span>Started</span><b>{new Date(transaction.created_at).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</b></div>
        </section>

        {!isClosed && (
          <section className="sale-simple-guide" aria-label="What happens next">
            <h2>Three simple steps</h2>
            <ol>
              <li><span>1</span><div><b>Agree how to receive the item</b><p>Choose collection or request optional motorcycle delivery.</p></div></li>
              <li><span>2</span><div><b>Sort out the item payment</b><p>Pay the seller using the method and timing you both agreed. The seller confirms when the money arrives.</p></div></li>
              <li><span>3</span><div><b>Receive the item</b><p>After the item changes hands, both of you confirm the handover here.</p></div></li>
            </ol>
          </section>
        )}

        {!isClosed && (
          <DeliveryRequestPanel
            transactionId={transaction.id}
            conversationId={transaction.conversation_id || null}
            buyerId={transaction.buyer_id}
            sellerId={transaction.seller_id}
            userId={user.id}
            connectionUnlocked={connectionUnlocked}
            paymentConfirmed={transaction.payment_status === "confirmed"}
            initialDelivery={delivery}
            initialLocations={deliveryLocations || []}
            sharedPins={connectionUnlocked ? sharedPins || [] : []}
          />
        )}

        <section className="seller-dashboard-card sale-transaction-controls">
          <div className="seller-section-heading">
            <div><span className="seller-dashboard-eyebrow">PAYMENT AND RECEIPT</span><h2>Confirm each step</h2></div>
            <ReceiptText size={19} />
          </div>
          <SaleTransactionActions transaction={transaction} userId={user.id} />
        </section>

        <p className="sale-location-note"><MapPin size={15} /> Meet at a safe public place for self-collection. Never share your M-Pesa PIN, OTP or banking password. <ShieldCheck size={15} /></p>
      </div>
    </main>
  );
}
