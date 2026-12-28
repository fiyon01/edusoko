"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, LockKeyhole, LoaderCircle, MapPin, Phone, ShieldCheck, Smartphone, X } from "lucide-react";

type FeeState = { is_unlocked: boolean; payment_status: string; paid_at: string | null };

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

  const refresh = useCallback(async () => {
    const response = await fetch("/api/paystack/status?purpose=connection_fee&id=" + encodeURIComponent(conversationId), { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (!data.state) return;
    setState(data.state);
    if (data.paid || data.state.is_unlocked) {
      setWaiting(false);
      setMessage("Payment received. Contact and location sharing are now available.");
      onUnlocked();
    } else if (data.paymentStatus === "failed" || data.state.payment_status === "failed" || data.state.payment_status === "expired") {
      setWaiting(false);
      setError("The payment was not completed. You can safely try again.");
    }
  }, [conversationId, onUnlocked]);

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [waiting, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  async function pay() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/paystack/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "connection_fee", conversationId, phone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start payment.");
      if (data.unlocked) {
        await refresh();
        return;
      }
      setWaiting(true);
      setMessage(data.message || "Check your phone for the M-Pesa prompt.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment could not be started.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="connection-unlock-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="connection-unlock-dialog" role="dialog" aria-modal="true" aria-labelledby="connection-unlock-title" aria-describedby="connection-unlock-description">
        <header className="connection-unlock-header">
          <div className="connection-unlock-brand">
            <span className="connection-unlock-brand-icon"><LockKeyhole size={17} /></span>
            <span><b>EDUSOKO</b><small>SECURE CHECKOUT</small></span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close payment window"><X size={19} /></button>
        </header>

        {state?.is_unlocked ? (
          <div className="connection-unlock-success">
            <span className="connection-unlock-success-icon"><CheckCircle2 size={30} /></span>
            <span className="connection-unlock-eyebrow">PAYMENT CONFIRMED</span>
            <h2 id="connection-unlock-title">You&apos;re connected</h2>
            <p>Contact details and private location sharing are now available in this conversation.</p>
            <button type="button" onClick={onClose}>Continue to conversation</button>
          </div>
        ) : (
          <>
            <div className="connection-unlock-copy">
              <span className="connection-unlock-eyebrow">CONNECT WITH THE SELLER</span>
              <h2 id="connection-unlock-title">Make the handover easier</h2>
              <p id="connection-unlock-description">Unlock direct contact and private location sharing when you&apos;re ready. You can keep messaging for free.</p>
            </div>

            <div className="connection-unlock-price">
              <div><small>ONE-TIME CONNECTION FEE</small><strong>KSh 50</strong></div>
              <span><ShieldCheck size={16} /> Secure payment</span>
            </div>

            <div className="connection-unlock-benefits">
              <div><Phone size={17} /><span><b>Share contact details</b><small>Phone number and WhatsApp</small></span></div>
              <div><MapPin size={17} /><span><b>Share private locations</b><small>Agree on a safe pickup point</small></span></div>
            </div>

            {isBuyer ? (
              <div className="connection-unlock-form">
                <label htmlFor="connection-unlock-phone">M-Pesa phone number</label>
                <div className="connection-unlock-phone-field">
                  <span><Smartphone size={17} /> +254</span>
                  <input
                    id="connection-unlock-phone"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="7XX XXX XXX"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-describedby="connection-unlock-phone-help"
                  />
                </div>
                <small id="connection-unlock-phone-help">Use the Safaricom number that should receive the payment prompt.</small>
                <button className="connection-unlock-pay" type="button" onClick={() => void pay()} disabled={busy || waiting || !phone.trim()}>
                  {busy || waiting ? <LoaderCircle size={17} className="connection-unlock-spinner" /> : <LockKeyhole size={16} />}
                  {waiting ? "Waiting for M-Pesa confirmation" : busy ? "Starting secure payment…" : "Pay KSh 50"}
                </button>
              </div>
            ) : (
              <div className="connection-unlock-seller-note"><LockKeyhole size={16} /><span>The buyer pays this one-time fee. You do not need to pay to receive contact-sharing access.</span></div>
            )}

            {waiting && <div className="connection-unlock-status" role="status"><LoaderCircle size={16} /><span><b>Check your phone</b><small>Approve the M-Pesa prompt. Keep this window open while we confirm your payment.</small></span></div>}
            {error && <p className="connection-unlock-error" role="alert">{error}</p>}
            {message && !waiting && <p className="connection-unlock-message" role="status">{message}</p>}

            <footer className="connection-unlock-footer">
              <ShieldCheck size={15} />
              <span>Payment is verified before access is unlocked. Item payment remains directly between buyer and seller.</span>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
