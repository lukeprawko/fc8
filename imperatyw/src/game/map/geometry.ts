// Dekodowanie luków granicznych i skladanie z nich obrysow prowincji.
export interface Arc { l: number; r: number; hi: Float32Array; lo: Float32Array; x0: number; y0: number; x1: number; y1: number }
export interface Geometry { arcs: Arc[]; byProv: number[][]; bbox: Float32Array; pathHi: (Path2D | null)[]; pathLo: (Path2D | null)[]; rings: (p: number, lo: boolean) => Float32Array[] }

function simplify(p: Float32Array, eps: number): Float32Array {
  const n = p.length / 2; if (n < 4) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st: number[] = []; const closed = p[0] === p[2 * n - 2] && p[1] === p[2 * n - 1];
  if (closed) { let b = 0, bd = -1; for (let i = 1; i < n - 1; i++) { const d = (p[2 * i] - p[0]) ** 2 + (p[2 * i + 1] - p[1]) ** 2; if (d > bd) { bd = d; b = i; } } keep[b] = 1; if (b > 2) keep[b >> 1] = 1; st.push(0, b, b, n - 1); } else st.push(0, n - 1);
  while (st.length) { const b = st.pop()!, a = st.pop()!; if (b - a < 2) continue; const ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, l = Math.hypot(dx, dy) || 1e-9; let m = -1, k = a; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[2 * i] - ax) * dy - (p[2 * i + 1] - ay) * dx) / l; if (d > m) { m = d; k = i; } } if (m > eps) { keep[k] = 1; st.push(a, k, k, b); } }
  let c = 0; for (let i = 0; i < n; i++) c += keep[i]; const o = new Float32Array(c * 2); let j = 0; for (let i = 0; i < n; i++) if (keep[i]) { o[j++] = p[2 * i]; o[j++] = p[2 * i + 1]; } return o;
}

export function decodeGeometry(buf: ArrayBuffer, count: number): Geometry {
  const b = new Uint8Array(buf); let i = 0; const vu = () => { let v = 0, s = 0; for (;;) { const x = b[i++]; v += (x & 127) * 2 ** s; if (x < 128) return v; s += 7; } }; const vi = () => { const v = vu(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const n = vu(); const arcs: Arc[] = []; const byProv: number[][] = Array.from({ length: count }, () => []);
  for (let k = 0; k < n; k++) { const l = vu() - 2, r = vu() - 2, m = vu(); const p = new Float32Array(m * 2); let x = 0, y = 0; for (let q = 0; q < m; q++) { x += vi(); y += vi(); p[2 * q] = x / 4; p[2 * q + 1] = y / 4; } let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let q = 0; q < p.length; q += 2) { x0 = Math.min(x0, p[q]); x1 = Math.max(x1, p[q]); y0 = Math.min(y0, p[q + 1]); y1 = Math.max(y1, p[q + 1]); } arcs.push({ l, r, hi: p, lo: simplify(p, 1.1), x0, y0, x1, y1 }); if (l >= 0) byProv[l].push(k); if (r >= 0) byProv[r].push(k); }
  const bbox = new Float32Array(count * 4); byProv.forEach((l, p) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const a of l) { const A = arcs[a]; x0 = Math.min(x0, A.x0); y0 = Math.min(y0, A.y0); x1 = Math.max(x1, A.x1); y1 = Math.max(y1, A.y1); } bbox.set([x0, y0, x1, y1], p * 4); });
  const rings = (p: number, lo: boolean): Float32Array[] => {
    const segs = byProv[p].map((a) => { const A = arcs[a], pts = lo ? A.lo : A.hi; return { pts, used: false }; }); const ends = new Map<string, number[]>(); const key = (x: number, y: number) => x + ',' + y;
    segs.forEach((s, k) => { const e = s.pts, m = e.length; for (const q of [key(e[0], e[1]), key(e[m - 2], e[m - 1])]) { const l = ends.get(q); if (l) l.push(k); else ends.set(q, [k]); } });
    const out: Float32Array[] = []; for (let s = 0; s < segs.length; s++) { if (segs[s].used) continue; segs[s].used = true; const line: number[] = Array.from(segs[s].pts); const sx = line[0], sy = line[1]; for (;;) { const ex = line[line.length - 2], ey = line[line.length - 1]; if (ex === sx && ey === sy) break; const nx = (ends.get(key(ex, ey)) ?? []).find((k) => !segs[k].used); if (nx === undefined) break; segs[nx].used = true; const q = segs[nx].pts; if (q[0] === ex && q[1] === ey) for (let t = 2; t < q.length; t++) line.push(q[t]); else for (let t = q.length - 4; t >= 0; t -= 2) line.push(q[t], q[t + 1]); } if (line.length >= 6) out.push(Float32Array.from(line)); }
    return out;
  };
  return { arcs, byProv, bbox, rings, pathHi: new Array(count).fill(null), pathLo: new Array(count).fill(null) };
}
export function provPath(g: Geometry, p: number, lo: boolean): Path2D {
  const cache = lo ? g.pathLo : g.pathHi; const hit = cache[p]; if (hit) return hit; const path = new Path2D(); for (const r of g.rings(p, lo)) { path.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) path.lineTo(r[i], r[i + 1]); path.closePath(); } cache[p] = path; return path;
}
export const svgPath = (g: Geometry, p: number) => g.rings(p, false).map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');
export function inside(g: Geometry, p: number, x: number, y: number) { let c = false; for (const r of g.rings(p, false)) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
/** Siatka przyspieszajaca trafianie w prowincje. */
export class HitGrid {
  private cells: number[][]; private cw: number; private cols: number; private g: Geometry;
  constructor(g: Geometry, count: number, w: number, h: number) { this.g = g; this.cw = 48; this.cols = Math.ceil(w / this.cw) + 1; const rows = Math.ceil(h / this.cw) + 1; this.cells = Array.from({ length: this.cols * rows }, () => []); for (let p = 0; p < count; p++) { const [x0, y0, x1, y1] = g.bbox.subarray(p * 4, p * 4 + 4); if (!isFinite(x0)) continue; for (let cy = Math.max(0, Math.floor(y0 / this.cw)); cy <= Math.floor(y1 / this.cw) && cy < rows; cy++) for (let cx = Math.max(0, Math.floor(x0 / this.cw)); cx <= Math.floor(x1 / this.cw) && cx < this.cols; cx++) this.cells[cy * this.cols + cx].push(p); } }
  at(x: number, y: number) { const l = this.cells[Math.floor(y / this.cw) * this.cols + Math.floor(x / this.cw)]; if (!l || x < 0 || y < 0) return -1; const b = this.g.bbox; for (const p of l) if (x >= b[p * 4] && x <= b[p * 4 + 2] && y >= b[p * 4 + 1] && y <= b[p * 4 + 3] && inside(this.g, p, x, y)) return p; return -1; }
}
