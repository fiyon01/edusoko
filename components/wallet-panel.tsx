"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownToLine, CheckCircle2, Clock3, LoaderCircle, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";

type Entry = { id: string; entry_type: string; direction: string; amount_kes: number; balance_after_kes: number; description: string; created_at: string };
export default function WalletPanel({ initialBalance, initialConnectionCredits, entries }: { initialBalance: number; initialConnectionCredits: number; entries: Entry[] }) {
  const router = useRouter();
  const [balance, setBalance] = useState(initialBalance);
  const [connectionCredits, setConnectionCredits] = useState(initialConnectionCredits);
  const [amount, setAmount] = useState("500");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState(entries);

  useEffect(() => {
    if (!reference) return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch("/api/wallet/deposit-status?reference=" + encodeURIComponent(reference), { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (!active) return;
        if (data.paid) {
          setBalance(Number(data.balanceKes || 0));
          setReference("");
          setMessage("Your KSh " + Number(data.amountKes).toLocaleString("en-KE") + " deposit has been verified and added to your wallet.");
          router.refresh();
        } else if (data.status === "failed") {
          setReference("");
          setError("The M-Pesa payment was not completed. Your wallet has not been charged.");
        }
      } catch { /* Keep polling while the payment outcome is unknown. */ }
    };
    const timer = window.setInterval(() => void check(), 3000);
    void check();
    return () => { active = false; window.clearInterval(timer); };
  }, [reference, router]);

  async function deposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);
    const digits = phone.replace(/\D/g, "");
    if (!Number.isSafeInteger(value) || value < 50 || value > 50000) {
      setError("Enter an amount between KSh 50 and KSh 50,000."); return;
    }
    if (!/^(?:254[17]\d{8}|0[17]\d{8}|[17]\d{8})$/.test(digits)) {
      setError("Enter a valid Safaricom number."); return;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/paystack/charge", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "wallet_deposit", amountKes: value, phone: digits })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start wallet deposit.");
      if (!data.reference) throw new Error("Paystack did not return a deposit reference.");
      setReference(data.reference);
      setMessage(data.message || "Approve the M-Pesa prompt. Your wallet will update after Paystack verifies the deposit.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start wallet deposit.");
    } finally { setBusy(false); }
  }

  return <div className="edu-wallet-layout">
    <section className="seller-dashboard-card edu-wallet-balance-card">
      <div className="edu-wallet-balance-icon"><WalletCards size={22}/></div>
      <span className="seller-dashboard-eyebrow">AVAILABLE CASH BALANCE</span>
      <strong>KSh {balance.toLocaleString("en-KE")}</strong>
      <p>Deposited funds for eligible EduSoko services, including connection fees and motorcycle delivery.</p>
      <small>Reusable connection credits are tracked separately and are not included in this cash balance.</small>
      <div className="edu-wallet-credit-balance"><span>REUSABLE CONNECTION CREDITS</span><strong>KSh {connectionCredits.toLocaleString("en-KE")}</strong><p>Use these credits to pay your KSh 35 share of an eligible new buyer–seller connection. Each credit can be used once.</p></div>
    </section>
    <section className="seller-dashboard-card edu-wallet-deposit-card">
      <div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">ADD MONEY</span><h2>Deposit with M-Pesa</h2></div><ArrowDownToLine size={20}/></div>
      <p>Choose an amount and approve the Paystack M-Pesa prompt. Your balance changes only after the payment is verified.</p>
      <form onSubmit={deposit}>
        <label>Deposit amount (KSh)<input type="number" min="50" max="50000" step="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <div className="edu-wallet-quick-amounts">{[100,200,500,1000,2000].map(v=><button type="button" key={v} className={amount===String(v)?"is-selected":""} onClick={()=>setAmount(String(v))}>KSh {v.toLocaleString("en-KE")}</button>)}</div>
        <label>Safaricom M-Pesa number<input type="tel" inputMode="tel" autoComplete="tel" placeholder="07XX XXX XXX" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
        <button className="edu-wallet-primary" type="submit" disabled={busy||Boolean(reference)}>{busy||reference?<LoaderCircle size={16} className="edu-wallet-spinner"/>:<ArrowDownToLine size={16}/>} {reference?"Waiting for M-Pesa confirmation":busy?"Starting payment…":"Deposit KSh "+(Number(amount)||0).toLocaleString("en-KE")}</button>
      </form>
      {message&&<p className="edu-wallet-message" role="status"><Clock3 size={15}/>{message}</p>}
      {error&&<p className="edu-wallet-error" role="alert">{error}</p>}
    </section>
    <section className="seller-dashboard-card edu-wallet-history">
      <div className="seller-section-heading"><div><span className="seller-dashboard-eyebrow">WALLET ACTIVITY</span><h2>Recent transactions</h2></div></div>
      {history.length===0?<p className="edu-wallet-empty">Your wallet deposits and service payments will appear here.</p>:<div className="edu-wallet-ledger">{history.map(item=><article key={item.id}><span className={item.direction==="credit"?"is-credit":"is-debit"}>{item.direction==="credit"?"+":"−"}</span><div><b>{item.description}</b><small>{new Date(item.created_at).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</small></div><strong className={item.direction==="credit"?"is-credit":"is-debit"}>{item.direction==="credit"?"+":"−"}KSh {Number(item.amount_kes).toLocaleString("en-KE")}</strong></article>)}</div>}
    </section>
  </div>;
}
