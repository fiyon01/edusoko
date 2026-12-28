"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, LoaderCircle, MapPin, Truck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Location = { location_type: string; address_label: string; landmark: string; latitude: number | null; longitude: number | null };
type Row = {
  id: string; transaction_id: string; buyer_id: string; seller_id: string; status: string;
  quote_kes: number | null; quote_payer: string; quote_note: string; created_at: string; quoted_at: string | null;
  buyer_quote_accepted_at: string | null; seller_quote_accepted_at: string | null;
  buyer_name: string; seller_name: string; locations: Location[];
};
export default function AdminDeliveryQueue({ initialRows }: { initialRows: Row[] }) {
  const [rows, setRows] = useState(initialRows);
  const [quotes, setQuotes] = useState<Record<string, string>>({});
  const [payers, setPayers] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function quote(row: Row) {
    const amount = Number(quotes[row.id] ?? row.quote_kes ?? 0);
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) { setError("Enter a valid whole-number quote in KSh."); return; }
    const supabase = createClient();
    if (!supabase) { setError("Account services are unavailable."); return; }
    const payer = payers[row.id] ?? row.quote_payer ?? "buyer";
    setBusy(row.id); setError(""); setNotice("");
    const { error: rpcError } = await supabase.rpc("admin_quote_delivery", { p_delivery_request_id: row.id, p_quote_kes: amount, p_quote_payer: payer, p_quote_note: notes[row.id] ?? row.quote_note ?? "" });
    setBusy("");
    if (rpcError) { setError(rpcError.message); return; }
    setRows(current => current.map(item => item.id === row.id ? { ...item, status: "quote_offered", quote_kes: amount, quote_payer: payer, quote_note: notes[row.id] ?? "", buyer_quote_accepted_at: null, seller_quote_accepted_at: null } : item));
    setNotice("Manual delivery quote sent to both participants.");
  }
  function mapLink(location: Location) {
    if (location.latitude == null || location.longitude == null) return null;
    return "https://www.openstreetmap.org/?mlat=" + location.latitude + "&mlon=" + location.longitude + "#map=16/" + location.latitude + "/" + location.longitude;
  }
  return <section className="admin-delivery-queue">
    {error && <p className="admin-message-report-error" role="alert">{error}</p>}
    {notice && <p className="admin-review-notice" role="status">{notice}</p>}
    {!rows.length ? <div className="admin-message-reports-empty"><CheckCircle2 size={25}/><h2>No delivery requests</h2><p>Requests appear here only after a buyer explicitly chooses delivery.</p></div> :
      <div className="admin-message-report-list">{rows.map(row => {
        const pickup = row.locations.find(location => location.location_type === "pickup");
        const dropoff = row.locations.find(location => location.location_type === "dropoff");
        const canQuote = row.status === "awaiting_quote" || row.status === "quote_offered";
        return <article className="admin-message-report-card admin-delivery-card" key={row.id}>
          <div className="admin-message-report-top"><span className="admin-message-report-status status-open"><Truck size={13}/>{row.status.replaceAll("_", " ")}</span><time>{new Date(row.created_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}</time></div>
          <div className="admin-delivery-parties"><div><small>BUYER</small><b>{row.buyer_name}</b></div><div><small>SELLER</small><b>{row.seller_name}</b></div></div>
          <div className="admin-delivery-locations">{[["Pickup", pickup], ["Drop-off", dropoff]].map(([label, location]) => {
            const item = location as Location | undefined;
            return <div key={label as string}><span><MapPin size={15}/>{label as string}</span><b>{item?.address_label || "Location not supplied"}</b>{item?.landmark && <small>{item.landmark}</small>}{item && mapLink(item) && <a href={mapLink(item)!} target="_blank" rel="noreferrer">Open pinned location <ExternalLink size={12}/></a>}{item && !mapLink(item) && <small>No GPS pin supplied</small>}</div>;
          })}</div>
          {row.status === "ready_for_assignment" ? <p className="admin-delivery-ready"><CheckCircle2 size={16}/> Both participants accepted KSh {Number(row.quote_kes).toLocaleString("en-KE")} ({row.quote_payer} pays). Ready for managed rider assignment in the next phase.</p> :
            row.status === "quote_offered" ? <p className="admin-delivery-ready">Quote sent: KSh {Number(row.quote_kes).toLocaleString("en-KE")} ({row.quote_payer} pays) · Buyer {row.buyer_quote_accepted_at ? "accepted" : "pending"} · Seller {row.seller_quote_accepted_at ? "accepted" : "pending"}</p> : null}
          {canQuote && <div className="admin-delivery-quote-form"><h3>{row.status === "quote_offered" ? "Update manual quote" : "Enter manual delivery quote"}</h3><label>Delivery fee (KSh)<input type="number" min="1" max="100000" step="1" value={quotes[row.id] ?? (row.quote_kes ? String(row.quote_kes) : "")} onChange={e => setQuotes(current => ({ ...current, [row.id]: e.target.value }))} placeholder="e.g. 350"/></label><label>Who pays the delivery fee?<select value={payers[row.id] ?? row.quote_payer ?? "buyer"} onChange={e => setPayers(current => ({ ...current, [row.id]: e.target.value }))}><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label><label>Note for buyer and seller <textarea rows={2} maxLength={500} value={notes[row.id] ?? row.quote_note ?? ""} onChange={e => setNotes(current => ({ ...current, [row.id]: e.target.value }))} placeholder="Optional: quote details or expected timing"/></label><button type="button" disabled={busy === row.id} onClick={() => void quote(row)}>{busy === row.id ? <LoaderCircle size={15}/> : <CheckCircle2 size={15}/>} Send quote to both</button></div>}
        </article>;
      })}</div>}
  </section>;
}
