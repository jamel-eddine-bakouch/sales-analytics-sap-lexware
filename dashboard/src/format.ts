export const eur = (v: number, d?: number) => {
  const a = Math.abs(v ?? 0), s = v < 0 ? "−" : "";
  if (a >= 1e6) return `${s}€${(a / 1e6).toFixed(d ?? 2)}M`;
  if (a >= 1e3) return `${s}€${(a / 1e3).toFixed(d ?? 0)}k`;
  return `${s}€${a.toFixed(0)}`;
};
export const num = (v: number) => Math.round(v ?? 0).toLocaleString("en-US");
export const pct = (v: number, d = 1) => (Number.isFinite(v) ? `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}%` : "–");
export const growth = (a: number, b: number) => (b ? (a / b - 1) * 100 : NaN);
export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const ORANGE = "#e8622c", DARK = "#1f2125", GREY = "#c9cdd4", SOFT = "#f3f4f6";
export const SERIES = ["#e8622c", "#1f2125", "#f2a27d", "#7c8594", "#c9cdd4"];
export const eurAxis = (v: number) => eur(v, Math.abs(v) >= 1e6 ? 1 : 0);
