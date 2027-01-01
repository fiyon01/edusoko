"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, LockKeyhole, LoaderCircle, MapPin, Phone, ShieldCheck, Smartphone, WalletCards, X } from "lucide-react";
import Link from "next/link";

type FeeState = {
  is_unlocked: boolean;
  payment_status: string;
  paid_at: string | null;
  buyer_paid: boolean;
  seller_paid: boolean;
  current_user_paid: boolean;
  unlock_requested: boolean;
  credit_balance_kes: number;
};

export default function ConnectionFeeUnlock({
  conversationId, isBuyer, initialState, open, onClose, onUnlocked,
}: {
  conversationId: string;
  isBuyer: boolean;
  initialState: FeeState | null;
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}) {
  const [state, setState] = useState<FeeState | null>(initialState);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [walletBalance, setWalletBalance] = useState(0);
  const [totalConnectionCredits, setTotalConnectionCredits] = useState(0);
  const [statusLoading, setStatusLoading] = useState(true);
  const hasAttemptedPayment = useRef(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/paystack/status?purpose=connection_fee&id=" + encodeURIComponent(conversationId), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (!data.state) return;
    setState(data.state);
    setTotalConnectionCredits(Number(data.totalConnectionCreditsKes || 0));
    if (data.paid || data.state.is_unlocked) {
      setWaiting(false);
      setMessage("Both payments are confirmed. Contact and private location sharing are now available.");
      onUnlocked();
    } else if (data.state.current_user_paid) {
      setMessage("Your KSh 35 payment is confirmed. Access will open when the other member's payment is verified.");
    } else if (data.state.payment_status === "credited") {
      setWaiting(false);
      setMessage(Number(data.totalConnectionCreditsKes || 0) >= 35
        ? "Your earlier KSh 35 payment is now reusable credit. It cannot be used on this same conversation, but you can use it on a different connection."
        : "Your earlier KSh 35 payment was converted to reusable credit. Check your wallet for its current available balance.");
    } else if (data.paymentStatus === "failed" || data.state.payment_status === "failed" || data.state.payment_status === "expired") {
      setWaiting(false);
      if (hasAttemptedPayment.current) {
        setError("The payment was not completed. You can safely try again.");
      } else {
        // A previous failed attempt is historical state, not an error from
        // opening the modal. Keep it informational until the user retries.
        setMessage("A previous payment attempt was not completed. Enter your M-Pesa number when you're ready to try again.");
      }
    }
  }, [conversationId, onUnlocked]);

  useEffect(() => {
    if (!open) return;
    hasAttemptedPayment.current = false;
    setError("");
    setStatusLoading(true);
    if (state?.is_unlocked) { setStatusLoading(false); return; }
    void refresh().catch(() => {}).finally(() => setStatusLoading(false));
    void fetch("/api/wallet/balance",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(data)setWalletBalance(Number(data.balanceKes||0));}).catch(()=>{});
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [open, state?.is_unlocked, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  async function pay(method: "mpesa" | "wallet" = "mpesa", coverOtherParty = false) {
    hasAttemptedPayment.current = true;
    const hasConnectionCredit = (state?.credit_balance_kes || 0) >= 35;
    if (method === "wallet") {
      setBusy(true); setError(""); setMessage("");
      try {
        const response=await fetch("/api/wallet/pay",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({purpose:"connection_fee",targetId:conversationId})});
        const data=await response.json();
        if(response.status===402){setWalletBalance(Number(data.balanceKes||0));setError("Your wallet has KSh "+Number(data.balanceKes||0).toLocaleString("en-KE")+". Add KSh "+Number(data.shortfallKes||0).toLocaleString("en-KE")+" or pay directly with M-Pesa.");return;}
        if(!response.ok)throw new Error(data.error||"Wallet payment failed.");
        setWalletBalance(Number(data.balanceKes||0)); await refresh(); setMessage(data.status==="credit_applied"?"Your connection credit was applied.":"KSh 35 was paid from your EduSoko Wallet.");
      }catch(e){setError(e instanceof Error?e.message:"Wallet payment failed.");}finally{setBusy(false);} return;
    }
    const subscriberNumber = phone.replace(/\D/g, "");
    if (!hasConnectionCredit && !/^[17]\d{8}$/.test(subscriberNumber)) {
      setError("Enter the 9 digits after +254, e.g. 798987625.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/paystack/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "connection_fee",
          conversationId,
          ...(hasConnectionCredit ? {} : { phone: subscriberNumber }),
          ...(coverOtherParty ? { coverOtherParty: true } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start payment.");
      if (data.unlocked) {
        await refresh();
        return;
      }
      if (data.credited) {
        setWaiting(false);
        await refresh();
        setMessage("Your KSh 35 connection credit has been applied. No M-Pesa payment was needed; access opens when the other member pays.");
        return;
      }
      setWaiting(true);
      setMessage(data.message || "Check your phone for the M-Pesa prompt.");
    } catch (e) {
      const failure = e instanceof Error ? e.message : "Payment could not be started.";
      if (failure.includes("No reusable KSh 35 credit is eligible for this conversation")) {
        setState(previous => previous ? { ...previous, credit_balance_kes: 0 } : previous);
        setError("");
        setMessage("Your KSh 35 credit is still in your wallet, but it cannot be used on this same conversation. Enter your Safaricom number to pay here, or use the credit on a different connection.");
      } else {
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const buyerPaid = Boolean(state?.buyer_paid);
  const sellerPaid = Boolean(state?.seller_paid);
  const currentPaid = Boolean(state?.current_user_paid);
  const coverSellerAvailable = isBuyer && buyerPaid && !sellerPaid && Boolean(state?.paid_at) &&
    Date.now() - new Date(state!.paid_at as string).getTime() >= 15 * 60 * 1000;

  return (
    <div className="connection-unlock-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="connection-unlock-dialog" role="dialog" aria-modal="true" aria-labelledby="connection-unlock-title" aria-describedby="connection-unlock-description">
        <header className="connection-unlock-header">
          <div className="connection-unlock-brand">
            <span className="connection-unlock-brand-icon"><LockKeyhole size={17} /></span>
            <span><b>EDUSOKO</b><small>SECURE CONNECTION</small></span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close payment window"><X size={19} /></button>
        </header>

        {state?.is_unlocked ? (
          <div className="connection-unlock-success">
            <span className="connection-unlock-success-icon"><CheckCircle2 size={30} /></span>
            <span className="connection-unlock-eyebrow">BOTH PAYMENTS CONFIRMED</span>
            <h2 id="connection-unlock-title">You&apos;re connected</h2>
            <p>Phone contact, optional WhatsApp and private location sharing are now available in this conversation.</p>
            <button type="button" onClick={onClose}>Continue to conversation</button>
          </div>
        ) : (
          <>
            <div className="connection-unlock-copy">
              <span className="connection-unlock-eyebrow">BUYER + SELLER CONNECTION</span>
              <h2 id="connection-unlock-title">Connect directly when ready</h2>
              <p id="connection-unlock-description">Each person pays KSh 35 once. The fee helps fund EduSoko&apos;s secure messaging, payment checks and handover tools. We verify both payments before contact and private locations open. If only one person pays, their KSh 35 becomes reusable credit for another connection after 24 hours. Product questions and negotiation stay free.</p>
            </div>

            <div className="connection-unlock-price">
              <div><small>YOUR ONE-TIME CONTRIBUTION</small><strong>KSh 35</strong></div>
              <span><ShieldCheck size={16} /> Secure M-Pesa payment</span>
            </div>

            {(state?.credit_balance_kes || 0) >= 35 ? (
              <div className="connection-unlock-credit-note">
                <CheckCircle2 size={16} />
                <span><b>KSh {state?.credit_balance_kes} reusable credit available for this connection</b><small>We will apply it automatically. No M-Pesa prompt is needed.</small></span>
              </div>
            ) : totalConnectionCredits >= 35 ? (
              <div className="connection-unlock-credit-note">
                <WalletCards size={16} />
                <span><b>KSh {totalConnectionCredits} reusable credit in your wallet</b><small>This credit came from this conversation, so it cannot unlock this same conversation. You can use it on a different buyer–seller connection.</small></span>
              </div>
            ) : null}

            <div className="connection-unlock-benefits">
              <div><Phone size={17} /><span><b>Direct contact</b><small>Seller&apos;s phone number and optional WhatsApp</small></span></div>
              <div><MapPin size={17} /><span><b>Private locations</b><small>Share pickup pins and temporary live location</small></span></div>
            </div>

            <div className="connection-unlock-progress" aria-label="Payment progress">
              <div className={buyerPaid ? "is-paid" : ""}><span>{buyerPaid ? <CheckCircle2 size={15} /> : <LockKeyhole size={15} />}</span><b>Buyer</b><small>{buyerPaid ? "KSh 35 confirmed" : "KSh 35 pending"}</small></div>
              <div className={sellerPaid ? "is-paid" : ""}><span>{sellerPaid ? <CheckCircle2 size={15} /> : <LockKeyhole size={15} />}</span><b>Seller</b><small>{sellerPaid ? "KSh 35 confirmed" : "KSh 35 pending"}</small></div>
            </div>

            {statusLoading ? (
              <div className="connection-unlock-status" role="status"><LoaderCircle size={16} className="connection-unlock-spinner" /><span><b>Checking payment options</b><small>Confirming which credits can be used for this conversation.</small></span></div>
            ) : currentPaid ? (
              <div className="connection-unlock-seller-note">
                <CheckCircle2 size={16} />
                <span>{sellerPaid ? "Both payments confirmed." : "Your KSh 35 is confirmed. Waiting for the seller."}</span>
                {coverSellerAvailable && (
                  <div className="connection-unlock-cover-seller">
                    <label htmlFor="connection-cover-phone">Cover seller&apos;s KSh 35</label>
                    <div className="connection-unlock-phone-field">
                      <span><Smartphone size={17} /> +254</span>
                      <input id="connection-cover-phone" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, "").replace(/^254/, "").replace(/^0/, "").slice(0, 9))} placeholder="7XX XXX XXX" inputMode="numeric" maxLength={9} />
                    </div>
                    <button className="connection-unlock-pay" type="button" onClick={() => void pay("mpesa", true)} disabled={busy || waiting || !/^[17]\d{8}$/.test(phone)}>
                      {busy ? <LoaderCircle size={17} className="connection-unlock-spinner" /> : <LockKeyhole size={16} />}
                      {busy ? "Starting payment…" : "Pay seller&apos;s KSh 35"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="connection-unlock-form">
                {(state?.credit_balance_kes || 0) < 35 && <>
                  <label htmlFor="connection-unlock-phone">M-Pesa phone number</label>
                  <div className="connection-unlock-phone-field">
                    <span><Smartphone size={17} /> +254</span>
                    <input
                      id="connection-unlock-phone"
                      value={phone}
                      onChange={e => {
                        const digits = e.target.value.replace(/\D/g, "");
                        if (/^254[17]\d{8}$/.test(digits)) {
                          setPhone(digits.slice(3));
                        } else if (/^0[17]\d{8}$/.test(digits)) {
                          setPhone(digits.slice(1));
                        } else {
                          setPhone(digits.slice(0, 10));
                        }
                      }}
                      placeholder="7XX XXX XXX"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      aria-describedby="connection-unlock-phone-help"
                      aria-invalid={phone.length > 0 && !/^[17]\d{8}$/.test(phone)}
                      maxLength={12}
                    />
                  </div>
                  <small id="connection-unlock-phone-help">Enter 9 digits after +254. You can also paste a number beginning with 07, 01 or +254.</small>
                </>}
                <>{walletBalance >= 35 && (state?.credit_balance_kes || 0) < 35 && <button className="connection-unlock-pay" type="button" onClick={() => void pay("wallet")} disabled={busy || waiting}>{busy ? <LoaderCircle size={17} className="connection-unlock-spinner" /> : <WalletCards size={16}/>}Pay KSh 35 from EduSoko Wallet · KSh {walletBalance.toLocaleString("en-KE")} available</button>}<button className="connection-unlock-pay connection-unlock-pay-mpesa" type="button" onClick={() => void pay("mpesa")} disabled={statusLoading || busy || waiting || (!phone.trim() && (state?.credit_balance_kes || 0) < 35)}>{busy || waiting ? <LoaderCircle size={17} className="connection-unlock-spinner" /> : <LockKeyhole size={16} />}{waiting ? "Waiting for M-Pesa confirmation" : busy ? "Applying payment…" : (state?.credit_balance_kes || 0) >= 35 ? "Use KSh 35 connection credit" : "Pay KSh 35 directly with M-Pesa"}</button>{walletBalance < 35 && <p className="connection-unlock-message">Wallet balance: KSh {walletBalance.toLocaleString("en-KE")}. <Link href="/account/wallet">Top up wallet</Link> or pay directly through M-Pesa.</p>}</>
              </div>
            )}

            {waiting && <div className="connection-unlock-status" role="status"><LoaderCircle size={16} /><span><b>Check your phone</b><small>Approve the M-Pesa prompt. We will verify your payment and wait for the other member&apos;s payment.</small></span></div>}
            {error && <p className="connection-unlock-error" role="alert">{error}</p>}
            {message && !waiting && <p className="connection-unlock-message" role="status">{message}</p>}

            <footer className="connection-unlock-footer">
              <ShieldCheck size={15} />
              <span>EduSoko verifies both KSh 35 payments. Product payment remains directly between buyer and seller.</span>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
