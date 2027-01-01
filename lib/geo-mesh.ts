const EARTH_RADIUS_METRES = 6_378_137;
const TRIANGLE_SIDE_METRES = 500;
const TRIANGLE_HEIGHT_METRES = TRIANGLE_SIDE_METRES * Math.sqrt(3) / 2;

export type GeoMeshCell = {
  id: string;
  row: number;
  column: number;
  triangle: "a" | "b";
  sideMetres: number;
};

function mercator(latitude: number, longitude: number) {
  const lat = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const x = EARTH_RADIUS_METRES * longitude * Math.PI / 180;
  const y = EARTH_RADIUS_METRES * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  return { x, y };
}

/**
 * EduSoko GeoMesh: deterministic equilateral-triangle spatial indexing.
 * The mesh groups pickup/drop-off pins into 500m cells for locality analysis
 * and future route calibration. It never substitutes for the road graph.
 */
export function getGeoMeshCell(latitude: number, longitude: number): GeoMeshCell {
  const { x, y } = mercator(latitude, longitude);
  const row = Math.floor(y / TRIANGLE_HEIGHT_METRES);
  const localY = y / TRIANGLE_HEIGHT_METRES - row;
  const obliqueColumn = x / TRIANGLE_SIDE_METRES - (y / TRIANGLE_HEIGHT_METRES) / 2;
  const column = Math.floor(obliqueColumn);
  const localX = obliqueColumn - column;
  const triangle = localY <= localX ? "a" : "b";

  return {
    id: `gm500:${column}:${row}:${triangle}`,
    row,
    column,
    triangle,
    sideMetres: TRIANGLE_SIDE_METRES,
  };
}

export function haversineDistanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const deltaLat = lat2 - lat1;
  const deltaLon = toRadians(b.longitude - a.longitude);
  const h = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}
