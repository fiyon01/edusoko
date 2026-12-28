"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, LoaderCircle, MapPin, Navigation, PackageCheck, Truck, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Delivery = { id: string; status: string; quote_kes: number | null; quote_payer: string; quote_note: string; buyer_quote_accepted_at: string | null; seller_quote_accepted_at: string | null };
type Location = { location_type: "pickup" | "dropoff"; address_label: string; landmark: string; latitude: number | null; longitude: number | null };
type Props = { transactionId: string; conversationId: string; buyerId: string; sellerId: string; userId: string; connectionUnlocked: boolean; initialDelivery: Delivery | null; initialLocations: Location[] };

function LocationFields({ title, address, setAddress, landmark, setLandmark, latitude, setLatitude, longitude, setLongitude }: {
  title: string; address: string; setAddress: (v: string) => void; landmark: string; setLandmark: (v: string) => void;
  latitude: string; setLatitude: (v: string) => void; longitude: string; setLongitude: (v: string) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  function useCurrentLocation() {
    if (!navigator.geolocation) { setLocationError("This browser does not support location access."); return; }
    setLocating(true); setLocationError("");
    navigator.geolocation.getCurrentPosition(
      position => { setLatitude(position.coords.latitude.toFixed(6)); setLongitude(position.coords.longitude.toFixed(6)); setLocating(false); },
      () => { setLocationError("We couldn't get your location. Allow location access or enter coordinates manually."); setLocating(false); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }
  const lat = Number(latitude), lng = Number(longitude);
  const hasPin = latitude.trim() !== "" && longitude.trim() !== "" && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -4 && lat <= 5 && lng >= 33 && lng <= 42.5;
  const mapUrl = hasPin ? "https://www.openstreetmap.org/export/embed.html?bbox=" + [lng - 0.006, lat - 0.006, lng + 0.006, lat + 0.006].join("%2C") + "&layer=mapnik&marker=" + lat + "%2C" + lng : "";
  return <div className="delivery-location-fields">
    <div className="delivery-location-title"><MapPin size={17}/><b>{title}</b></div>
    <label>Area, estate, building or street<input value={address} onChange={e => setAddress(e.target.value)} maxLength={240} placeholder="e.g. South B, Nairobi" required/></label>
    <label>Nearby landmark or directions <span>(optional)</span><input value={landmark} onChange={e => setLandmark(e.target.value)} maxLength={240} placeholder="e.g. Opposite the shopping centre, blue gate"/></label>
    <button type="button" className="delivery-location-button" onClick={useCurrentLocation} disabled={locating}>{locating ? <LoaderCircle size={15}/> : <Navigation size={15}/>} {locating ? "Getting location…" : "Use my current location"}</button>
    <div className="delivery-coordinate-grid">
      <label>Latitude<input inputMode="decimal" value={latitude} onChange={e => setLatitude(e.target.value)} placeholder="-1.2864"/></label>
      <label>Longitude<input inputMode="decimal" value={longitude} onChange={e => setLongitude(e.target.value)} placeholder="36.8172"/></label>
    </div>
    {locationError && <p className="delivery-inline-error" role="alert">{locationError}</p>}
    {hasPin && <div className="delivery-map-preview"><iframe title={title + " map preview"} src={mapUrl} loading="lazy" referrerPolicy="no-referrer"/><a href={"https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lng + "#map=16/" + lat + "/" + lng} target="_blank" rel="noreferrer">Open map to check this pin</a></div>}
    <p className="delivery-field-hint">Exact coordinates are shared only with the transaction participants and authorised EduSoko operations staff.</p>
  </div>;
}

export default function DeliveryRequestPanel(props: Props) {
  const router = useRouter();
  const isBuyer = props.userId === props.buyerId;
  const [delivery, setDelivery] = useState(props.initialDelivery);
  const [locations, setLocations] = useState(props.initialLocations);
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupLandmark, setPickupLandmark] = useState("");
  const [pickupLatitude, setPickupLatitude] = useState("");
  const [pickupLongitude, setPickupLongitude] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dropoff = locations.find(location => location.location_type === "dropoff");
  const pickup = locations.find(location => location.location_type === "pickup");
  async function run(fn: string, args: Record<string, unknown>) {
    const supabase = createClient();
    if (!supabase) { setError("Account services are unavailable."); return; }
    setBusy(true); setError("");
    const { data, error: rpcError } = await supabase.rpc(fn, args);
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    if (fn === "request_transaction_delivery") {
      setDelivery({ id: data as string, status: "requested", quote_kes: null, quote_payer: "buyer", quote_note: "", buyer_quote_accepted_at: null, seller_quote_accepted_at: null });
      setLocations(current => [...current.filter(item => item.location_type !== "dropoff"), { location_type: "dropoff", address_label: address.trim(), landmark: landmark.trim(), latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null }]);
    } else if (fn === "set_delivery_pickup_location") {
      setLocations(current => [...current.filter(item => item.location_type !== "pickup"), { location_type: "pickup", address_label: pickupAddress.trim(), landmark: pickupLandmark.trim(), latitude: pickupLatitude ? Number(pickupLatitude) : null, longitude: pickupLongitude ? Number(pickupLongitude) : null }]);
      setDelivery(current => current ? { ...current, status: "awaiting_quote" } : current);
    } else if (fn === "respond_to_delivery_quote") {
      if (args.p_accept === false) setDelivery(current => current ? { ...current, status: "quote_declined" } : current);
      else setDelivery(current => current ? { ...current, status: (isBuyer ? current.seller_quote_accepted_at : current.buyer_quote_accepted_at) ? "ready_for_assignment" : "quote_offered", ...(isBuyer ? { buyer_quote_accepted_at: new Date().toISOString() } : { seller_quote_accepted_at: new Date().toISOString() }) } : current);
    } else if (fn === "cancel_delivery_request") setDelivery(current => current ? { ...current, status: "cancelled" } : current);
    router.refresh();
  }
  const active = delivery && !["cancelled", "quote_declined"].includes(delivery.status);
  return <section className="delivery-panel">
    <div className="delivery-panel-heading"><div className="delivery-panel-icon"><Truck size={19}/></div><div><span className="seller-dashboard-eyebrow">OPTIONAL SERVICE</span><h2>Collection & delivery</h2><p>Self-collection is the default. Request a motorcycle delivery only if you need one.</p></div></div>
    {!delivery || !active ? <div className="delivery-self-collection">
      <div><CheckCircle2 size={18}/><div><b>{delivery?.status === "quote_declined" ? "Self-collection remains available" : delivery?.status === "cancelled" ? "Delivery request cancelled" : "Collect it yourself"}</b><span>{delivery?.status === "quote_declined" ? "The delivery quote was declined. You can still arrange collection directly." : delivery?.status === "cancelled" ? "This delivery request was cancelled. Continue with self-collection if you wish." : "No delivery has been booked. Continue with the normal buyer–seller handover."}</span></div></div>
      {isBuyer && (!delivery || delivery.status === "quote_declined") && (props.connectionUnlocked ? <details className="delivery-request-details"><summary><Truck size={16}/> Request motorcycle delivery <span>Optional · Nairobi pilot</span></summary>
        <form onSubmit={e => { e.preventDefault(); void run("request_transaction_delivery", { p_transaction_id: props.transactionId, p_dropoff_address: address, p_dropoff_landmark: landmark, p_latitude: latitude ? Number(latitude) : null, p_longitude: longitude ? Number(longitude) : null }); }}>
          <p className="delivery-form-intro">Tell us where the package should go. EduSoko will coordinate a manual delivery quote. You are not committing to a delivery fee yet.</p>
          <LocationFields title="Your delivery destination" address={address} setAddress={setAddress} landmark={landmark} setLandmark={setLandmark} latitude={latitude} setLatitude={setLatitude} longitude={longitude} setLongitude={setLongitude}/>
          <button className="delivery-primary-button" type="submit" disabled={busy || address.trim().length < 4}>{busy ? <LoaderCircle size={16}/> : <Truck size={16}/>} Send delivery request</button>
        </form>
      </details> : <Link className="delivery-unlock-link" href={"/account/messages/" + props.conversationId}>Unlock private location sharing with the KSh 50 connection fee <span>Open conversation →</span></Link>)}
    </div> : <div className="delivery-active-content">
      <div className="delivery-status-line"><span className={"delivery-status-pill " + delivery.status}>{delivery.status.replaceAll("_", " ")}</span><span>Manual Nairobi quote · No automatic rider booking</span></div>
      <div className="delivery-route-grid">
        <div><span className="delivery-route-dot pickup"/><small>COLLECTION FROM SELLER</small><b>{pickup?.address_label || "Waiting for seller's pickup location"}</b>{pickup?.landmark && <p>{pickup.landmark}</p>}</div>
        <div><span className="delivery-route-dot dropoff"/><small>DELIVER TO BUYER</small><b>{dropoff?.address_label || "Destination saved"}</b>{dropoff?.landmark && <p>{dropoff.landmark}</p>}</div>
      </div>
      {isBuyer && delivery.status === "requested" && <p className="delivery-waiting-note"><Clock3 size={16}/> Your request is sent. The seller needs to provide the package pickup point.</p>}
      {!isBuyer && delivery.status === "requested" && <form className="delivery-pickup-form" onSubmit={e => { e.preventDefault(); void run("set_delivery_pickup_location", { p_delivery_request_id: delivery.id, p_pickup_address: pickupAddress, p_pickup_landmark: pickupLandmark, p_latitude: pickupLatitude ? Number(pickupLatitude) : null, p_longitude: pickupLongitude ? Number(pickupLongitude) : null }); }}>
        <h3>Where should the rider collect the package?</h3>
        <LocationFields title="Your package pickup point" address={pickupAddress} setAddress={setPickupAddress} landmark={pickupLandmark} setLandmark={setPickupLandmark} latitude={pickupLatitude} setLatitude={setPickupLatitude} longitude={pickupLongitude} setLongitude={setPickupLongitude}/>
        <button className="delivery-primary-button" type="submit" disabled={busy || pickupAddress.trim().length < 4}>{busy ? <LoaderCircle size={16}/> : <MapPin size={16}/>} Confirm pickup location</button>
      </form>}
      {delivery.status === "awaiting_quote" && <p className="delivery-waiting-note"><Clock3 size={16}/> Both locations are saved. EduSoko operations will review the route and enter a manual delivery quote.</p>}
      {delivery.status === "quote_offered" && <div className="delivery-quote-card"><span>DELIVERY QUOTE</span><strong>KSh {Number(delivery.quote_kes || 0).toLocaleString("en-KE")}</strong><p>Proposed payer: {delivery.quote_payer === "seller" ? "Seller" : "Buyer"}</p>{delivery.quote_note && <p>{delivery.quote_note}</p>}<small>{delivery.buyer_quote_accepted_at ? "Buyer accepted" : "Buyer response pending"} · {delivery.seller_quote_accepted_at ? "Seller accepted" : "Seller response pending"}</small>{!(isBuyer ? delivery.buyer_quote_accepted_at : delivery.seller_quote_accepted_at) && <div className="delivery-quote-actions"><button type="button" disabled={busy} onClick={() => void run("respond_to_delivery_quote", { p_delivery_request_id: delivery.id, p_accept: true })}>{busy ? <LoaderCircle size={15}/> : <CheckCircle2 size={15}/>} Accept quote</button><button type="button" className="decline" disabled={busy} onClick={() => void run("respond_to_delivery_quote", { p_delivery_request_id: delivery.id, p_accept: false })}><XCircle size={15}/> Decline</button></div>}</div>}
      {delivery.status === "ready_for_assignment" && <div className="delivery-ready-note"><PackageCheck size={18}/><div><b>Delivery agreed</b><span>Both parties accepted the quote. EduSoko operations will coordinate an approved Nairobi rider separately. No rider has been assigned yet.</span></div></div>}
      <button type="button" className="delivery-cancel-button" disabled={busy || delivery.status === "ready_for_assignment"} onClick={() => { if (window.confirm("Cancel the optional delivery request? You can still arrange self-collection.")) void run("cancel_delivery_request", { p_delivery_request_id: delivery.id }); }}>Cancel delivery request</button>
    </div>}
    {error && <p className="delivery-inline-error" role="alert">{error}</p>}
    <p className="delivery-disclaimer">The KSh50 connection fee is separate from delivery. Product payments remain directly between buyer and seller. A delivery request is not a rider booking or proof of payment.</p>
  </section>;
}
