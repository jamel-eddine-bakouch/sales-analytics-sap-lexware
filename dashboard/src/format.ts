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
/** Colour theme: "lavender" (default, mauve glass) or "orange" (the first design). Pick with ?theme=orange; the choice is remembered. */
export const THEME: "orange" | "lavender" = (() => {
  try {
    const q = new URLSearchParams(location.search).get("theme");
    if (q === "orange" || q === "lavender") { localStorage.setItem("theme", q); return q; }
    return localStorage.getItem("theme") === "orange" ? "orange" : "lavender";
  } catch { return "lavender"; }
})();
if (typeof document !== "undefined") document.documentElement.dataset.theme = THEME;
const T = THEME === "lavender"
  ? { accent: "#7b68d9", rgb: "123,104,217", soft: "#bcb2ee", fade: "#e3dff7", dark: "#1d1b26", grey: "#d3d0e2", up: "#5aa832", down: "#e5533d",
      series: ["#7b68d9", "#1d1b26", "#bcb2ee", "#8f8aa6", "#dcd8ec"], rowSel: "rgba(123,104,217,.10)" }
  : { accent: "#e8622c", rgb: "232,98,44", soft: "#f2a27d", fade: "#f6cdb9", dark: "#1f2125", grey: "#c9cdd4", up: "#2f8f4e", down: "#d14a2a",
      series: ["#e8622c", "#1f2125", "#f2a27d", "#7c8594", "#c9cdd4"], rowSel: "#fdeee6" };
export const ORANGE = T.accent, DARK = T.dark, GREY = T.grey, SOFT = "#f3f4f6";
export const ACCENT_SOFT = T.soft, ACCENT_FADE = T.fade, UP = T.up, DOWN = T.down;
export const SERIES = T.series;
/** vertical fade under a line, in the accent colour */
export const areaFade = (a = 0.28) => ({ type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `rgba(${T.rgb},${a})` }, { offset: 1, color: `rgba(${T.rgb},0)` }] });
/** the lavender theme draws highlighted bars with diagonal stripes, as in the reference design */
export const STRIPE: any = THEME === "lavender" ? { symbol: "rect", symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [3, 5], rotation: -Math.PI / 4, color: "rgba(255,255,255,0.28)" } : undefined;
export const eurAxis = (v: number) => eur(v, Math.abs(v) >= 1e6 ? 1 : 0);
