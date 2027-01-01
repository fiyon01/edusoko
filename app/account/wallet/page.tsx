import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import SellerWorkspaceNav from "@/components/seller-workspace-nav";
import WalletPanel from "@/components/wallet-panel";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "EduSoko Wallet" };

export default async function EduSokoWalletPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account/wallet");
  const [{ data: balance }, { data: entries }, { data: seller }, { data: connectionCredits }] = await Promise.all([
    supabase.rpc("edu_wallet_balance"),
    supabase.from("wallet_ledger").select("id,entry_type,direction,amount_kes,balance_after_kes,description,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("seller_profiles").select("user_id").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("connection_fee_credit_balance")
  ]);
  return <main className="seller-dashboard">
    <SellerWorkspaceNav userId={user.id} isSeller={Boolean(seller)} active="wallet"/>
    <div className="seller-dashboard-main seller-workspace-page-main edu-wallet-page">
      <Link href="/account" className="sale-back-link"><ArrowLeft size={15}/> Back to account</Link>
      <header className="edu-wallet-heading"><span className="seller-dashboard-eyebrow">YOUR EDU SOKO ACCOUNT</span><h1>EduSoko Wallet</h1><p>Manage deposits and pay for eligible marketplace services without entering your M-Pesa number every time.</p></header>
      <WalletPanel initialBalance={Number(balance||0)} initialConnectionCredits={Number(connectionCredits||0)} entries={entries||[]}/>
      <p className="edu-wallet-footnote"><ShieldCheck size={16}/> Product payments remain directly between buyer and seller. EduSoko Wallet is for platform services; it does not hold or process the seller’s item-sale proceeds.</p>
    </div>
  </main>;
}
