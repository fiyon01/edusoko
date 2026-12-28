"use client";

import { useRef, useState, type FormEvent, type PointerEvent } from "react";
import { LoaderCircle, MapPin, Minus, Plus, Search, X } from "lucide-react";

type Place = { label: string; latitude: number; longitude: number };
type Feature = { geometry?: { coordinates?: [number, number] }; properties?: Record<string, string | undefined> };

const INITIAL_LAT = -1.2864;
const INITIAL_LNG = 36.8172;
const TILE_SIZE = 256;

function clampLatitude(value: number) {
  return Math.max(-85.05112878, Math.min(85.05112878, value));
}
function toWorld(latitude: number, longitude: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const lat = clampLatitude(latitude) * Math.PI / 180;
  return {
    x: ((longitude + 180) / 360) * scale,
    y: ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * scale,
  };
}
function fromWorld(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const wrappedX = ((x % scale) + scale) % scale;
  const safeY = Math.max(0, Math.min(scale, y));
  const longitude = wrappedX / scale * 360 - 180;
  const n = Math.PI - 2 * Math.PI * safeY / scale;
  const latitude = 180 / Math.PI * Math.atan(Math.sinh(n));
  return { latitude, longitude };
}
function placeLabel(properties: Record<string, string | undefined>) {
  return [properties.name, properties.street, properties.district, properties.city, properties.state, properties.country]
    .filter((value, index, all): value is string => Boolean(value) && all.indexOf(value) === index)
    .join(", ");
}

export default function LocationMapPicker({
  latitude,
  longitude,
  onChange,
  onPlaceSelect,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (latitude: number, longitude: number) => void;
  onPlaceSelect?: (label: string) => void;
}) {
  const [zoom, setZoom] = useState(15);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const drag = useRef<{ pointerId: number; x: number; y: number; worldX: number; worldY: number } | null>(null);
  const lat = latitude ?? INITIAL_LAT;
  const lng = longitude ?? INITIAL_LNG;
  const world = toWorld(lat, lng, zoom);
  const tileX = Math.floor(world.x / TILE_SIZE);
  const tileY = Math.floor(world.y / TILE_SIZE);
  const offsetX = world.x - tileX * TILE_SIZE;
  const offsetY = world.y - tileY * TILE_SIZE;
  const tiles = [];
  const count = 2 ** zoom;

  for (let row = -2; row <= 2; row++) {
    for (let column = -2; column <= 2; column++) {
      const x = ((tileX + column) % count + count) % count;
      const y = tileY + row;
      if (y < 0 || y >= count) continue;
      tiles.push({
        key: zoom + "-" + x + "-" + y,
        url: "https://tile.openstreetmap.org/" + zoom + "/" + x + "/" + y + ".png",
        left: column * TILE_SIZE - offsetX,
        top: row * TILE_SIZE - offsetY,
      });
    }
  }

  async function searchPlaces() {
    if (query.trim().length < 3) { setSearchError("Enter at least three characters to search."); return; }
    setSearching(true); setSearchError(""); setResults([]);
    try {
      const response = await fetch("https://photon.komoot.io/api/?q=" + encodeURIComponent(query.trim()) + "&limit=6");
      if (!response.ok) throw new Error("Location search is temporarily unavailable. You can still move the map pin.");
      const data = await response.json() as { features?: Feature[] };
      const places = (data.features ?? []).flatMap(feature => {
        const coordinates = feature.geometry?.coordinates;
        const properties = feature.properties ?? {};
        if (!coordinates || coordinates.length < 2 || coordinates[0] < 33 || coordinates[0] > 42.5 || coordinates[1] < -5.5 || coordinates[1] > 5.5) return [];
        const label = placeLabel(properties);
        if (!label) return [];
        return [{ label, longitude: coordinates[0], latitude: coordinates[1] }];
      });
      setResults(places);
      if (!places.length) setSearchError("No matching places found. Try a nearby estate, road or landmark.");
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Could not search for that place.");
    } finally {
      setSearching(false);
    }
  }

  function choosePlace(place: Place) {
    onChange(place.latitude, place.longitude);
    onPlaceSelect?.(place.label);
    setQuery(place.label);
    setResults([]);
    setZoom(17);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const current = toWorld(lat, lng, zoom);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, worldX: current.x, worldY: current.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const next = fromWorld(drag.current.worldX - (event.clientX - drag.current.x), drag.current.worldY - (event.clientY - drag.current.y), zoom);
    onChange(next.latitude, next.longitude);
  }
  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }
  function changeZoom(amount: number) {
    setZoom(value => Math.max(11, Math.min(19, value + amount)));
  }

  return <div className="location-map-picker">
    <div className="location-map-search" role="search">
      <Search size={16}/>
      <input aria-label="Search for an estate, road or landmark" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void searchPlaces(); } }} placeholder="Search estate, road, building or landmark"/>
      {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setResults([]); setSearchError(""); }}><X size={15}/></button>}
      <button type="button" onClick={() => void searchPlaces()} disabled={searching || query.trim().length < 3}>{searching ? <LoaderCircle size={16} className="location-map-spin"/> : <Search size={15}/>} Search</button>
    </div>
    {results.length > 0 && <div className="location-map-results">{results.map((place, index) => <button type="button" key={place.label + index} onClick={() => choosePlace(place)}><MapPin size={15}/><span>{place.label}</span></button>)}</div>}
    {searchError && <p className="location-map-search-error" role="status">{searchError}</p>}
    <div className="location-map-canvas" role="application" aria-label="Interactive map. Drag the map to position the pin, or use the zoom controls." onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={event => { if (event.deltaY < 0) changeZoom(1); else changeZoom(-1); }}>
      <div className="location-map-tiles">
        {tiles.map(tile => <img key={tile.key} src={tile.url} alt="" draggable={false} style={{ left: "calc(50% + " + tile.left + "px)", top: "calc(50% + " + tile.top + "px)"}}/>)}
      </div>
      <div className="location-map-crosshair" aria-hidden="true"><MapPin size={34} fill="#174b3a" stroke="#fff" strokeWidth={1.8}/><span/></div>
      <div className="location-map-zoom"><button type="button" aria-label="Zoom in" onPointerDown={event => event.stopPropagation()} onClick={() => changeZoom(1)}><Plus size={17}/></button><button type="button" aria-label="Zoom out" onPointerDown={event => event.stopPropagation()} onClick={() => changeZoom(-1)}><Minus size={17}/></button></div>
      <span className="location-map-instruction">Drag map to move pin</span>
      <span className="location-map-attribution">© OpenStreetMap contributors</span>
    </div>
    <div className="location-map-coordinates"><span>Selected pin</span><strong>{lat.toFixed(5)}, {lng.toFixed(5)}</strong></div>
    <p className="location-map-provider-note">Map data © OpenStreetMap contributors. Search powered by Photon; your pin is shared only when you choose to send it.</p>
  </div>;
}
