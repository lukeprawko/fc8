// Odwzorowanie walcowe Pattersona, przyciete do 58S..84N, z cieciem w Ciesninie Beringa.
export const LON0 = -169.5;
export const LAT_TOP = 84;
export const LAT_BOT = -58;
const D = Math.PI / 180;
const f = (lat) => {
  const p = lat * D, q = p * p, r = q * q;
  return p * (1.0148 + r * (0.23185 + q * (-0.14499 + q * 0.02406)));
};
const YT = f(LAT_TOP), YB = f(LAT_BOT);
export const heightFor = (w) => Math.round(((YT - YB) / (2 * Math.PI)) * w);
export function project(lon, lat, w) {
  let l = lon;
  if (l < LON0) l += 360;
  return [((l - LON0) / 360) * w, ((YT - f(Math.max(-89, Math.min(89, lat)))) / (2 * Math.PI)) * w];
}
export function latAt(y, w) {
  const t = YT - (y / w) * 2 * Math.PI;
  let lo = -89, hi = 89;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < t) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
export const lonAt = (x, w) => { const l = LON0 + (x / w) * 360; return l > 180 ? l - 360 : l; };
