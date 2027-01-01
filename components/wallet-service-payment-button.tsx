"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoaderCircle, WalletCards } from "lucide-react";

export default function WalletServicePaymentButton({ purpose, targetId, amountKes, onPaid }: {
  purpose: "connection_fee" | "delivery_fee";
  targetId: string;
  amountKes: number;
  onPaid?: (balanceKes: number) => void;
}) {
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void fetch("/api/wallet/balance", { cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(data => { if (alive && data) setBalance(Number(data.balanceKes || 0)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  async function pay() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/wallet/pay", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, targetId })
      });
      const data = await response.json();
      if (response.status === 402) {
        setBalance(Number(data.balanceKes || 0));
        setError("You need KSh " + Number(data.shortfallKes || 0).toLocaleString("en-KE") + " more. Top up or pay directly with M-Pesa.");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Wallet payment failed.");
      setBalance(Number(data.balanceKes || 0));
      onPaid?.(Number(data.balanceKes || 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wallet payment failed.");
    } finally { setBusy(false); }
  }
  if (balance === null) return null;
  return <div className="edu-wallet-service-choice">
    {balance >= amountKes ? <button className="delivery-primary-button" type="button" disabled={busy} onClick={() => void pay()}>
      {busy ? <LoaderCircle size={16}/> : <WalletCards size={16}/>} Pay KSh {amountKes.toLocaleString("en-KE")} from Wallet · KSh {balance.toLocaleString("en-KE")} available
    </button> : <p className="delivery-waiting-note">Wallet balance: KSh {balance.toLocaleString("en-KE")} (KSh {amountKes.toLocaleString("en-KE")} required). <Link href="/account/wallet">Top up wallet</Link> or pay directly with M-Pesa.</p>}
    {error && <p className="delivery-inline-error" role="alert">{error}</p>}
  </div>;
}
