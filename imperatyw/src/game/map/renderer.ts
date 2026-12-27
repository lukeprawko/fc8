// Wlasny renderer mapy na Canvas. Warstwy: podklad (bufor poza ekranem), wojska i rozkazy (co klatke),
// a obrysy zaznaczenia rysuje osobna warstwa SVG w komponencie MapView.
import type { Army } from '../types.ts';
import { Game } from '../engine/game.ts';
import { HitGrid, provPath, type Geometry } from './geometry.ts';
import { modeColors, type MapMode } from './modes.ts';

export interface Camera { x: number; y: number; z: number }
export interface MapOptions { relief: boolean; provinceBorders: boolean; labels: boolean; animations: boolean }
export const DEFAULT_MAP_OPTIONS: MapOptions = { relief: true, provinceBorders: true, labels: true, animations: true };
export interface Marker { p: number; c: number; n: number; ids: number[]; x: number; y: number; w: number; h: number }
const SEA = '#26353d', SEA_DEEP = '#1f2c34', INK = '#14181a';
const LABEL = '"Alegreya SC", Georgia, serif', UI = '"IBM Plex Sans Condensed", sans-serif';

interface CountryLabel { c: number; text: string; cx: number; cy: number; ang: number; bend: number; len: number; size: number }

export class MapRenderer {
  cam: Camera = { x: 4350, y: 1150, z: 0.5 }; private target: Camera | null = null;
  game: Game | null = null; me = -1; mode: MapMode = 'political'; options = { ...DEFAULT_MAP_OPTIONS };
  selArmies: number[] = []; reach: Map<number, number> | null = null; markers: Marker[] = []; onCamera: (() => void) | null = null; showArmies = true; pick: Set<number> | null = null;
  private base: HTMLCanvasElement; private bctx: CanvasRenderingContext2D; private bcam: Camera & { ox: number; oy: number } = { x: 0, y: 0, z: 0, ox: 0, oy: 0 }; private baseDirty = true; private settle = 0;
  private ctx: CanvasRenderingContext2D; private w = 0; private h = 0; private dpr = 1; private raf = 0; private need = true; private dead = false;
  private colors: string[] = []; private owner: Int16Array = new Int16Array(0); private ctrl: Int16Array = new Int16Array(0); private labels: CountryLabel[] = []; private hit: HitGrid; private patterns = new Map<string, CanvasPattern>();
  private from = new Map<number, [number, number]>(); private last = new Map<number, number>(); private animStart = 0; readonly W: number; readonly H: number; private land: number;
  private canvas: HTMLCanvasElement; readonly geo: Geometry; private relief: ImageBitmap | HTMLImageElement | null; private rivers: number[][];

