import { useEffect, useState } from "react";
import { useFilters, where } from "../filters";
import { useQueries } from "../useQuery";
import { Card } from "../components/ui";
import { EChart, axisX, axisY, echarts } from "../components/EChart";
import { DARK, MON, ORANGE, SERIES, eur, growth, pct } from "../format";

let mapReady: Promise<void> | null = null;
const loadMap = () => (mapReady ??= fetch(`${import.meta.env.BASE_URL}germany.json`).then((r) => r.json()).then((g) => echarts.registerMap("germany", { type: "FeatureCollection", features: [g] } as any)));

export default function Customers() {
  const { f } = useFilters();
  const [map, setMap] = useState(false);
  useEffect(() => { loadMap().then(() => setMap(true)); }, []);
  const W = where(f), WP = where(f, { prevYear: true });
  const d = useQueries({
    city: `select s.city, c.lat, c.lon, sum(revenue) v, count(distinct s.customer_key) n from sales s join (select distinct city, lat, lon from dim_customer where lat is not null) c using (city) ${W.replace(/\bcity\b/g, "s.city")} group by all order by v desc`,
    cityp: `select city, sum(revenue) v from sales ${WP} group by 1`,
    seg: `select segment, sum(revenue) v, count(distinct customer_key) n from sales ${W} group by 1 order by 2 desc`,
    segp: `select segment, sum(revenue) v from sales ${WP} group by 1`,
    act: `select strftime(date_trunc('month', invoice_date), '%Y-%m') m, count(distinct customer_key) filter (where customer_key <> 'ONLINE') n from sales ${W} group by 1 order by 1`,
    wl: `select strftime(date_trunc('month', first_invoice), '%Y-%m') m, count(*) won, 0 lost from dim_customer
           where customer_key <> 'ONLINE' and first_invoice between date '${f.from}' and date '${f.to}' and first_invoice > date '2024-01-31' group by 1
         union all
         select strftime(date_trunc('month', last_invoice), '%Y-%m'), 0, count(*) from dim_customer
           where status = 'lost' and last_invoice between date '${f.from}' and date '${f.to}' group by 1`,
    top: `select customer_name, segment, city, sum(revenue) v, max(invoice_date)::varchar last_inv from sales ${W} group by 1, 2, 3 order by v desc limit 14`,
    topp: `select customer_name, sum(revenue) v from sales ${WP} group by 1`,
    st: `select status, count(*) n from dim_customer where customer_key <> 'ONLINE' group by 1`,
  });
  if (!d) return <div className="grid" />;
  const cityPrev = new Map(d.cityp.map((r) => [r.city, r.v]));
  const segPrev = new Map(d.segp.map((r) => [r.segment, r.v]));
  const topPrev = new Map(d.topp.map((r) => [r.customer_name, r.v]));
  const maxV = Math.max(...d.city.map((r) => r.v), 1);
  const wlM = Array.from(new Set(d.wl.map((r) => r.m))).sort();
  const won = wlM.map((m) => d.wl.filter((r) => r.m === m).reduce((a, r) => a + r.won, 0));
  const lost = wlM.map((m) => -d.wl.filter((r) => r.m === m).reduce((a, r) => a + r.lost, 0));
  const ml = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

  return (
    <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr", gridTemplateRows: "minmax(0,1fr) minmax(0,1fr)" }}>
      <Card title="Revenue by city" icon="⌖" hint="bubble = revenue · % vs last year" style={{ gridRow: "1 / 3" }}>
        <div style={{ flex: 1, minHeight: 0 }}>
          {map && <EChart option={{
            tooltip: { trigger: "item", formatter: (p: any) => p.data ? `<b>${p.data.name}</b><br>${eur(p.data.value[2], 2)} · ${p.data.n} customers<br>vs LY ${pct(growth(p.data.value[2], cityPrev.get(p.data.name) as number))}` : p.name },
            geo: { map: "germany", roam: false, layoutCenter: ["50%", "50%"], layoutSize: "96%", itemStyle: { areaColor: "#f3f4f6", borderColor: "#d3d6dc", borderWidth: 1.2 }, emphasis: { disabled: true }, silent: true },
            series: [{ type: "scatter", coordinateSystem: "geo", symbolSize: (v: number[]) => 10 + 44 * Math.sqrt(v[2] / maxV),
              itemStyle: { color: ORANGE, opacity: 0.85, borderColor: "#fff", borderWidth: 2 },
              label: { show: true, position: "right", formatter: (p: any) => `{n|${p.data.name}}\n${eur(p.data.value[2])} · ${pct(growth(p.data.value[2], cityPrev.get(p.data.name) as number), 0)}`, color: "#5e636e", fontSize: 11, rich: { n: { fontWeight: 800, color: DARK, fontSize: 12 } } },
              labelLayout: { hideOverlap: true },
              data: d.city.map((r) => ({ name: r.city, n: r.n, value: [r.lon, r.lat, r.v] })) }],
          }} />}
        </div>
      </Card>
      <Card title="Revenue by segment" icon="▥" hint="vs last year">
        <div style={{ flex: 1, minHeight: 0 }}>
          <EChart option={{
            grid: { left: 138, right: 96, top: 4, bottom: 4 }, tooltip: { trigger: "item", formatter: (p: any) => `${p.name}<br>${eur(p.value, 2)} · ${d.seg[p.dataIndex].n} customers` },
            xAxis: { type: "value", show: false }, yAxis: { type: "category", inverse: true, data: d.seg.map((r) => r.segment), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: DARK, fontWeight: 600 } },
            series: [{ type: "bar", barWidth: 18, showBackground: true, backgroundStyle: { color: "#f1f2f5", borderRadius: 9 },
              data: d.seg.map((r, i) => ({ value: r.v, itemStyle: { color: SERIES[i % SERIES.length], borderRadius: 9 } })),
              label: { show: true, position: "right", fontWeight: 700, color: DARK, formatter: (p: any) => { const g = growth(p.value, segPrev.get(d.seg[p.dataIndex].segment) as number); return `${eur(p.value)}  {${g >= 0 ? "u" : "d"}|${pct(g, 0)}}`; },
                rich: { u: { color: "#2f8f4e", fontWeight: 800 }, d: { color: "#d14a2a", fontWeight: 800 } } } }],
          }} />
        </div>
      </Card>
      <Card title="Active customers & churn" icon="☺" hint={`${d.st.find((r) => r.status === "active")?.n ?? 0} active · ${d.st.find((r) => r.status === "lost")?.n ?? 0} lost (90 days without an invoice)`}>
        <div style={{ flex: 1, minHeight: 0 }}>
          <EChart option={{
            tooltip: { trigger: "axis" },
            grid: [{ left: 40, right: 8, top: 10, height: "46%" }, { left: 40, right: 8, top: "64%", bottom: 22 }],
            xAxis: [axisX(d.act.map((r) => ml(r.m)), { gridIndex: 0, axisLabel: { show: false } }), axisX(wlM.map(ml), { gridIndex: 1 })],
            yAxis: [axisY(undefined, { gridIndex: 0, scale: true }), axisY((v) => String(Math.abs(v)), { gridIndex: 1, minInterval: 1 })],
            series: [
              { name: "Active B2B customers", type: "line", smooth: true, symbol: "none", data: d.act.map((r) => r.n), lineStyle: { width: 3, color: ORANGE }, itemStyle: { color: ORANGE }, xAxisIndex: 0, yAxisIndex: 0,
                areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(232,98,44,.22)" }, { offset: 1, color: "rgba(232,98,44,0)" }] } } },
              { name: "Won", type: "bar", stack: "wl", data: won, itemStyle: { color: "#2f8f4e", borderRadius: 3 }, xAxisIndex: 1, yAxisIndex: 1 },
              { name: "Lost", type: "bar", stack: "wl", data: lost, itemStyle: { color: "#d14a2a", borderRadius: 3 }, xAxisIndex: 1, yAxisIndex: 1 },
            ],
          }} />
        </div>
      </Card>
      <Card title="Top customers" icon="★" hint="in the selected period" style={{ gridColumn: "2 / 4" }}>
        <div className="scroll">
          <table className="tbl">
            <thead><tr><th>#</th><th>Customer</th><th>Segment</th><th>City</th><th className="n">Revenue</th><th className="n">vs LY</th><th className="n">Last invoice</th></tr></thead>
            <tbody>{d.top.map((r, i) => { const g = growth(r.v, topPrev.get(r.customer_name) as number); return (
              <tr key={r.customer_name}><td style={{ color: "#9aa0aa", fontWeight: 800 }}>{i + 1}</td><td><b>{r.customer_name}</b></td><td>{r.segment}</td><td>{r.city}</td>
                <td className="n">{eur(r.v, 1)}</td><td className={`n ${g >= 0 ? "up" : "down"}`}>{Number.isFinite(g) ? pct(g) : "new"}</td><td className="n">{r.last_inv}</td></tr>); })}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
