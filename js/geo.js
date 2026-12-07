// Luftlinie zwischen zwei Punkten in Metern (Haversine).
const ERDRADIUS_M = 6371000;
const rad = (grad) => (grad * Math.PI) / 180;

export function abstandM(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * ERDRADIUS_M * Math.asin(Math.sqrt(h));
}