  constructor(canvas: HTMLCanvasElement, geo: Geometry, relief: ImageBitmap | HTMLImageElement | null, rivers: number[][], dims: { width: number; height: number; land: number; count: number }) {
    this.canvas = canvas; this.geo = geo; this.relief = relief; this.rivers = rivers; this.W = dims.width; this.H = dims.height; this.land = dims.land; this.ctx = canvas.getContext('2d')!; this.base = document.createElement('canvas'); this.bctx = this.base.getContext('2d')!; this.hit = new HitGrid(geo, dims.count, dims.width, dims.height); this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.base.width = this.base.height = 0; }
  resize(w: number, h: number) { this.dpr = Math.min(2, window.devicePixelRatio || 1); this.w = w; this.h = h; this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; this.base.width = Math.round(w * 1.5 * this.dpr); this.base.height = Math.round(h * 1.5 * this.dpr); this.clamp(this.cam); this.baseDirty = true; this.need = true; }
  get minZ() { return Math.max(this.w / this.W, (this.h / this.H) * 0.98); }
  private clamp(c: Camera) { c.z = Math.max(this.minZ, Math.min(14, c.z)); const hw = this.w / 2 / c.z, hh = this.h / 2 / c.z; c.x = hw * 2 >= this.W ? this.W / 2 : Math.max(hw, Math.min(this.W - hw, c.x)); c.y = hh * 2 >= this.H ? this.H / 2 : Math.max(hh, Math.min(this.H - hh, c.y)); }
  toWorld(sx: number, sy: number): [number, number] { return [this.cam.x + (sx - this.w / 2) / this.cam.z, this.cam.y + (sy - this.h / 2) / this.cam.z]; }
  toScreen(x: number, y: number): [number, number] { return [(x - this.cam.x) * this.cam.z + this.w / 2, (y - this.cam.y) * this.cam.z + this.h / 2]; }
  provinceAt(sx: number, sy: number) { const [x, y] = this.toWorld(sx, sy); return this.hit.at(x, y); }
  markerAt(sx: number, sy: number) { for (let i = this.markers.length - 1; i >= 0; i--) { const m = this.markers[i]; if (Math.abs(sx - m.x) <= m.w / 2 + 2 && Math.abs(sy - m.y) <= m.h / 2 + 2) return m; } return null; }
  pan(dx: number, dy: number) { this.target = null; this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clamp(this.cam); this.moved(); }
  zoomAt(sx: number, sy: number, f: number) { const t = this.target ?? { ...this.cam }; const [wx, wy] = [t.x + (sx - this.w / 2) / t.z, t.y + (sy - this.h / 2) / t.z]; t.z = Math.max(this.minZ, Math.min(14, t.z * f)); t.x = wx - (sx - this.w / 2) / t.z; t.y = wy - (sy - this.h / 2) / t.z; this.clamp(t); if (this.options.animations) this.target = t; else { this.cam = t; this.moved(); } this.need = true; }
  flyTo(x: number, y: number, z = this.cam.z) { const t = { x, y, z }; this.clamp(t); if (this.options.animations) this.target = t; else this.cam = t; this.moved(); }
  jump(x: number, y: number, z: number) { this.cam = { x, y, z }; this.clamp(this.cam); this.target = null; this.baseDirty = true; this.moved(); }
  private moved() { this.need = true; this.settle = performance.now() + 110; this.onCamera?.(); }
  invalidate() { this.baseDirty = true; this.need = true; }
  touch() { this.need = true; }

  /** Podpina nowy stan gry i przerysowuje tylko to, co sie zmienilo. */
  sync(g: Game | null, me: number, mode: MapMode, animate = false) {
    this.me = me; const modeChanged = mode !== this.mode; this.mode = mode; if (!g) { this.game = null; this.invalidate(); return; }
    const first = !this.game || this.game.w !== g.w || this.owner.length !== this.land; this.game = g; const cols = modeColors(g, mode, me); const changed: number[] = []; let borders = first;
    if (first) { this.owner = new Int16Array(this.land).fill(-2); this.ctrl = new Int16Array(this.land).fill(-2); } for (let p = 0; p < this.land; p++) { const o = g.s.owner[p], c = g.s.ctrl[p]; if (o !== this.owner[p]) borders = true; if (o !== this.owner[p] || c !== this.ctrl[p] || cols[p] !== this.colors[p]) changed.push(p); this.owner[p] = o; this.ctrl[p] = c; } this.colors = cols;
    if (borders || this.labels.some((l) => g.s.countries[l.c].name.toLocaleUpperCase('pl') !== l.text)) { this.labels = countryLabels(g); borders = true; } if (first || modeChanged || borders || changed.length > 160) this.baseDirty = true; else if (changed.length) this.patch(changed);
    if (animate && this.options.animations) { this.from.clear(); for (const a of g.s.armies) { const old = this.last.get(a.id); if (old !== undefined && old !== a.p) this.from.set(a.id, [g.w.meta.provinces[old].x, g.w.meta.provinces[old].y]); } this.animStart = performance.now(); } this.last = new Map(g.s.armies.map((a) => [a.id, a.p])); this.need = true;
  }

