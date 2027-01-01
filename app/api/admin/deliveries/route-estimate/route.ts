import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGeoMeshCell, haversineDistanceKm } from "@/lib/geo-mesh";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteLocation = {
  latitude: number;
  longitude: number;
};

type LocateResponse = Array<{ edges?: Array<{ distance?: number }> | null }>;

type ValhallaResponse = {
  trip?: {
    summary?: { length?: number; time?: number };
    locations?: Array<{ distance?: number }>;
    legs?: Array<{ shape?: string }>;
  };
  error?: string;
  error_code?: number;
  status_message?: string;
};

export async function POST(request: Request) {
  const db = await createClient();
  if (!db) return NextResponse.json({ error: "Account services are unavailable." }, { status: 503 });

  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });

  const { data: isAdmin, error: adminError } = await db.rpc("is_app_admin");
  if (adminError || !isAdmin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  let body: { deliveryRequestId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const deliveryRequestId = body.deliveryRequestId;
  if (!deliveryRequestId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deliveryRequestId)) {
    return NextResponse.json({ error: "A valid delivery request is required." }, { status: 400 });
  }

  const { data: locations, error: locationsError } = await db
    .from("delivery_locations")
    .select("location_type,latitude,longitude")
    .eq("delivery_request_id", deliveryRequestId)
    .in("location_type", ["pickup", "dropoff"]);
  if (locationsError) return NextResponse.json({ error: locationsError.message }, { status: 500 });

  const pickup = locations?.find((location) => location.location_type === "pickup");
  const dropoff = locations?.find((location) => location.location_type === "dropoff");
  if (pickup?.latitude == null || pickup.longitude == null || dropoff?.latitude == null || dropoff.longitude == null) {
    return NextResponse.json({ error: "Both seller pickup and buyer destination need GPS pins before automatic routing." }, { status: 422 });
  }

  const start: RouteLocation = { latitude: Number(pickup.latitude), longitude: Number(pickup.longitude) };
  const end: RouteLocation = { latitude: Number(dropoff.latitude), longitude: Number(dropoff.longitude) };
  const straightLineDistanceKm = haversineDistanceKm(start, end);
  if (!Number.isFinite(straightLineDistanceKm) || straightLineDistanceKm < 0.02 || straightLineDistanceKm > 250) {
    return NextResponse.json({ error: "The GPS pins are too close together or outside the supported delivery range." }, { status: 422 });
  }

  const baseUrl = (process.env.VALHALLA_BASE_URL || "https://valhalla1.openstreetmap.de").replace(/\/$/, "");
  let route: ValhallaResponse;
  try {
    const response = await fetch(`${baseUrl}/route`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Id": "edusoko.co.ke",
      },
      body: JSON.stringify({
        locations: [
          { lat: start.latitude, lon: start.longitude, type: "break" },
          { lat: end.latitude, lon: end.longitude, type: "break" },
        ],
        costing: "motorcycle",
        costing_options: {
          motorcycle: {
            use_highways: 0.35,
            use_trails: 0,
            shortest: false,
          },
        },
        units: "kilometers",
        directions_type: "none",
        shape_format: "polyline6",
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: response.status === 429 ? "The routing service is busy. Try again shortly." : "The motorcycle routing service is temporarily unavailable." },
        { status: response.status === 429 ? 503 : 502 },
      );
    }
    route = await response.json() as ValhallaResponse;
  } catch {
    return NextResponse.json({ error: "Could not reach the motorcycle routing service. No straight-line fare has been substituted." }, { status: 503 });
  }

  const roadDistanceKm = Number(route.trip?.summary?.length);
  if (!Number.isFinite(roadDistanceKm) || roadDistanceKm <= 0 || roadDistanceKm > 500) {
    return NextResponse.json({ error: route.status_message || route.error || "No valid motorcycle road route was found between these pins." }, { status: 422 });
  }

  const detourRatio = roadDistanceKm / straightLineDistanceKm;
  let locateResults: LocateResponse = [];
  try {
    const locateResponse = await fetch(`${baseUrl}/locate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Id": "edusoko.co.ke",
      },
      body: JSON.stringify({
        verbose: true,
        locations: [
          { lat: start.latitude, lon: start.longitude },
          { lat: end.latitude, lon: end.longitude },
        ],
        costing: "motorcycle",
        costing_options: {
          motorcycle: { use_highways: 0.35, use_trails: 0 },
        },
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (locateResponse.ok) locateResults = await locateResponse.json() as LocateResponse;
  } catch {
    // Route remains usable, but confidence is reduced when snap distances are unavailable.
  }
  const snapDistancesMetres = locateResults.map((location) => {
    const distances = (location.edges || [])
      .map((edge) => Number(edge.distance))
      .filter((distance) => Number.isFinite(distance) && distance >= 0);
    return distances.length ? Math.min(...distances) : null;
  }).filter((distance): distance is number => distance !== null);
  const snappingComplete = locateResults.length === 2 && snapDistancesMetres.length === 2;
  const endpointRoadMatchMissing = locateResults.length === 2 && snapDistancesMetres.length !== 2;
  const maximumSnapDistanceMetres = snappingComplete ? Math.max(...snapDistancesMetres) : null;

  let confidence: "high" | "medium" | "low" = "low";
  const confidenceReasons: string[] = [];
  if (endpointRoadMatchMissing) {
    confidence = "low";
    confidenceReasons.push("One or both GPS pins did not snap to a motorcycle-accessible mapped road.");
  } else if (snappingComplete && detourRatio >= 0.98 && detourRatio <= 1.9 && maximumSnapDistanceMetres != null && maximumSnapDistanceMetres <= 200) {
    confidence = "high";
    confidenceReasons.push("Both pins snap close to the motorcycle road graph and the route detour is proportionate.");
  } else if (detourRatio <= 2.6 && (maximumSnapDistanceMetres == null || maximumSnapDistanceMetres <= 600)) {
    confidence = "medium";
    confidenceReasons.push("Route is plausible but needs an administrator map check.");
  } else {
    confidenceReasons.push("Unusually large detour or distant road snapping; verify the route manually.");
  }
  if (maximumSnapDistanceMetres != null && maximumSnapDistanceMetres > 200) {
    confidenceReasons.push("One or both GPS pins are not close to the mapped road network.");
  }
  if (!snappingComplete && !endpointRoadMatchMissing) {
    confidenceReasons.push("Endpoint snapping details were unavailable; confidence is capped at medium.");
  }

  const pickupCell = getGeoMeshCell(start.latitude, start.longitude);
  const dropoffCell = getGeoMeshCell(end.latitude, end.longitude);
  const routeShape = route.trip?.legs?.[0]?.shape || null;
  const { data: estimate, error: saveError } = await db
    .from("delivery_route_estimates")
    .insert({
      delivery_request_id: deliveryRequestId,
      provider: "valhalla-openstreetmap",
      costing_model: "motorcycle",
      straight_line_distance_km: Number(straightLineDistanceKm.toFixed(3)),
      road_distance_km: Number(roadDistanceKm.toFixed(2)),
      detour_ratio: Number(detourRatio.toFixed(3)),
      confidence,
      confidence_reasons: confidenceReasons,
      maximum_snap_distance_metres: maximumSnapDistanceMetres,
      pickup_mesh_cell: pickupCell.id,
      dropoff_mesh_cell: dropoffCell.id,
      route_shape: routeShape,
      requested_by: user.id,
    })
    .select("id")
    .single();

  if (saveError || !estimate) {
    return NextResponse.json({ error: saveError?.message || "Could not save the route estimate for quote auditing." }, { status: 500 });
  }

  return NextResponse.json({
    id: estimate.id,
    provider: "Valhalla · OpenStreetMap",
    costingModel: "Motorcycle",
    roadDistanceKm: Number(roadDistanceKm.toFixed(2)),
    straightLineDistanceKm: Number(straightLineDistanceKm.toFixed(2)),
    detourRatio: Number(detourRatio.toFixed(2)),
    confidence,
    confidenceReasons,
    maximumSnapDistanceMetres,
    pickupMeshCell: pickupCell.id,
    dropoffMeshCell: dropoffCell.id,
    routeShape,
  });
}
