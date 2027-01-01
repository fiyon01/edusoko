"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Clock3, LoaderCircle, MapPin, MessageCircle, Navigation, Phone, Radio, StopCircle, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import LocationMapPicker from "@/components/location-map-picker";

type Pin = { id: string; label: string; landmark: string; latitude: number; longitude: number; created_by: string; created_at: string };
type LiveLocation = { conversation_id: string; user_id: string; latitude: number; longitude: number; expires_at: string; updated_at: string };

function mapEmbed(latitude: number, longitude: number) {
  const box = [longitude - 0.006, latitude - 0.006, longitude + 0.006, latitude + 0.006].join("%2C");
  return "https://www.openstreetmap.org/export/embed.html?bbox=" + box + "&layer=mapnik&marker=" + latitude + "%2C" + longitude;
}
function mapLink(latitude: number, longitude: number) {
  return "https://www.openstreetmap.org/?mlat=" + latitude + "&mlon=" + longitude + "#map=16/" + latitude + "/" + longitude;
}
function whatsappPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^0[17][0-9]{8}$/.test(digits)) return "254" + digits.slice(1);
  if (/^254[17][0-9]{8}$/.test(digits)) return digits;
  if (/^[17][0-9]{8}$/.test(digits)) return "254" + digits;
  return null;
}
function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) {
      reject(new Error("Location access requires a secure HTTPS connection. Open EduSoko using its https:// address."));
      return;
    }
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser does not support GPS location. Try a recent version of Chrome, Firefox or Safari."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      positionError => {
        const message = positionError.code === positionError.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access for EduSoko in your browser's site settings, then try again."
          : positionError.code === positionError.POSITION_UNAVAILABLE
            ? "Your device could not determine its location. Turn on device location services and check your GPS signal."
            : "Finding your location timed out. Move somewhere with a clearer GPS signal and try again.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }
    );
  });
}

