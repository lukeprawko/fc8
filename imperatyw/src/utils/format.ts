export const num = (v: number, d = 0) => v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const gold = (v: number) => (Math.abs(v) >= 1000 ? num(Math.round(v)) : num(Math.round(v * 10) / 10, Math.abs(v) < 100 ? 1 : 0));
export const signed = (v: number) => (v >= 0 ? '+' : '−') + gold(Math.abs(v));
export const people = (v: number) => (v >= 1e9 ? num(v / 1e9, 2) + ' mld' : v >= 1e6 ? num(v / 1e6, v < 1e7 ? 1 : 0) + ' mln' : v >= 1e3 ? num(v / 1e3) + ' tys.' : num(v));
export const troops = (v: number) => num(v, v < 10 ? 1 : 0) + ' tys.';
export const plural = (n: number, a: string, b: string, c: string) => { const d = n % 10, h = n % 100; return `${num(n)} ${n === 1 ? a : d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c}`; };