  // ---------- petla ----------
  private loop(t: number) {
    if (this.dead) return; this.raf = requestAnimationFrame(this.loop); if (!this.w) return;
    if (this.target) { const c = this.cam, g = this.target, k = 0.24; c.z *= Math.pow(g.z / c.z, k); c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; if (Math.abs(g.z / c.z - 1) < 0.002 && Math.hypot(g.x - c.x, g.y - c.y) * c.z < 0.4) { this.cam = g; this.target = null; } this.clamp(this.cam); this.moved(); }
    const b = this.bcam; const s = this.cam.z / b.z; const mw = this.base.width / this.dpr, mh = this.base.height / this.dpr; const out = !b.z || Math.abs((this.cam.x - b.x) * b.z) > (mw - this.w / s) / 2 + 1 || Math.abs((this.cam.y - b.y) * b.z) > (mh - this.h / s) / 2 + 1 || s > 2.6;
    const stale = b.z !== 0 && (Math.abs(s - 1) > 0.001 || Math.hypot(this.cam.x - b.x, this.cam.y - b.y) * b.z > 60) && t > this.settle && !this.target; if (this.baseDirty || out || stale) { this.drawBase(); this.need = true; }
    const anim = this.from.size > 0 && t - this.animStart < 650; if (!anim && this.from.size) { this.from.clear(); this.need = true; } if (this.need || anim) { this.need = false; this.drawTop(anim ? Math.min(1, (t - this.animStart) / 600) : 1); }
  }