export default function ConversationLocationSharing({ conversationId, userId, otherUserId, otherName, isBuyer, unlocked, sellerPhone }: {
  conversationId: string; userId: string; otherUserId: string; otherName: string; isBuyer: boolean; unlocked: boolean; sellerPhone: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pins, setPins] = useState<Pin[]>([]);
  const [live, setLive] = useState<LiveLocation[]>([]);
  const [label, setLabel] = useState("");
  const [landmark, setLandmark] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [duration, setDuration] = useState("15");
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState(false);
  const expiryTimer = useRef<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const watchId = useRef<number | null>(null);
  const lastUpdate = useRef(0);

  const loadLocations = useCallback(async () => {
    const db = createClient();
    if (!db) return;
    const now = new Date().toISOString();
    const [pinResult, liveResult] = await Promise.all([
      db.from("conversation_location_pins").select("id,label,landmark,latitude,longitude,created_by,created_at").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(20),
      db.from("conversation_live_locations").select("conversation_id,user_id,latitude,longitude,expires_at,updated_at").eq("conversation_id", conversationId).gt("expires_at", now),
    ]);
    if (!pinResult.error && pinResult.data) setPins(pinResult.data as Pin[]);
    if (!liveResult.error && liveResult.data) setLive(liveResult.data as LiveLocation[]);
  }, [conversationId]);

  useEffect(() => {
    if (!unlocked) return;
    void loadLocations();
    const db = createClient();
    if (!db) return;
    const channel = db.channel("edusoko-location-sharing:" + conversationId)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_location_pins", filter: "conversation_id=eq." + conversationId }, () => { void loadLocations(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_live_locations", filter: "conversation_id=eq." + conversationId }, () => { void loadLocations(); })
      .subscribe();
    const refresh = window.setInterval(() => { void loadLocations(); }, 15000);
    return () => {
      window.clearInterval(refresh);
      void db.removeChannel(channel);
      if (watchId.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId.current);
        void db.rpc("stop_conversation_live_location", { p_conversation_id: conversationId });
      }
      if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current);
    };
  }, [conversationId, loadLocations, unlocked]);

  async function askForPickupLocation() {
    const db = createClient(); if (!db) return;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    const clientId = hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
    setBusy(true); setError(""); setNotice("");
    const { error: sendError } = await db.rpc("send_conversation_message", {
      p_conversation_id: conversationId,
      p_body: "Could you please share your pickup location pin here? I may need directions to find the collection point.",
      p_client_message_id: clientId,
    });
    setBusy(false);
    if (sendError) { setError(sendError.message); return; }
    setNotice("Your request for the pickup location was sent to the seller.");
  }

  async function getMyLocation() {
    setBusy(true); setError("");
    try {
      const position = await getPosition();
      setLatitude(position.coords.latitude.toFixed(6));
      setLongitude(position.coords.longitude.toFixed(6));
      if (!label.trim()) setLabel("My current location");
      setNotice("Your location is ready. Review the pin details before sharing.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to access your location."); }
    finally { setBusy(false); }
  }

  async function sharePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lat = Number(latitude), lng = Number(longitude);
    if (label.trim().length < 3 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -5.5 || lat > 5.5 || lng < 33 || lng > 42.5) {
      setError("Enter a location name and valid Kenya map coordinates, or use your current location."); return;
    }
    const db = createClient(); if (!db) return;
    setBusy(true); setError(""); setNotice("");
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    const clientMessageId = hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
    const { error: rpcError } = await db.rpc("share_conversation_location_pin_and_message", {
      p_conversation_id: conversationId, p_label: label.trim(), p_landmark: landmark.trim(),
      p_latitude: lat, p_longitude: lng, p_client_message_id: clientMessageId,
    });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setLabel(""); setLandmark(""); setLatitude(""); setLongitude("");
    setExpanded(false);
    await loadLocations();
  }

  async function startLiveLocation() {
    const db = createClient(); if (!db) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const position = await getPosition();
      const lat = position.coords.latitude, lng = position.coords.longitude;
      const { error: rpcError } = await db.rpc("start_conversation_live_location", {
        p_conversation_id: conversationId, p_latitude: lat, p_longitude: lng, p_duration_minutes: Number(duration),
      });
      if (rpcError) throw new Error(rpcError.message);
      const messageBytes = new Uint8Array(16);
      crypto.getRandomValues(messageBytes);
      messageBytes[6] = (messageBytes[6] & 15) | 64;
      messageBytes[8] = (messageBytes[8] & 63) | 128;
      const messageHex = Array.from(messageBytes, value => value.toString(16).padStart(2, "0")).join("");
      const clientMessageId = messageHex.slice(0, 8) + "-" + messageHex.slice(8, 12) + "-" + messageHex.slice(12, 16) + "-" + messageHex.slice(16, 20) + "-" + messageHex.slice(20);
      const { error: messageError } = await db.rpc("send_conversation_message", {
        p_conversation_id: conversationId,
        p_body: "📍 I'm sharing my live location for " + duration + " minutes. Open the live location card in this conversation to follow my updates.",
        p_client_message_id: clientMessageId,
      });
      if (messageError) setError("Live location is active, but the chat notification could not be sent. The other person can still see it when they open this conversation.");
      setTracking(true); lastUpdate.current = Date.now();
      if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current);
      expiryTimer.current = window.setTimeout(() => {
        if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        setTracking(false);
        setNotice("Your live location sharing period has ended.");
        void loadLocations();
      }, Number(duration) * 60 * 1000);
      watchId.current = navigator.geolocation.watchPosition(async next => {
        if (Date.now() - lastUpdate.current < 8000) return;
        lastUpdate.current = Date.now();
        const { error: updateError } = await db.rpc("update_conversation_live_location", {
          p_conversation_id: conversationId, p_latitude: next.coords.latitude, p_longitude: next.coords.longitude,
        });
        if (updateError) setError("Live location updates paused: " + updateError.message);
      }, () => setError("Your device stopped providing location updates. Check location permission."), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      setNotice("Live location is being shared with " + otherName + ". You can stop it at any time.");
      await loadLocations();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start live location sharing."); }
    finally { setBusy(false); }
  }

  async function removePin(pinId: string) {
    const db = createClient(); if (!db) return;
    if (!window.confirm("Remove this pinned location from the conversation?")) return;
    setBusy(true); setError("");
    const { error: rpcError } = await db.rpc("delete_conversation_location_pin", { p_pin_id: pinId });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setPins(current => current.filter(pin => pin.id !== pinId));
    setNotice("Pinned location removed.");
  }

  async function stopLiveLocation() {
    const db = createClient(); if (!db) return;
    setBusy(true); setError("");
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    if (expiryTimer.current !== null) window.clearTimeout(expiryTimer.current);
    expiryTimer.current = null;
    const { error: rpcError } = await db.rpc("stop_conversation_live_location", { p_conversation_id: conversationId });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setTracking(false); setNotice("Live location sharing stopped."); await loadLocations();
  }

  const sellerWhatsapp = sellerPhone ? whatsappPhone(sellerPhone) : null;
  const activeOther = live.find(item => item.user_id === otherUserId);
  const activeMine = live.find(item => item.user_id === userId);
  const otherLocationStale = Boolean(activeOther && Date.now() - new Date(activeOther.updated_at).getTime() > 30000);
  return <>
    <button type="button" className="conversation-share-tools-trigger" onClick={() => setExpanded(true)} aria-haspopup="dialog">
      <span className="conversation-share-tools-trigger-icon"><MapPin size={17}/></span>
      <span><b>Contact & location</b><small>Phone, WhatsApp and pickup directions</small></span>
      <span className="conversation-share-tools-trigger-action">Open <ChevronDown size={15}/></span>
    </button>
    {(activeMine || tracking || activeOther) && <div className="conversation-live-chat-status" role="status">
      <div className="conversation-live-chat-status-heading"><Radio size={16}/><b>{activeOther ? otherName + " is sharing live location" : "You're sharing your live location"}</b></div>
      {activeOther && <>
        <p>{otherLocationStale ? "Updates appear paused. " : "Last update: "}{new Date(activeOther.updated_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}. The sender must keep this page open for updates.</p>
        <div className="conversation-live-chat-map"><iframe title={otherName + " live location"} src={mapEmbed(activeOther.latitude, activeOther.longitude)} loading="lazy" referrerPolicy="no-referrer"/><a href={mapLink(activeOther.latitude, activeOther.longitude)} target="_blank" rel="noreferrer">Open live location in maps</a></div>
      </>}
      {activeMine && <p>Your location is shared while this page stays open. It expires at {new Date(activeMine.expires_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}.</p>}
      <button type="button" onClick={() => setExpanded(true)}>Manage live sharing</button>
    </div>}
    {expanded && typeof document !== "undefined" && createPortal(
      <div className="conversation-share-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setExpanded(false); }}>
        <section className="conversation-share-modal" role="dialog" aria-modal="true" aria-labelledby="conversation-share-modal-title">
          <header className="conversation-share-modal-header">
            <div><span className="conversation-share-modal-icon"><MapPin size={19}/></span><div><h2 id="conversation-share-modal-title">Contact & location</h2><p>Share contact details or agree on a safe collection point.</p></div></div>
            <button type="button" onClick={() => setExpanded(false)} aria-label="Close contact and location"><X size={20}/></button>
          </header>
          <div className="conversation-share-modal-body">
            <div className="conversation-share-section-heading"><Phone size={16}/><b>Contact the seller</b><span>Private</span></div>
            <div className="conversation-contact-card">
              <div><span className="conversation-contact-icon"><Phone size={16}/></span><span><b>Seller phone number</b><small>{sellerPhone || "The seller has not added a phone number."}</small></span></div>
              <div className="conversation-contact-actions">
                {sellerPhone && <a href={"tel:" + sellerPhone}>Call seller</a>}
                {isBuyer && sellerWhatsapp && <a href={"https://wa.me/" + sellerWhatsapp + "?text=" + encodeURIComponent("Hi, I found your listing on EduSoko. I would like to discuss the item and arrange collection.")} target="_blank" rel="noopener noreferrer" onClick={() => { const db = createClient(); if (db) void db.rpc("notify_whatsapp_contact_opened", { p_conversation_id: conversationId }); }}>Open WhatsApp</a>}
              </div>
              {isBuyer && sellerWhatsapp && <small className="conversation-whatsapp-note">WhatsApp opens a prefilled draft. Review it and press Send in WhatsApp yourself.</small>}
            </div>
            <div className="conversation-share-section-heading"><MapPin size={16}/><b>Share a pickup location</b></div>
            {isBuyer && <button type="button" className="conversation-location-ask" disabled={busy} onClick={() => void askForPickupLocation()}>{busy ? <LoaderCircle size={14}/> : <MessageCircle size={14}/>} Ask seller for their pickup pin</button>}
            <form className="conversation-location-pin-form" onSubmit={sharePin}>
              <p className="conversation-share-helper">Choose your pickup point. It will be sent directly into this conversation so the other person can open directions.</p>
              <button type="button" className="conversation-location-current conversation-location-current-primary" disabled={busy} onClick={() => void getMyLocation()}>{busy ? <LoaderCircle size={18}/> : <Navigation size={18}/>} <span><b>Use my current location</b><small>Find your position with GPS</small></span></button>
              <label>Location name<input value={label} onChange={e => setLabel(e.target.value)} maxLength={120} placeholder="e.g. South B, near Hazina Estate" required/></label>
              <label>Landmark or directions <span>(optional)</span><input value={landmark} onChange={e => setLandmark(e.target.value)} maxLength={240} placeholder="e.g. Opposite the main gate"/></label>
              <details className="conversation-location-alternatives">
                <summary>Choose a different place or search for a landmark</summary>
                <p>Search for an estate, road or building, or move the map until the pin is at the right spot.</p>
                <LocationMapPicker latitude={latitude && Number.isFinite(Number(latitude)) ? Number(latitude) : null} longitude={longitude && Number.isFinite(Number(longitude)) ? Number(longitude) : null} onChange={(nextLatitude, nextLongitude) => { setLatitude(nextLatitude.toFixed(6)); setLongitude(nextLongitude.toFixed(6)); }} onPlaceSelect={place => { if (!label.trim() || label === "My current location") setLabel(place); }}/>
                <details className="conversation-location-manual-coordinates"><summary>Enter coordinates manually</summary><div className="conversation-location-coordinates"><label>Latitude<input inputMode="decimal" value={latitude} onChange={e => setLatitude(e.target.value)} placeholder="-1.2864" required/></label><label>Longitude<input inputMode="decimal" value={longitude} onChange={e => setLongitude(e.target.value)} placeholder="36.8172" required/></label></div></details>
              </details>
              <button type="submit" className="conversation-location-share-button" disabled={busy || label.trim().length < 3 || !latitude || !longitude}>{busy ? <LoaderCircle size={15}/> : <MapPin size={15}/>} Send pickup location in chat</button>
            </form>
            <div className="conversation-live-share">
              <div className="conversation-share-section-heading"><Radio size={16}/><b>Temporary live location</b></div>
              <p>Share your moving location for a limited time. Updates work while this page stays open and your device keeps providing GPS. You can stop at any time.</p>
              {activeMine || tracking ? <div className="conversation-live-active"><span><i/> Your live location is on</span><button type="button" disabled={busy} onClick={() => void stopLiveLocation()}><StopCircle size={15}/> Stop sharing</button></div> : <div className="conversation-live-controls"><label>Share for<select value={duration} onChange={e => setDuration(e.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option></select></label><button type="button" disabled={busy} onClick={() => void startLiveLocation()}>{busy ? <LoaderCircle size={15}/> : <Navigation size={15}/>} Share my live location</button></div>}
              {activeOther && <div className="conversation-live-other"><div><span><i/> {otherName} is sharing live location</span><small>Updated {new Date(activeOther.updated_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })} · expires {new Date(activeOther.expires_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}</small></div><div className="conversation-location-map"><iframe title={otherName + " live location"} src={mapEmbed(activeOther.latitude, activeOther.longitude)} loading="lazy" referrerPolicy="no-referrer"/><a href={mapLink(activeOther.latitude, activeOther.longitude)} target="_blank" rel="noreferrer">Open live location in map ↗</a></div></div>}
              {activeMine && <small className="conversation-location-expiry"><Clock3 size={13}/> Sharing expires at {new Date(activeMine.expires_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}.</small>}
            </div>
            {pins.length > 0 && <div className="conversation-location-pins"><div className="conversation-share-section-heading"><MapPin size={16}/><b>Shared pickup pins</b></div>{pins.map(pin => <article key={pin.id}><div><b>{pin.label}</b>{pin.landmark && <span>{pin.landmark}</span>}<small>{pin.created_by === userId ? "Shared by you" : "Shared by " + otherName}</small>{pin.created_by === userId && <button type="button" className="conversation-location-remove" disabled={busy} onClick={() => void removePin(pin.id)}><Trash2 size={12}/> Remove pin</button>}</div><div className="conversation-location-map"><iframe title={pin.label + " map"} src={mapEmbed(pin.latitude, pin.longitude)} loading="lazy" referrerPolicy="no-referrer"/><a href={mapLink(pin.latitude, pin.longitude)} target="_blank" rel="noreferrer">Open directions in map ↗</a></div></article>)}</div>}
            {notice && <p className="conversation-location-notice" role="status">{notice}</p>}
            {error && <p className="conversation-location-error" role="alert">{error}<button type="button" onClick={() => setError("")} aria-label="Dismiss"><X size={13}/></button></p>}
          </div>
        </section>
      </div>,
      document.body
    )}
  </>;
}
