import { createContext, useContext } from "react";

export type Filters = { from: string; to: string; preset: string; segments: string[]; cities: string[]; brands: string[]; categories: string[] };
export const FilterCtx = createContext<{ f: Filters; set: (p: Partial<Filters>) => void; dataEnd: string; dataStart: string }>(null as any);
export const useFilters = () => useContext(FilterCtx);

const lit = (a: string[]) => a.map((x) => `'${x.replace(/'/g, "''")}'`).join(",");
const shiftYear = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;

/** WHERE clause for the sales table. prevYear=true moves the date window one year back for comparisons. */
export function where(f: Filters, opts: { prevYear?: boolean; noDate?: boolean; noProductDims?: boolean } = {}) {
  const c: string[] = [];
  if (!opts.noDate) {
    const from = opts.prevYear ? shiftYear(f.from, -1) : f.from, to = opts.prevYear ? shiftYear(f.to, -1) : f.to;
    c.push(`invoice_date between date '${from}' and date '${to}'`);
  }
  if (f.segments.length) c.push(`segment in (${lit(f.segments)})`);
  if (f.cities.length) c.push(`city in (${lit(f.cities)})`);
  if (!opts.noProductDims) {
    if (f.brands.length) c.push(`brand in (${lit(f.brands)})`);
    if (f.categories.length) c.push(`category in (${lit(f.categories)})`);
  }
  return c.length ? `where ${c.join(" and ")}` : "";
}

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
