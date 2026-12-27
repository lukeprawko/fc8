export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const r1 = (v: number) => Math.round(v * 10) / 10;
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const sum = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
export const fmtDate = (day: number) => { const d = dayToDate(day); return `${d[2]} ${MONTHS[d[1] - 1]} ${d[0]}`; };
export const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
/** Dni od 1.01.1 (kalendarz gregorianski proleptyczny). */
export function dateToDay([y, m, d]: [number, number, number]) { const D = new Date(Date.UTC(2000, m - 1, d)); D.setUTCFullYear(y); return Math.round(D.getTime() / 864e5); }
export function dayToDate(day: number): [number, number, number] { const D = new Date(day * 864e5); return [D.getUTCFullYear(), D.getUTCMonth() + 1, D.getUTCDate()]; }
/** Kopiec binarny dla wyszukiwania tras. */
export class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop(): number { const k = this.k, v = this.v, out = v[0], lk = k.pop()!, lv = v.pop()!; const n = k.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } return out; }
}
