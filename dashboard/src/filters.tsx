import { createContext, useContext } from "react";

export type Filters = {
  from: string; to: string; preset: string;
  segments: string[]; cities: string[]; brands: string[]; categories: string[];
  products: string[]; customers: string[];
};
export type ListKey = "segments" | "cities" | "brands" | "categories" | "products" | "customers";
export const LIST_KEYS: ListKey[] = ["categories", "brands", "products", "segments", "cities", "customers"];

export const FilterCtx = createContext<{
  f: Filters; set: (p: Partial<Filters>) => void; dataEnd: string; dataStart: string;
  /** click-to-filter: adds the value to a filter, or removes it when it is already selected */
  toggle: (k: ListKey, v: string) => void;
  /** click-to-drill: narrows the whole dashboard to one period */
  drill: (from: string, to: string) => void;
}>(null as any);
export const useFilters = () => useContext(FilterCtx);

/** only real ISO dates ever reach SQL */
export const isISODate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const lit = (a: string[]) => a.map((x) => `'${x.replace(/'/g, "''")}'`).join(",");
const shiftYear = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
const COL: Record<ListKey, string> = { segments: "segment", cities: "city", brands: "brand", categories: "category", products: "product_code", customers: "customer_name" };
const PRODUCT_DIMS: ListKey[] = ["brands", "categories", "products"];

/**
 * WHERE clause for the sales table.
 * prevYear moves the date window one year back; skip leaves out the filters of the chart that is being clicked,
 * so that chart keeps showing every item and highlights the selected ones instead of hiding the rest.
 */
export function where(f: Filters, opts: { prevYear?: boolean; noDate?: boolean; noProductDims?: boolean; skip?: ListKey[] } = {}) {
  const c: string[] = [];
  if (!isISODate(f.from) || !isISODate(f.to)) throw new Error("invalid date filter");
  if (!opts.noDate) {
    const from = opts.prevYear ? shiftYear(f.from, -1) : f.from, to = opts.prevYear ? shiftYear(f.to, -1) : f.to;
    c.push(`invoice_date between date '${from}' and date '${to}'`);
  }
  for (const k of LIST_KEYS) {
    if (!f[k].length || opts.skip?.includes(k)) continue;
    if (opts.noProductDims && PRODUCT_DIMS.includes(k)) continue;
    c.push(`${COL[k]} in (${lit(f[k])})`);
  }
  return c.length ? `where ${c.join(" and ")}` : "";
}

/** true when a value should be drawn highlighted: nothing is selected in that filter, or it is one of the selected */
export const isOn = (sel: string[], v: string) => !sel.length || sel.includes(v);

export function presets(dataEnd: string, dataStart: string) {
  const y = Number(dataEnd.slice(0, 4));
  const d = new Date(dataEnd);
  const back = new Date(d); back.setDate(back.getDate() - 364);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return [
    { id: "ytd", label: `${y} YTD`, from: `${y}-01-01`, to: dataEnd },
    { id: "l12m", label: "Last 12 months", from: iso(back), to: dataEnd },
    { id: "py", label: String(y - 1), from: `${y - 1}-01-01`, to: `${y - 1}-12-31` },
    { id: "ramadan", label: `Ramadan ${y}`, from: `${y}-01-28`, to: `${y}-03-19` },
    { id: "all", label: "All time", from: dataStart, to: dataEnd },
  ];
}

/** first and last day of the period a chart point stands for */
export function periodOf(x: string, g: "day" | "week" | "month" | "year"): [string, string] {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (g === "year") return [`${x}-01-01`, `${x}-12-31`];
  if (g === "month") { const [y, m] = x.split("-").map(Number); return [`${x}-01`, iso(new Date(Date.UTC(y, m, 0)))]; }
  if (g === "week") { const d = new Date(`${x}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 6); return [x, iso(d)]; }
  return [x, x];
}
