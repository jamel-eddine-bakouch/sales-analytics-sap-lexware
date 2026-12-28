import { useMemo, useState } from "react";
import { isOn, useFilters, where } from "../filters";
import { useQueries } from "../useQuery";
import { Card } from "../components/ui";
import { EChart, axisX, axisY } from "../components/EChart";
import { ACCENT_SOFT, DARK, ORANGE, SERIES, eur, growth, num, pct , STRIPE } from "../format";
import { eurAxis } from "../format";

const ABC = { A: ORANGE, B: ACCENT_SOFT, C: "#c9cdd4" } as Record<string, string>;

export default function Products({ onOpen }: { onOpen: (code: string) => void }) {
  const { f, toggle } = useFilters();
  const [sort, setSort] = useState<{ k: string; asc: boolean }>({ k: "rev", asc: false });
  // the table and ABC chart keep every product (selected ones are highlighted); the donut keeps every brand
  const WX = where(f, { skip: ["products"] }), WPX = where(f, { prevYear: true, skip: ["products"] });
  const WB = where(f, { skip: ["brands"] }), WBP = where(f, { prevYear: true, skip: ["brands"] });
  const d = useQueries({
    cur: `select p.product_code, p.product_name, p.brand, p.category, p.photo_file, coalesce(s.rev, 0) rev, coalesce(s.cartons, 0) cartons, coalesce(s.profit, 0) profit
          from dim_product p left join (select product_code, sum(revenue) rev, sum(cartons) cartons, sum(profit) profit from sales ${WX} group by 1) s using (product_code)
          ${f.brands.length || f.categories.length ? where({ ...f, segments: [], cities: [] }, { noDate: true }).replace(/brand/g, "p.brand").replace(/category/g, "p.category") : ""}`,
    prev: `select product_code, sum(revenue) rev, sum(cartons) cartons from sales ${WPX} group by 1`,
    brand: `select brand, sum(revenue) v from sales ${WB} group by 1 order by 2 desc`,
    brandp: `select brand, sum(revenue) v from sales ${WBP} group by 1`,
  });

  const rows = useMemo(() => {
    if (!d) return [];
    const prev = new Map(d.prev.map((r) => [r.product_code, r]));
    const tot = d.cur.reduce((a, r) => a + r.rev, 0);
    let acc = 0;
    const byRev = [...d.cur].sort((a, b) => b.rev - a.rev).map((r) => {
      acc += r.rev;
      const cls = acc / tot <= 0.8 || acc === r.rev ? "A" : acc / tot <= 0.95 ? "B" : "C";
      const pv: any = prev.get(r.product_code);
      return { ...r, cls, cum: (100 * acc) / tot, yoy: growth(r.rev, pv?.rev), margin: r.rev ? (100 * r.profit) / r.rev : 0, prevRev: pv?.rev ?? 0, prevCartons: pv?.cartons ?? 0 };
    });
    return byRev;
  }, [d]);

  if (!d) return <div className="grid" />;
  const sorted = [...rows].sort((a: any, b: any) => (sort.asc ? 1 : -1) * (typeof a[sort.k] === "string" ? a[sort.k].localeCompare(b[sort.k]) : (a[sort.k] || 0) - (b[sort.k] || 0)));
  const th = (k: string, label: string, cls = "") => <th className={cls} onClick={() => setSort({ k, asc: sort.k === k ? !sort.asc : false })}>{label}{sort.k === k ? (sort.asc ? " ↑" : " ↓") : ""}</th>;
  const nA = rows.filter((r) => r.cls === "A").length, nB = rows.filter((r) => r.cls === "B").length;

  // price-volume-mix bridge, last year -> selected period (cartons as the volume unit)
  const pick = f.products.length ? rows.filter((r) => f.products.includes(r.product_code)) : rows;
  const R0 = pick.reduce((a, r) => a + r.prevRev, 0), Q0 = pick.reduce((a, r) => a + r.prevCartons, 0);
  const R1 = pick.reduce((a, r) => a + r.rev, 0), Q1 = pick.reduce((a, r) => a + r.cartons, 0), P0 = R0 / Q0;
  let mixT = 0, priceT = 0;
  for (const r of pick) {
    if (!r.cartons) continue;
    const p1 = r.rev / r.cartons, p0 = r.prevCartons ? r.prevRev / r.prevCartons : p1;
    mixT += r.cartons * p0; priceT += r.cartons * (p1 - p0);
  }
  const vol = (Q1 - Q0) * P0, mix = mixT - Q1 * P0, price = priceT;
  const steps = [{ n: "Last year", v: R0, t: true }, { n: "Volume", v: vol }, { n: "Mix", v: mix }, { n: "Price", v: price }, { n: "Selected", v: R1, t: true }];
  let run = 0;
  const wf = steps.map((s) => { const b = s.t ? 0 : Math.min(run, run + s.v); const h = s.t ? s.v : Math.abs(s.v); run = s.t ? s.v : run + s.v; return { ...s, base: b, h }; });
  const lo = Math.min(...wf.filter((s) => !s.t).map((s) => s.base), R0, R1) * 0.96;
  const brandPrev = new Map(d.brandp.map((r) => [r.brand, r.v]));

  return (
    <div className="grid" style={{ gridTemplateColumns: "1.3fr 1fr", gridTemplateRows: "minmax(0,1fr) minmax(0,1fr)" }}>
      <Card title="All products" icon="▤" hint="click a row to filter · 3D opens the pack" style={{ gridRow: "1 / 3" }}>
        <div className="scroll">
          <table className="tbl">
            <thead><tr>{th("product_name", "Product")}{th("brand", "Brand")}{th("category", "Category")}{th("rev", "Revenue", "n")}{th("yoy", "vs LY", "n")}{th("cartons", "Cartons", "n")}{th("margin", "Margin", "n")}{th("cls", "ABC", "n")}<th /></tr></thead>
            <tbody>{sorted.map((r) => (
              <tr key={r.product_code} onClick={() => toggle("products", r.product_code)} className={f.products.length ? (f.products.includes(r.product_code) ? "sel" : "dim") : ""}>
                <td>{r.photo_file ? <img className="thumb" src={`packs/${r.photo_file}`} alt="" /> : <span className="ph">{r.category[0]}</span>}{r.product_name}</td>
                <td>{r.brand}</td><td>{r.category}</td>
                <td className="n">{eur(r.rev, 1)}</td><td className={`n ${r.yoy >= 0 ? "up" : "down"}`}>{pct(r.yoy)}</td>
                <td className="n">{num(r.cartons)}</td><td className="n">{r.margin.toFixed(1)}%</td>
                <td className="n"><span className="abc" style={{ background: ABC[r.cls] }}>{r.cls}</span></td>
                <td className="n"><button className="open3d" title="Open in 3D" onClick={(e) => { e.stopPropagation(); onOpen(r.product_code); }}>3D</button></td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>
      <Card title="ABC analysis" icon="▥" hint={`click a bar to filter · ${nA} A · ${nB} B · ${rows.length - nA - nB} C`}>
        <div style={{ flex: 1, minHeight: 0 }}>
          <EChart option={{
            tooltip: { trigger: "item", formatter: (p: any) => { const r = rows[p.dataIndex]; return `<b>${r.product_name}</b><br>${eur(r.rev, 1)} · class ${r.cls}<br>cumulative ${r.cum.toFixed(0)}%`; } },
            grid: { left: 48, right: 10, top: 16, bottom: 18 }, xAxis: axisX(rows.map((r) => r.product_code), { axisLabel: { show: false } }), yAxis: axisY(eurAxis),
            series: [{ type: "bar", barWidth: "70%", cursor: "pointer", data: rows.map((r) => ({ value: r.rev, itemStyle: { color: ABC[r.cls], decal: r.cls === "A" ? STRIPE : undefined, opacity: isOn(f.products, r.product_code) ? 1 : 0.28, borderRadius: [6, 6, 0, 0] } })),
              markLine: { symbol: "none", lineStyle: { color: DARK, type: "dashed" }, label: { formatter: (p: any) => p.name, color: DARK, fontWeight: 700 },
                data: [{ name: "80%", xAxis: nA - 0.5 }, { name: "95%", xAxis: nA + nB - 0.5 }] } }],
          }} onClick={(p) => p.componentType === "series" && rows[p.dataIndex] && toggle("products", rows[p.dataIndex].product_code)} />
        </div>
      </Card>
      <div className="grid" style={{ gridTemplateColumns: "1.2fr 1fr" }}>
        <Card title="Why revenue changed" icon="⇅" hint={f.products.length ? `selected products vs last year` : "vs last year · price · volume · mix"}>
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              tooltip: { trigger: "item", formatter: (p: any) => `${wf[p.dataIndex].n}: ${wf[p.dataIndex].t ? eur(wf[p.dataIndex].v, 2) : (wf[p.dataIndex].v >= 0 ? "+" : "") + eur(wf[p.dataIndex].v, 2)}` },
              grid: { left: 52, right: 8, top: 26, bottom: 24 }, xAxis: axisX(wf.map((s) => s.n)), yAxis: axisY((v) => eur(v, 1), { min: Math.floor(lo / 1e5) * 1e5 }),
              series: [
                { type: "bar", stack: "w", silent: true, itemStyle: { color: "transparent" }, data: wf.map((s) => (s.t ? Math.floor(lo / 1e5) * 1e5 : s.base)) },
                { type: "bar", stack: "w", barWidth: "52%", data: wf.map((s) => ({ value: s.t ? s.v - Math.floor(lo / 1e5) * 1e5 : s.h, itemStyle: { color: s.t ? DARK : s.v >= 0 ? ORANGE : "#c9cdd4", borderRadius: 8 } })),
                  label: { show: true, position: "top", fontWeight: 700, color: DARK, fontSize: 11, formatter: (p: any) => (wf[p.dataIndex].t ? eur(wf[p.dataIndex].v) : `${wf[p.dataIndex].v >= 0 ? "+" : ""}${eur(wf[p.dataIndex].v)}`) } },
              ],
            }} />
          </div>
        </Card>
        <Card title="Revenue by brand" icon="◔" hint="click to filter">
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              tooltip: { trigger: "item", formatter: (p: any) => `${p.name}<br>${eur(p.value, 2)} (${p.percent}%)<br>vs LY ${pct(growth(p.value, brandPrev.get(p.name) as number))}` },
              legend: { bottom: 0, icon: "circle", itemWidth: 8, selectedMode: false, textStyle: { fontWeight: 600 } },
              series: [{ type: "pie", radius: ["48%", "74%"], center: ["50%", "44%"], itemStyle: { borderColor: "#fff", borderWidth: 3, borderRadius: 8 },
                label: { formatter: (p: any) => `{b|${p.name}}\n${pct(growth(p.value, brandPrev.get(p.name) as number), 0)}`, rich: { b: { fontWeight: 700, color: DARK } }, color: "#5e636e" },
                data: d.brand.map((r, i) => ({ name: r.brand, value: r.v, selected: f.brands.includes(r.brand), itemStyle: { color: SERIES[i], opacity: isOn(f.brands, r.brand) ? 1 : 0.3 } })), selectedOffset: 8 }],
            }} onClick={(p) => p.componentType === "series" && toggle("brands", p.name)} />
          </div>
        </Card>
      </div>
    </div>
  );
}
