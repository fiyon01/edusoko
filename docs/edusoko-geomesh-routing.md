# EduSoko GeoMesh motorcycle routing

## Purpose

GeoMesh supplies a repeatable, auditable estimate of motorcycle road distance between the seller's saved pickup pin and the buyer's saved destination pin. The estimate feeds the existing versioned delivery tariff. It does not collect delivery payment, dispatch riders, or change the buyer's right to accept or decline a quote.

## 1. Triangular spatial index

Each endpoint is projected to Web Mercator metres:

- `x = R × longitudeRadians`
- `y = R × ln(tan(π/4 + latitudeRadians/2))`
- `R = 6,378,137m`

GeoMesh uses an equilateral triangular lattice with a 500m side. Its basis vectors are `u = (s, 0)` and `v = (s/2, √3s/2)`. The projected point is transformed into lattice coordinates, assigned a row and column, then assigned one of the two triangles in that rhombus.

A cell ID looks like `gm500:column:row:a|b`.

These cells provide stable spatial buckets for pickup/drop-off locality analysis, caching, and future calibration against completed deliveries. They are **not** treated as roads, and the algorithm never assumes that a straight line through a cell is traversable.

## 2. Motorcycle road route

The server loads both GPS pins from the private `delivery_locations` records. It does not trust coordinates supplied by the browser.

The route request uses the OpenStreetMap road graph through Valhalla's motorcycle costing profile. The current pilot profile uses a moderate highway preference and avoids trail-oriented routing. The route engine considers connected, accessible road edges and returns a road path, distance, and route geometry.

The direct Haversine distance is calculated separately for diagnostics:

`detourRatio = motorcycleRoadDistanceKm / straightLineDistanceKm`

Only `motorcycleRoadDistanceKm` is prefilled as the delivery quote distance. The straight-line value is never substituted when routing fails.

## 3. Confidence scoring

The estimate records the route provider, costing model, direct distance, road distance, detour ratio, endpoint snap distance when returned by the provider, confidence, explanation, route geometry, and both GeoMesh cell IDs.

- **High:** detour ratio is 0.98–1.90 and both endpoints snap within 200m.
- **Medium:** detour ratio is no more than 2.60 and endpoint snapping is within 600m, or the provider does not return snap distances.
- **Low:** the route has an unusually large detour, or endpoints are too far from mapped roads.

Low-confidence estimates require an administrator to record a manual route-verification note before issuing a quote. An administrator may also override a route distance; doing so detaches the quote from the automated estimate and uses the manual-distance path.

These thresholds are initial operational heuristics, not statistically validated service-level guarantees. They should be recalibrated using real completed delivery data.

## 4. Quote calculation

The existing tariff remains authoritative:

`max(minimumFare, baseFee + ceil(roadDistanceKm × ratePerKm) + approvedAdjustment)`

The quote RPC checks that the selected route estimate belongs to the delivery and that its distance matches the quoted road distance. It records the estimate ID, distance, tariff version, and fee breakdown. The buyer remains the only person who accepts or declines the delivery quote.

## 5. Pilot and production deployment

1. Apply `20270102120000_edusoko_geomesh_motorcycle_routing.sql`.
2. Set `VALHALLA_BASE_URL` to a reachable Valhalla service. The default OpenStreetMap demo endpoint is subject to fair-use limits and is for limited pilot testing only.
3. Before production-scale use, operate a dedicated Valhalla instance or contract a routing provider with a service agreement.
4. Test representative Nairobi routes, especially informal estates, gated compounds, private roads, and areas with incomplete OpenStreetMap coverage.
5. Compare estimates with actual rider-reported road distances and retain reviewed observations for calibration.

## Current limitations

- No live traffic or weather multiplier is applied.
- The public demo provider's route coverage and map data can be incomplete.
- The motorcycle costing profile is beta in Valhalla.
- GeoMesh currently indexes endpoints; it does not yet build a locally maintained road graph or learn detour corrections from completed trips.
- Admin verification remains necessary for low-confidence routes and locations that are not accurately represented on the road graph.