  // ---------- podklad ----------
  private setBase(c: CanvasRenderingContext2D) { const z = this.bcam.z * this.dpr; c.setTransform(z, 0, 0, z, this.base.width / 2 - this.bcam.x * z, this.base.height / 2 - this.bcam.y * z); }
  private drawBase() {
    this.baseDirty = false; this.bcam = { ...this.cam, ox: 0, oy: 0 }; const hw = this.base.width / this.dpr / 2 / this.cam.z, hh = this.base.height / this.dpr / 2 / this.cam.z; this.paint([this.cam.x - hw, this.cam.y - hh, this.cam.x + hw, this.cam.y + hh], false);
  }
  /** Przerysowanie samego otoczenia zmienionych prowincji. */
  private patch(ch: number[]) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const b = this.geo.bbox; for (const p of ch) { x0 = Math.min(x0, b[p * 4]); y0 = Math.min(y0, b[p * 4 + 1]); x1 = Math.max(x1, b[p * 4 + 2]); y1 = Math.max(y1, b[p * 4 + 3]); } if ((x1 - x0) * (y1 - y0) * this.bcam.z ** 2 > this.w * this.h * 0.5) { this.baseDirty = true; return; } const m = 10 / this.bcam.z; this.paint([x0 - m, y0 - m, x1 + m, y1 + m], true); }

  private paint(v: [number, number, number, number], clip: boolean) {
    const c = this.bctx, G = this.geo, z = this.bcam.z, lo = z < 1.25, B = G.bbox; const vis = (p: number) => B[p * 4] < v[2] && B[p * 4 + 2] > v[0] && B[p * 4 + 1] < v[3] && B[p * 4 + 3] > v[1]; const px = 1 / z;
    c.save(); this.setBase(c); if (clip) { c.beginPath(); c.rect(v[0], v[1], v[2] - v[0], v[3] - v[1]); c.clip(); } const gr = c.createLinearGradient(0, 0, 0, this.H); gr.addColorStop(0, SEA_DEEP); gr.addColorStop(0.35, SEA); gr.addColorStop(0.7, SEA); gr.addColorStop(1, SEA_DEEP); c.fillStyle = gr; c.fillRect(v[0], v[1], v[2] - v[0], v[3] - v[1]);
    c.lineJoin = 'round'; c.lineCap = 'round'; const coast = new Path2D(), prov = new Path2D(), nat = new Path2D(), sea = new Path2D(), lake = new Path2D(); const own = this.owner; const land = this.land;
    for (const a of G.arcs) { if (a.x0 > v[2] || a.x1 < v[0] || a.y0 > v[3] || a.y1 < v[1]) continue; const L = a.l >= 0 && a.l < land, R = a.r >= 0 && a.r < land; let t: Path2D; if (L && R) t = own.length && own[a.l] !== own[a.r] ? nat : prov; else if (L || R) t = (L ? a.r : a.l) === -2 ? lake : coast; else if (a.l >= land && a.r >= land) t = sea; else continue; if (t === sea && z < 0.9) continue; if (t === prov && (z < 0.42 || !this.options.provinceBorders)) continue; const q = lo ? a.lo : a.hi; t.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) t.lineTo(q[i], q[i + 1]); }
    // linie wodne wzdluz wybrzezy, jak na dawnych mapach
    for (const [w, a] of [[15, 0.05], [9, 0.07], [4.5, 0.1]] as const) { c.strokeStyle = `rgba(158,190,196,${a})`; c.lineWidth = w * Math.min(px, 1.6); c.stroke(coast); } if (z >= 0.9) { c.strokeStyle = 'rgba(160,190,200,.13)'; c.lineWidth = px * 0.9; c.setLineDash([5 * px, 5 * px]); c.stroke(sea); c.setLineDash([]); }
    const groups = new Map<string, Path2D>(); const occ: number[] = []; for (let p = 0; p < land; p++) { if (!vis(p)) continue; const col = this.colors[p] ?? '#777'; let g = groups.get(col); if (!g) groups.set(col, (g = new Path2D())); g.addPath(provPath(G, p, lo)); if (this.ctrl[p] !== own[p] && this.ctrl[p] >= 0) occ.push(p); }
    const all = new Path2D(); for (const [col, p] of groups) { c.fillStyle = col; c.fill(p, 'evenodd'); all.addPath(p); } c.strokeStyle = SEA; c.lineWidth = px * 0.4;
    if (this.game && occ.length) for (const p of occ) { c.fillStyle = this.stripes(this.game.s.countries[this.ctrl[p]].color, z); c.fill(provPath(G, p, lo), 'evenodd'); }
    if (this.relief && this.options.relief) { c.globalCompositeOperation = 'overlay'; c.globalAlpha = this.mode === 'terrain' ? 0.85 : 0.5; c.imageSmoothingQuality = 'high'; const k = this.relief.width / this.W; const sx = Math.max(0, v[0]), sy = Math.max(0, v[1]), ex = Math.min(this.W, v[2]), ey = Math.min(this.H, v[3]); if (ex > sx && ey > sy) c.drawImage(this.relief, sx * k, sy * k, (ex - sx) * k, (ey - sy) * k, sx, sy, ex - sx, ey - sy); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (z > 0.7 || this.mode === 'terrain') { const r = new Path2D(); for (const q of this.rivers) { if (q[0] > (z > 2 ? 5 : z > 1.2 ? 4 : 3)) continue; r.moveTo(q[1], q[2]); for (let i = 3; i < q.length; i += 2) r.lineTo(q[i], q[i + 1]); } c.strokeStyle = this.mode === 'terrain' ? 'rgba(52,86,104,.8)' : 'rgba(38,58,70,.42)'; c.lineWidth = Math.min(1.5, 0.5 + z * 0.22) * px; c.stroke(r); }
    if (this.options.provinceBorders) { c.strokeStyle = `rgba(16,20,22,${Math.min(0.42, 0.12 + z * 0.09)})`; c.lineWidth = px * Math.min(1.1, 0.5 + z * 0.12); c.stroke(prov); }
    c.strokeStyle = 'rgba(12,15,17,.2)'; c.lineWidth = px * Math.min(6, 2.4 + z * 1.5); c.stroke(nat); c.strokeStyle = INK; c.lineWidth = px * Math.min(1.9, 0.75 + z * 0.3); c.stroke(nat); c.strokeStyle = 'rgba(12,16,18,.85)'; c.lineWidth = px * Math.min(1.2, 0.5 + z * 0.2); c.stroke(coast); c.stroke(lake);
    if (z > 2.1 && this.game && this.options.labels) this.provinceNames(c, vis, z); if (this.options.labels && this.mode !== 'terrain') this.drawLabels(c, z); c.restore();
  }
  private stripes(col: string, z: number): CanvasPattern { const k = col + this.dpr; let p = this.patterns.get(k); if (!p) { const s = document.createElement('canvas'), n = 8 * this.dpr; s.width = s.height = n; const x = s.getContext('2d')!; x.strokeStyle = col; x.lineWidth = n * 0.42; for (const o of [-n, 0, n]) { x.beginPath(); x.moveTo(o - 1, n + 1); x.lineTo(o + n + 1, -1); x.stroke(); } p = this.bctx.createPattern(s, 'repeat')!; this.patterns.set(k, p); } p.setTransform(new DOMMatrix().scale(1 / (z * this.dpr))); return p; }
  private provinceNames(c: CanvasRenderingContext2D, vis: (p: number) => boolean, z: number) {
    const P = this.game!.w.meta.provinces; c.textAlign = 'center'; c.textBaseline = 'middle'; const fs = Math.min(13, 8.5 + z * 0.7) / z; c.font = `500 ${fs}px ${UI}`; c.lineJoin = 'round'; for (let p = 0; p < this.land; p++) { if (!vis(p)) continue; const m = P[p]; const w = c.measureText(m.n).width; if (w > (this.geo.bbox[p * 4 + 2] - this.geo.bbox[p * 4]) * 1.1) continue; const y = m.y + 13 / z; c.strokeStyle = 'rgba(240,235,215,.32)'; c.lineWidth = 2.4 / z; c.strokeText(m.n, m.x, y); c.fillStyle = 'rgba(18,20,20,.9)'; c.fillText(m.n, m.x, y); }
  }
  /** Nazwy panstw prowadzone lukiem wzdluz osi terytorium. */
  private drawLabels(c: CanvasRenderingContext2D, z: number) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; for (const l of this.labels) { const s = l.size * z; if (s < 7.5 || s > 200) continue; const fade = s > 58 ? Math.max(0.12, 1 - (s - 58) / 110) : 1; c.save(); c.translate(l.cx, l.cy); c.rotate(l.ang); c.font = `700 ${l.size}px ${LABEL}`; const ch = [...l.text], n = ch.length; const ws = ch.map((x) => c.measureText(x).width), tw = ws.reduce((a, b) => a + b, 0); const gap = n > 1 ? Math.min(l.size * 1.5, Math.max(0, (l.len * 0.74 - tw) / (n - 1))) : 0; let x = -(tw + gap * (n - 1)) / 2; const half = l.len / 2 || 1;
      ch.forEach((k, i) => { const m = x + ws[i] / 2, u = m / half; c.save(); c.translate(m, l.bend * (u * u - 0.35)); c.rotate(Math.atan((2 * l.bend * u) / half)); c.globalAlpha = 0.74 * fade; c.lineJoin = 'round'; c.strokeStyle = 'rgba(238,232,210,.28)'; c.lineWidth = l.size * 0.07; c.strokeText(k, 0, 0); c.fillStyle = '#191b1a'; c.fillText(k, 0, 0); c.restore(); x += ws[i] + gap; }); c.restore(); }
  }

  // ---------- warstwa dynamiczna ----------
  private drawTop(t: number) {
    const c = this.ctx, d = this.dpr, b = this.bcam, s = this.cam.z / b.z; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = SEA_DEEP; c.fillRect(0, 0, this.canvas.width, this.canvas.height); c.imageSmoothingEnabled = Math.abs(s - 1) > 0.001; const dx = (b.x - this.cam.x) * this.cam.z * d + this.canvas.width / 2 - (this.base.width / 2) * s, dy = (b.y - this.cam.y) * this.cam.z * d + this.canvas.height / 2 - (this.base.height / 2) * s; c.drawImage(this.base, Math.abs(s - 1) < 0.001 ? Math.round(dx) : dx, Math.abs(s - 1) < 0.001 ? Math.round(dy) : dy, this.base.width * s, this.base.height * s);
    c.setTransform(d, 0, 0, d, 0, 0); const g = this.game; this.markers = []; if (!g) return; const P = g.w.meta.provinces, z = this.cam.z;
    if (this.pick) { c.save(); c.setTransform(z * d, 0, 0, z * d, this.canvas.width / 2 - this.cam.x * z * d, this.canvas.height / 2 - this.cam.y * z * d); c.fillStyle = 'rgba(214,168,74,.42)'; c.strokeStyle = '#e7c36a'; c.lineWidth = 1.2 / z; for (const p of this.pick) { const q = provPath(this.geo, p, z < 1.25); c.fill(q, 'evenodd'); c.stroke(q); } c.restore(); }
    if (this.reach && this.showArmies) { c.save(); c.setTransform(z * d, 0, 0, z * d, this.canvas.width / 2 - this.cam.x * z * d, this.canvas.height / 2 - this.cam.y * z * d); for (const [p, k] of this.reach) { c.fillStyle = k === 2 ? 'rgba(196,62,48,.34)' : p >= this.land ? 'rgba(120,170,190,.2)' : 'rgba(236,226,190,.2)'; c.fill(provPath(this.geo, p, z < 1.25), 'evenodd'); } c.restore(); }
    if (!this.showArmies) return; const sel = new Set(this.selArmies);
    // rozkazy marszu
    for (const a of g.s.armies) { if (a.c !== this.me || !a.path.length) continue; this.route(c, a, sel.has(a.id), P); }
    // znaczniki
    const by = new Map<string, { p: number; c: number; n: number; ids: number[]; x: number; y: number }>(); const e = t < 1 ? 1 - (1 - t) ** 3 : 1; for (const a of g.s.armies) { let x = P[a.p].x, y = P[a.p].y; let key = `${a.p}:${a.c}`; const f = t < 1 ? this.from.get(a.id) : undefined; if (f) { x = f[0] + (x - f[0]) * e; y = f[1] + (y - f[1]) * e; key += ':' + a.id; } const m = by.get(key); const n = a.u[0] + a.u[1] + a.u[2] + a.u[3] + a.u[4] + a.u[5]; if (m) { m.n += n; m.ids.push(a.id); } else by.set(key, { p: a.p, c: a.c, n, ids: [a.id], x, y }); }
    const l = [...by.values()]; const rank = (m: { c: number; n: number }) => (m.c === this.me ? 1e6 : g.hostile(this.me, m.c) ? 1e5 : 0) + m.n; l.sort((x, y) => rank(y) - rank(x)); const taken: [number, number, number, number][] = []; const fs = z > 2.4 ? 12 : z > 1 ? 11 : 10; c.font = `600 ${fs}px ${UI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; const stack = new Map<number, number>(); const draw: Marker[] = [];
    for (const m of l) { let [x, y] = this.toScreen(m.x, m.y); if (x < -40 || y < -20 || x > this.w + 40 || y > this.h + 20) continue; const own = m.c === this.me, seld = m.ids.some((i) => sel.has(i)); if (z < 0.75 && !own && !seld && m.n * z < 3.2) continue; const k = stack.get(m.p) ?? 0; stack.set(m.p, k + 1); y += k * (fs + 7); const txt = m.n >= 9.95 ? String(Math.round(m.n)) : m.n.toFixed(1).replace('.', ','); const w = Math.max(20, c.measureText(txt).width + 13), h = fs + 5; if (!own && !seld && z < 2.4 && taken.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < (q[3] + h) / 2)) continue; taken.push([x, y, w, h]); draw.push({ p: m.p, c: m.c, n: m.n, ids: m.ids, x, y, w, h }); }
    for (let i = draw.length - 1; i >= 0; i--) { const m = draw[i], own = m.c === this.me, seld = m.ids.some((k) => sel.has(k)); const x0 = Math.round(m.x - m.w / 2), y0 = Math.round(m.y - m.h / 2); c.fillStyle = seld ? '#e9dfc0' : own ? '#23292a' : '#1b1f20'; c.fillRect(x0, y0, m.w, m.h); c.fillStyle = g.s.countries[m.c].color; c.fillRect(x0, y0, 4, m.h); const st = seld ? '#fff6d8' : own ? '#d6a84a' : g.hostile(this.me, m.c) ? '#d2503f' : g.allied(this.me, m.c) ? '#5fa87a' : '#0d0f10'; c.strokeStyle = st; c.lineWidth = seld ? 2 : 1; c.strokeRect(x0 + 0.5, y0 + 0.5, m.w - 1, m.h - 1); c.fillStyle = seld ? '#1a1d1d' : '#ece7d6'; c.fillText(m.n >= 9.95 ? String(Math.round(m.n)) : m.n.toFixed(1).replace('.', ','), m.x + 2, m.y + 0.5); this.markers.push(m); }
    // postep oblezen
    if (z > 1) for (const k of Object.keys(g.s.siege)) { const p = +k, [x, y] = this.toScreen(P[p].x, P[p].y); if (x < 0 || y < 0 || x > this.w || y > this.h) continue; c.strokeStyle = '#d2503f'; c.lineWidth = 2; c.beginPath(); c.arc(x, y - 17, 5, 0, Math.PI * 2); c.stroke(); }
  }
  private route(c: CanvasRenderingContext2D, a: Army, sel: boolean, P: { x: number; y: number }[]) {
    const pts = [a.p, ...a.path].map((p) => this.toScreen(P[p].x, P[p].y)); const to = a.path[a.path.length - 1]; const war = this.game!.enter(a.c, to) === 2; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.strokeStyle = 'rgba(10,12,12,.6)'; c.lineWidth = sel ? 5 : 3.6; c.stroke(); c.strokeStyle = war ? '#de5a45' : '#e7c36a'; c.lineWidth = sel ? 2.6 : 1.7; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]); const e = pts[pts.length - 1], f = pts[pts.length - 2]; const an = Math.atan2(e[1] - f[1], e[0] - f[0]); c.translate(e[0], e[1]); c.rotate(an); c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5.5); c.lineTo(-2.5, 0); c.lineTo(-5, 5.5); c.closePath(); c.fillStyle = war ? '#de5a45' : '#e7c36a'; c.strokeStyle = 'rgba(10,12,12,.7)'; c.lineWidth = 1.4; c.stroke(); c.fill(); c.restore();
  }
}

/** Os glowna najwiekszego zwartego obszaru panstwa plus krzywizna. */
function countryLabels(g: Game): CountryLabel[] {
  const out: CountryLabel[] = [], P = g.w.meta.provinces, seen = new Uint8Array(g.w.land); g.s.countries.forEach((C, c) => {
    if (!C.alive) return; const comps: number[][] = []; for (const s of g.ownedBy(c)) { if (seen[s]) continue; const q = [s]; seen[s] = 1; for (let i = 0; i < q.length; i++) for (const l of g.w.links[q[i]]) if (l.to < g.w.land && !seen[l.to] && g.s.owner[l.to] === c) { seen[l.to] = 1; q.push(l.to); } comps.push(q); }
    comps.sort((a, b) => b.length - a.length); comps.forEach((q, k) => {
      if (k > 0 && (q.length < 14 || k > 3)) return; let sw = 0, mx = 0, my = 0; const w = q.map((p) => P[p].r * P[p].r + 0.5); q.forEach((p, i) => { sw += w[i]; mx += P[p].x * w[i]; my += P[p].y * w[i]; }); mx /= sw; my /= sw; let xx = 0, yy = 0, xy = 0; q.forEach((p, i) => { const a = P[p].x - mx, b = P[p].y - my, r2 = (P[p].r * P[p].r) / 3; xx += w[i] * (a * a + r2); yy += w[i] * (b * b + r2); xy += w[i] * a * b; }); xx /= sw; yy /= sw; xy /= sw; let ang = 0.5 * Math.atan2(2 * xy, xx - yy); if (Math.abs(ang) > 1.15) ang = Math.sign(ang) * 1.15; const co = Math.cos(ang), si = Math.sin(ang); let l0 = Infinity, l1 = -Infinity, vv = 0; q.forEach((p, i) => { const a = P[p].x - mx, b = P[p].y - my, u = a * co + b * si, v = -a * si + b * co; l0 = Math.min(l0, u - P[p].r); l1 = Math.max(l1, u + P[p].r); vv += w[i] * (v * v + (P[p].r * P[p].r) / 3); }); const len = (l1 - l0) * 0.92, thick = Math.sqrt(vv / sw) * 3.2; const half = len / 2 || 1; const mid = (l0 + l1) / 2; let s4 = 0, s2 = 0, s0 = 0, t2 = 0, t0 = 0; q.forEach((p, i) => { const a = P[p].x - mx, b = P[p].y - my, u = (a * co + b * si - mid) / half, v = -a * si + b * co; s4 += w[i] * u ** 4; s2 += w[i] * u * u; s0 += w[i]; t2 += w[i] * u * u * v; t0 += w[i] * v; }); const det = s4 * s0 - s2 * s2; let bend = det > 1e-9 && q.length > 4 ? (t2 * s0 - t0 * s2) / det : 0; bend = Math.max(-len * 0.16, Math.min(len * 0.16, bend * 0.7));
      const text = C.name.toLocaleUpperCase('pl'); const size = Math.min(thick * 0.5, (len * 0.8) / (text.length * 0.68), 170); if (size < 0.8) return; out.push({ c, text, cx: mx + mid * co, cy: my + mid * si, ang, bend, len, size });
    });
  }); return out;
}
