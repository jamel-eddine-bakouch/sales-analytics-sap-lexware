/**
 * Four suggested additions, built on the same clean data:
 *  1 Regions & targets   2 Customers at risk   3 Forecast & Ramadan 2027 plan   4 Cross-sell
 */
import { useMemo, useState } from "react";
import { useFilters, where } from "../filters";
import { useQueries } from "../useQuery";
import { Card, Kpi } from "../components/ui";
import { EChart, axisX, axisY } from "../components/EChart";
import { ACCENT_FADE, ACCENT_SOFT, DARK, DOWN, GREY, MON, ORANGE, STRIPE, UP, areaFade, eur, eurAxis, growth, num, pct } from "../format";

const REGION = `case when city in ('Hamburg','Hannover','Berlin') then 'North & East'
  when city in ('Köln','Düsseldorf','Dortmund','Bonn') then 'West (NRW)'
  when city in ('Frankfurt am Main','Mannheim') then 'Rhine-Main'
  when city in ('Nürnberg','München','Stuttgart') then 'South' end`;
const REGIONS = [
  { r: "West (NRW)", cities: "Köln · Düsseldorf · Dortmund · Bonn" },
  { r: "Rhine-Main", cities: "Frankfurt · Mannheim" },
  { r: "North & East", cities: "Hamburg · Berlin · Hannover" },
  { r: "South", cities: "München · Nürnberg · Stuttgart" },
];
const dshort = (s: string) => { const d = new Date(s); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* ---------------- 1 Regions & targets ---------------- */
const REGION_CITIES: Record<string, string[]> = {
  "West (NRW)": ["Köln", "Düsseldorf", "Dortmund", "Bonn"], "Rhine-Main": ["Frankfurt am Main", "Mannheim"],
  "North & East": ["Hamburg", "Berlin", "Hannover"], South: ["München", "Nürnberg", "Stuttgart"],
};
const cond = (w: string) => (w ? w.replace(/^where /, "") : "true");
const prevY = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;

export function IdeaRegions() {
  const { f, set, toggle } = useFilters();
  const WF = cond(where(f, { noDate: true, skip: ["cities"] })); // every region stays visible; city filter picks a region
  const cur = `invoice_date between date '${f.from}' and date '${f.to}'`;
  const prev = `invoice_date between date '${prevY(f.from)}' and date '${prevY(f.to)}'`;
  const d = useQueries({
    reg: `select ${REGION} region, sum(revenue) filter (where ${cur}) a, sum(revenue) filter (where ${prev}) b,
                 count(distinct customer_key) filter (where ${cur}) n from sales where ${WF} group by 1`,
    k: `select (select sum(plan_net_eur) from fct_plan) / (select sum(revenue) from sales where year(invoice_date) = 2025) k`,
    monA: `select ${REGION} region, strftime(invoice_date, '%Y-%m') m, sum(revenue) v from sales where ${cur} and ${WF} and ${REGION} is not null group by 1, 2`,
    monB: `select ${REGION} region, strftime(invoice_date + interval 1 year, '%Y-%m') m, sum(revenue) v from sales where ${prev} and ${WF} and ${REGION} is not null group by 1, 2`,
    mov: `with x as (select ${REGION} region, product_code, any_value(product_name) product_name,
                            coalesce(sum(revenue) filter (where ${cur}), 0) - coalesce(sum(revenue) filter (where ${prev}), 0) dv
                     from sales where ${WF} and ${REGION} is not null group by 1, 2)
          select region, arg_max(product_name, dv) up, arg_max(product_code, dv) upc, max(dv) upv, arg_min(product_name, dv) dn, arg_min(product_code, dv) dnc, min(dv) dnv from x group by 1`,
    lost: `select ${REGION} region, count(*) n from dim_customer where status = 'lost' group by 1`,
  });
  if (!d) return <div className="grid" />;
  const k = d.k[0].k; // plan growth 2026 vs 2025, applied to each region's sales in the same period last year
  const by = new Map(d.reg.map((r) => [r.region, r]));
  const mov = new Map(d.mov.map((r) => [r.region, r]));
  const lost = new Map(d.lost.map((r) => [r.region, r.n]));
  const months = Array.from(new Set(d.monA.map((r) => r.m))).sort();
  const heat: any[] = [];
  REGIONS.forEach((R, yi) => months.forEach((m, xi) => {
    const a = d.monA.find((x) => x.region === R.r && x.m === m)?.v ?? 0, b = d.monB.find((x) => x.region === R.r && x.m === m)?.v;
    if (b) heat.push([xi, yi, Math.round((100 * a) / (b * k))]);
  }));
  const totA = REGIONS.reduce((a, R) => a + (by.get(R.r)?.a ?? 0), 0), totT = REGIONS.reduce((a, R) => a + (by.get(R.r)?.b ?? 0) * k, 0);
  const selR = REGIONS.find((R) => f.cities.length && REGION_CITIES[R.r].every((c) => f.cities.includes(c)) && f.cities.length === REGION_CITIES[R.r].length)?.r;
  const pickRegion = (r: string) => set({ cities: selR === r ? [] : REGION_CITIES[r] });
  const ml = (m: string) => (months.length > 12 ? `${MON[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}` : MON[Number(m.slice(5)) - 1]);

  return (
    <div className="grid" style={{ gridTemplateRows: "auto minmax(0,1fr)" }}>
      <div className="kgrid" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        {REGIONS.map((R) => {
          const r = by.get(R.r) ?? { a: 0, b: 0, n: 0 };
          const t = r.b * k, att = t ? (100 * r.a) / t : 0, ok = Math.round(att) >= 100;
          return (
            <div className={`k reg click ${selR ? (selR === R.r ? "on" : "off") : ""}`} key={R.r} onClick={() => pickRegion(R.r)} title="Click to filter the dashboard to this region">
              <div className="reg-h"><div><b>{R.r}</b><span>{R.cities}</span></div>
                <em className={ok ? "ok" : "bad"}>{ok ? "on target" : "behind"}</em></div>
              <div className="reg-b">
                <div className="reg-g">
                  <EChart option={{
                    series: [{ type: "gauge", startAngle: 210, endAngle: -30, min: 0, max: 120, radius: "100%", center: ["50%", "58%"], silent: true,
                      progress: { show: true, width: 11, roundCap: true, itemStyle: { color: ok ? ORANGE : DOWN, decal: STRIPE } },
                      axisLine: { roundCap: true, lineStyle: { width: 11, color: [[1, ACCENT_FADE]] } }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, pointer: { show: false },
                      anchor: { show: false }, title: { show: false },
                      detail: { offsetCenter: [0, "8%"], formatter: (v: number) => `{v|${v.toFixed(0)}%}\n{s|of target}`, rich: { v: { fontSize: 22, fontWeight: 700, color: DARK, fontFamily: "Urbanist" }, s: { fontSize: 10.5, color: "#9a97ab", fontFamily: "Urbanist" } } },
                      data: [{ value: Math.min(att, 120) }] }],
                  }} />
                </div>
                <div className="reg-s">
                  <div><span>Actual</span><b>{eur(r.a)}</b></div>
                  <div><span>Target</span><b>{eur(t)}</b></div>
                  <div><span>vs last year</span><b className={r.a >= r.b ? "up" : "down"}>{pct(growth(r.a, r.b))}</b></div>
                  <div><span>Active customers</span><b>{r.n}</b></div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1.35fr 1fr" }}>
        <Card title="Monthly pace vs target" icon="▦" hint={`click a cell to zoom in · all regions ${totT ? ((100 * totA) / totT).toFixed(0) : 0}% of target`}>
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              tooltip: { trigger: "item", formatter: (p: any) => `${REGIONS[p.value[1]].r} · ${ml(months[p.value[0]])}<br><b>${p.value[2]}%</b> of target` },
              grid: { left: 96, right: 10, top: 8, bottom: 52 },
              xAxis: { type: "category", data: months.map(ml), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: "#9a97ab" }, splitArea: { show: false } },
              yAxis: { type: "category", data: REGIONS.map((R) => R.r), inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: DARK, fontWeight: 600 } },
              visualMap: { type: "piecewise", orient: "horizontal", left: "center", bottom: 0, itemWidth: 14, itemHeight: 10, textStyle: { color: "#5d5a6e", fontSize: 11 },
                pieces: [{ lt: 90, label: "< 90%", color: "#f4b4a8" }, { gte: 90, lt: 100, label: "90–100%", color: ACCENT_FADE }, { gte: 100, lt: 115, label: "100–115%", color: ACCENT_SOFT }, { gte: 115, label: "> 115%", color: ORANGE }] },
              series: [{ type: "heatmap", cursor: "pointer", data: heat.map((v) => ({ value: v, itemStyle: { opacity: !selR || REGIONS[v[1]].r === selR ? 1 : 0.3 } })),
                itemStyle: { borderColor: "rgba(255,255,255,.9)", borderWidth: 3, borderRadius: 8 },
                label: { show: months.length <= 14, formatter: (p: any) => `${p.value[2]}`, fontWeight: 700, fontSize: 11, color: DARK } }],
            }} onClick={(p) => {
              if (p.componentType !== "series") return;
              const m = months[p.value[0]], R = REGIONS[p.value[1]].r, [y, mm] = m.split("-").map(Number);
              const last = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10);
              set({ cities: REGION_CITIES[R], from: `${m}-01`, to: last, preset: "custom" });
            }} />
          </div>
        </Card>
        <Card title="What to push in each region" icon="✦" hint="vs same period last year · click a product to filter">
          <div className="act">
            {REGIONS.map((R) => { const m = mov.get(R.r); return (
              <div key={R.r} className={`act-r ${selR && selR !== R.r ? "off" : ""}`}>
                <b className="click" onClick={() => pickRegion(R.r)}>{R.r}</b>
                {m && <span className="act-up click" onClick={() => toggle("products", m.upc)}>▲ Growing most: {m.up} <i>+{eur(m.upv)}</i></span>}
                {m && (m.dnv < 0
                  ? <span className="act-dn click" onClick={() => toggle("products", m.dnc)}>▼ Falling: {m.dn} <i>{eur(m.dnv)}</i></span>
                  : <span className="act-l click" onClick={() => toggle("products", m.dnc)}>● Slowest growth: {m.dn} <i>+{eur(m.dnv)}</i></span>)}
                <span className="act-l">{lost.get(R.r) ?? 0} lost customers</span>
              </div>); })}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- 2 Customers at risk ---------------- */
export function IdeaRisk() {
  const { f, dataEnd, toggle } = useFilters();
  const WR = cond(where(f, { noDate: true, noProductDims: true }));
  const [sel, setSel] = useState<string | null>(null);
  const END = `date '${dataEnd}'`;
  const d = useQueries({
    risk: `with o as (select customer_key, any_value(customer_name) nm, any_value(city) city, any_value(segment) seg, invoice_date dt, sum(revenue) r
                      from sales where document_type = 'invoice' and customer_key <> 'ONLINE' and ${WR} group by customer_key, invoice_date),
                g as (select *, dt - lag(dt) over (partition by customer_key order by dt) gap from o),
                s as (select customer_key, any_value(nm) nm, any_value(city) city, any_value(seg) seg, max(dt)::varchar last_dt, median(gap)::double med, count(*) n,
                             sum(r) filter (where dt > ${END} - 365)::double r12 from g group by 1)
           select *, ${END} - last_dt::date ds, ((${END} - last_dt::date) / med)::double ratio from s
           where n >= 8 and r12 > 0 and ${END} - last_dt::date > greatest(2 * med, 14) and ${END} - last_dt::date <= 150 order by r12 desc limit 12`,
    rhythm: `with o as (select customer_key, invoice_date dt from sales where document_type = 'invoice' and customer_key <> 'ONLINE' and invoice_date > ${END} - 365 and ${WR} group by 1, 2),
                  g as (select customer_key, dt - lag(dt) over (partition by customer_key order by dt) gap from o)
             select median(gap)::double med from g`,
    lost: `select count(*) n from dim_customer where status = 'lost' and last_invoice between ${END} - 180 and ${END} - 90 and ${WR}`,
  });
  const key = sel ?? d?.risk[0]?.customer_key;
  const k2 = (key ?? "").replace(/'/g, "''");
  const p = useQueries({
    mon: `select strftime(date_trunc('month', invoice_date), '%Y-%m') m, sum(revenue) v from sales where customer_key = '${k2}' and invoice_date > ${END} - 540 group by 1 order by 1`,
    prod: `select product_code, product_name, sum(revenue) v, count(distinct invoice_number) n, max(invoice_date)::varchar last_d, ${END} - max(invoice_date) ds
           from sales where customer_key = '${k2}' and invoice_date > ${END} - 365 group by 1, 2 order by v desc limit 7`,
  });
  if (!d) return <div className="grid" />;
  const R = d.risk, cust = R.find((r) => r.customer_key === key);
  const atRisk = R.reduce((a, r) => a + r.r12 / 12, 0);

  return (
    <div className="grid" style={{ gridTemplateRows: "auto minmax(0,1fr)" }}>
      <div className="kgrid" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        <Kpi label="Customers overdue" icon="!" value={R.length} fmt={num} sub="no order for over 2× their usual gap" />
        <Kpi label="Revenue at risk" icon="€" value={atRisk} fmt={(v) => `${eur(v)}/mo`} sub="their average monthly sales" />
        <Kpi label="Usual order rhythm" icon="↻" value={d.rhythm[0].med} fmt={(v) => `${v.toFixed(0)} days`} sub="median gap between orders" />
        <Kpi label="Became lost this quarter" icon="✕" value={d.lost[0].n} fmt={num} sub="passed 90 days without an invoice" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1.25fr 1fr" }}>
        <Card title="Overdue customers" icon="☺" hint={`as of ${dshort(dataEnd)} · click a customer to see the profile`}>
          <div className="scroll">
            <table className="tbl">
              <thead><tr><th>Customer</th><th>City</th><th className="n">Every</th><th className="n">Last order</th><th className="n">Overdue</th><th className="n">€ / month</th><th className="n">Risk</th></tr></thead>
              <tbody>{R.map((r) => (
                <tr key={r.customer_key} className={r.customer_key === key ? "sel" : ""} onClick={() => setSel(r.customer_key)}>
                  <td style={{ whiteSpace: "normal", minWidth: 150 }}><b>{r.nm}</b><div className="sub2">{r.seg}</div></td><td style={{ whiteSpace: "normal" }}>{r.city}</td>
                  <td className="n">{Math.round(r.med)} d</td><td className="n">{r.ds} d ago</td>
                  <td className="n">{r.ratio.toFixed(1)}×</td><td className="n">{eur(r.r12 / 12, 1)}</td>
                  <td className="n"><span className={`risk ${r.ratio >= 4 ? "hi" : "mid"}`}>{r.ratio >= 4 ? "High" : "Medium"}</span></td>
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
        <Card title={cust ? cust.nm : "Customer"} icon="★" hint={cust ? `${cust.seg} · ${cust.city}` : ""}>
          {cust && p && <>
            <div className="prof">
              <div><span>Last order</span><b>{dshort(cust.last_dt)}</b></div>
              <div><span>Usually every</span><b>{Math.round(cust.med)} days</b></div>
              <div><span>Last 12 months</span><b>{eur(cust.r12)}</b></div>
            </div>
            <div style={{ height: 150, marginTop: 6 }}>
              <EChart option={{
                tooltip: { trigger: "axis", valueFormatter: (v: number) => eur(v, 1) }, grid: { left: 44, right: 6, top: 10, bottom: 22 },
                xAxis: axisX(p.mon.map((r) => `${MON[Number(r.m.slice(5)) - 1]}`)), yAxis: axisY(eurAxis),
                series: [{ type: "bar", barWidth: "60%", data: p.mon.map((r, i) => ({ value: r.v, itemStyle: { color: i >= p.mon.length - 3 ? DOWN : ACCENT_SOFT, borderRadius: [5, 5, 0, 0] } })) }],
              }} />
            </div>
            <div className="sub2" style={{ margin: "8px 0 4px", fontWeight: 700 }}>What they usually buy · click to filter</div>
            <div className="buys">{p.prod.map((x) => (
              <div key={x.product_name} className={`click ${f.products.includes(x.product_code) ? "on" : ""}`} onClick={() => toggle("products", x.product_code)}><b>{x.product_name}</b><span>{x.n} orders · {eur(x.v)}</span>
                <em className={x.ds > cust.ds + 30 ? "stop" : ""}>{x.ds > cust.ds + 30 ? `stopped earlier · ${x.ds} days` : `last ${dshort(x.last_d)}`}</em></div>))}</div>
            <div className="next-row"><div className="next">Next step: call this week and offer their usual order.</div>
              <button className="next-btn" onClick={() => toggle("customers", cust.nm)}>{f.customers.includes(cust.nm) ? "Remove customer filter" : "Filter dashboard to this customer"}</button></div>
          </>}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- 3 Forecast & Ramadan 2027 plan ---------------- */
export function IdeaForecast() {
  const { f, dataEnd, toggle } = useFilters();
  const WFc = cond(where(f, { noDate: true }));
  const WFs = cond(where(f, { noDate: true, skip: ["products"] })); // the stock table keeps every product and highlights the picked one
  const y = Number(dataEnd.slice(0, 4));
  const d = useQueries({
    day: `select dd.date_day::varchar d, dd.is_pre_ramadan pre, dd.is_ramadan ram, coalesce(s.v, 0) v
          from dim_date dd left join (select invoice_date, sum(revenue) v from sales where ${WFc} group by 1) s on s.invoice_date = dd.date_day
          where dd.date_day between date '${y - 1}-01-01' and date '${y + 1}-03-31' order by 1`,
    win: `select min(date_day) filter (where is_pre_ramadan and year(date_day) = ${y})::varchar a, max(date_day) filter (where is_ramadan and year(date_day) = ${y})::varchar b,
                 min(date_day) filter (where is_pre_ramadan and year(date_day) = ${y + 1})::varchar a2, min(date_day) filter (where is_ramadan and year(date_day) = ${y + 1})::varchar r2,
                 max(date_day) filter (where is_ramadan and year(date_day) = ${y + 1})::varchar b2 from dim_date`,
  });
  const w = d?.win[0];
  const s = useQueries(w ? {
    stock: `with r as (select product_code, product_name, category, sum(cartons) c from sales where invoice_date between date '${w.a}' and date '${w.b}' and ${WFs} group by 1, 2, 3),
                 t as (select product_name, sum(cartons) filter (where invoice_date between date '${y}-09-01' and date '${dataEnd}') c1,
                              sum(cartons) filter (where invoice_date between date '${y - 1}-09-01' and date '${y - 1}${dataEnd.slice(4)}') c0 from sales where ${WFs} group by 1)
            select r.*, t.c1 / nullif(t.c0, 0) tr from r join t using (product_name) order by c desc limit 9`,
  } : { none: "select 1" });

  const fc = useMemo(() => {
    if (!d) return null;
    const rows = d.day.map((r) => ({ ...r, dow: new Date(`${r.d}T00:00:00Z`).getUTCDay() }));
    const cur = rows.filter((r) => r.d.startsWith(String(y)) && r.d <= dataEnd);
    const avg = (a: any[]) => a.reduce((x, r) => x + r.v, 0) / Math.max(a.length, 1);
    const non = cur.filter((r) => !r.pre && !r.ram);
    const uPre = avg(cur.filter((r) => r.pre)) / avg(non), uRam = avg(cur.filter((r) => r.ram)) / avg(non);
    const dowIx = Array.from({ length: 7 }, (_, i) => avg(non.filter((r) => r.dow === i)) / avg(non));
    const h2 = non.filter((r) => r.d >= `${y}-07-01`);
    const g = avg(rows.filter((r) => r.d >= `${y}-09-01` && r.d <= dataEnd)) / avg(rows.filter((r) => r.d >= `${y - 1}-09-01` && r.d <= `${y - 1}${dataEnd.slice(4)}`));
    const base = avg(h2) * (1 + (g - 1) * 0.25);
    const fut = rows.filter((r) => r.d > dataEnd && r.d <= `${y + 1}-03-31`).map((r) => ({ ...r, f: base * dowIx[r.dow] * (r.pre ? uPre : r.ram ? uRam : 1) }));
    const byM = new Map<string, { a: number; f: number }>();
    for (const r of rows) { const m = r.d.slice(0, 7); const o = byM.get(m) ?? { a: 0, f: 0 }; if (r.d <= dataEnd) o.a += r.v; byM.set(m, o); }
    for (const r of fut) { const m = r.d.slice(0, 7); byM.get(m)!.f += r.f; }
    const ms = [...byM.keys()].filter((m) => m >= `${y - 1}-01`).sort();
    const q1 = fut.filter((r) => r.d.startsWith(String(y + 1))).reduce((a, r) => a + r.f, 0);
    const q1p = rows.filter((r) => r.d >= `${y}-01-01` && r.d <= `${y}-03-31`).reduce((a, r) => a + r.v, 0);
    const weeks = new Map<string, number>();
    for (const r of fut) { const dt = new Date(`${r.d}T00:00:00Z`); dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); const k = dt.toISOString().slice(0, 10); weeks.set(k, (weeks.get(k) ?? 0) + r.f); }
    const peak = [...weeks.entries()].sort((a, b) => b[1] - a[1])[0];
    return { ms, byM, fut, q1, q1p, uPre, uRam, peak };
  }, [d, y, dataEnd]);
  if (!d || !fc || !w) return <div className="grid" />;
  const lastActual = fc.ms.filter((m) => fc.byM.get(m)!.a > 0).pop()!;
  const ml = (m: string) => `${MON[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`;
  const orderBy = addDays(w.a2, -21);

  return (
    <div className="grid" style={{ gridTemplateRows: "auto minmax(0,1fr) minmax(0,.95fr)" }}>
      <div className="kgrid" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        <Kpi label={`Forecast Q1 ${y + 1}`} icon="∿" value={fc.q1} fmt={(v) => eur(v)} delta={growth(fc.q1, fc.q1p)} sub={`vs Q1 ${y}`} />
        <Kpi label="Ramadan buying window" icon="☾" value={0} fmt={() => `${dshort(w.a2)} – ${dshort(w.b2)}`} sub={`Ramadan starts ${dshort(w.r2)} ${y + 1}`} />
        <Kpi label="Peak week" icon="▲" value={fc.peak[1]} fmt={(v) => eur(v)} sub={`week of ${dshort(fc.peak[0])}`} />
        <Kpi label="Supplier orders due" icon="⏱" value={0} fmt={() => dshort(orderBy)} sub="3 weeks before the buying window" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1.2fr 1fr" }}>
        <Card title="Monthly sales and forecast" icon="∿" hint="band = ±8%">
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              legend: { top: 0, right: 0, icon: "roundRect", itemWidth: 14, itemHeight: 4, textStyle: { fontWeight: 600 }, data: ["Actual", "Forecast", "Forecast range"] },
              tooltip: { trigger: "axis", valueFormatter: (v: number) => (v == null ? "–" : eur(v, 2)) }, grid: { left: 52, right: 10, top: 30, bottom: 26 },
              xAxis: axisX(fc.ms.map(ml)), yAxis: axisY(eurAxis),
              series: [
                { name: "Actual", type: "line", smooth: true, symbol: "none", lineStyle: { width: 3, color: ORANGE }, itemStyle: { color: ORANGE }, areaStyle: { color: areaFade(0.22) },
                  data: fc.ms.map((m) => (m <= lastActual ? fc.byM.get(m)!.a + (m === lastActual ? fc.byM.get(m)!.f : 0) : null)) },
                { name: "band", type: "line", stack: "b", symbol: "none", lineStyle: { opacity: 0 }, data: fc.ms.map((m) => (m >= lastActual ? (fc.byM.get(m)!.f + (m === lastActual ? fc.byM.get(m)!.a : 0)) * 0.92 : null)), tooltip: { show: false } },
                { name: "Forecast range", type: "line", stack: "b", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(123,104,217,.16)" }, itemStyle: { color: "rgba(123,104,217,.35)" },
                  data: fc.ms.map((m) => (m >= lastActual ? (fc.byM.get(m)!.f + (m === lastActual ? fc.byM.get(m)!.a : 0)) * 0.16 : null)), tooltip: { show: false } },
                { name: "Forecast", type: "line", smooth: true, symbol: "circle", symbolSize: 7, lineStyle: { width: 3, type: "dashed", color: DARK }, itemStyle: { color: DARK },
                  data: fc.ms.map((m) => (m >= lastActual ? fc.byM.get(m)!.f + (m === lastActual ? fc.byM.get(m)!.a : 0) : null)) },
              ],
            }} />
          </div>
        </Card>
        <Card title={`Daily forecast · Jan–Mar ${y + 1}`} icon="☾" hint={`pre-Ramadan ×${fc.uPre.toFixed(2)} · Ramadan ×${fc.uRam.toFixed(2)}`}>
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              tooltip: { trigger: "axis", valueFormatter: (v: number) => eur(v, 1) }, grid: { left: 46, right: 8, top: 26, bottom: 24 },
              xAxis: axisX(fc.fut.map((r) => r.d), { axisLabel: { color: "#9a97ab", formatter: (v: string) => (v.endsWith("-01") || v.endsWith("-15") ? dshort(v) : ""), interval: 0 } }), yAxis: axisY(eurAxis),
              series: [{ type: "bar", barWidth: "70%", data: fc.fut.map((r) => ({ value: r.f, itemStyle: { color: r.ram ? ORANGE : r.pre ? ACCENT_SOFT : ACCENT_FADE, decal: r.ram ? STRIPE : undefined, borderRadius: [3, 3, 0, 0] } })),
                markArea: { silent: true, itemStyle: { color: "rgba(123,104,217,.06)" }, label: { color: "#5d5a6e", fontWeight: 700, fontSize: 11 },
                  data: [[{ name: "Pre-Ramadan buying", xAxis: w.a2 }, { xAxis: addDays(w.r2, -1) }], [{ name: "Ramadan", xAxis: w.r2 }, { xAxis: w.b2 }]] } }],
            }} />
          </div>
        </Card>
      </div>
      <Card title={`Ramadan ${y + 1} stock plan`} icon="▤" hint={`cartons sold in the ${y} window × recent trend + 10% safety stock · click a product to filter`}>
        <div className="scroll">
          <table className="tbl">
            <thead><tr><th>Product</th><th>Category</th><th className="n">Sold, Ramadan {y}</th><th className="n">Trend (Sep–Dec)</th><th className="n">Plan, Ramadan {y + 1}</th><th className="n">Order by</th></tr></thead>
            <tbody>{(s as any)?.stock?.map((r: any) => { const tr = Math.min(1.5, Math.max(0.85, 1 + ((r.tr ?? 1) - 1) * 0.5)); return (
              <tr key={r.product_name} onClick={() => toggle("products", r.product_code)} className={f.products.length ? (f.products.includes(r.product_code) ? "sel" : "dim") : ""}><td><b>{r.product_name}</b></td><td>{r.category}</td><td className="n">{num(r.c)}</td>
                <td className={`n ${tr >= 1 ? "up" : "down"}`}>{pct((tr - 1) * 100, 0)}</td><td className="n"><b>{num(r.c * tr * 1.1)}</b> cartons</td><td className="n"><span className="risk mid">{dshort(orderBy)}</span></td></tr>); })}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- 4 Cross-sell ---------------- */
export function IdeaCross() {
  const { f, set, toggle } = useFilters();
  const WX = cond(where(f, { skip: ["products"] }));
  const B = `select distinct invoice_number, product_code, product_name from sales where document_type = 'invoice' and customer_key <> 'ONLINE' and ${WX}`;
  const d = useQueries({
    pairs: `with b as (${B}), n as (select count(distinct invoice_number) N from b), p as (select product_code, any_value(product_name) nm, count(*) c from b group by 1),
                 pr as (select a.product_code x, b2.product_code y, count(*) c from b a join b b2 using (invoice_number) where a.product_code < b2.product_code group by 1, 2)
            select px.nm xn, py.nm yn, x, y, pr.c, (pr.c * N / (px.c * py.c))::double lift from pr, n, p px, p py where px.product_code = x and py.product_code = y and pr.c >= 120 order by lift desc limit 8`,
    top: `with b as (${B}) select product_code, any_value(product_name) nm, count(*) c from b group by 1 order by c desc limit 10`,
    mat: `with b as (${B}), n as (select count(distinct invoice_number) N from b), p as (select product_code, count(*) c from b group by 1),
               t as (select product_code from p order by c desc limit 10),
               pr as (select a.product_code x, b2.product_code y, count(*) c from b a join b b2 using (invoice_number) where a.product_code <> b2.product_code
                      and a.product_code in (select * from t) and b2.product_code in (select * from t) group by 1, 2)
          select x, y, (pr.c * N / (px.c * py.c))::double lift from pr, n, p px, p py where px.product_code = x and py.product_code = y`,
    k: `with b as (${B}) select count(distinct invoice_number) n, (count(*) * 1.0 / count(distinct invoice_number))::double lines from b`,
  });
  const pl = d ? d.pairs.slice(0, 6).flatMap((p: any) => [[p.x, p.y, p.xn, p.yn, p.lift], [p.y, p.x, p.yn, p.xn, p.lift]]) : [];
  const o = useQueries(d ? {
    opp: `with inv as (select customer_key, count(distinct invoice_number) ni from sales where customer_key <> 'ONLINE' and ${WX} group by 1),
               cp as (select customer_key, product_code, count(distinct invoice_number) k, sum(revenue) r from sales where customer_key <> 'ONLINE' and ${WX} group by 1, 2),
               f as (select cp.*, k * 1.0 / ni fr from cp join inv using (customer_key)),
               med as (select product_code, median(r)::double m from f where fr >= 0.2 group by 1),
               pl(x, y, xn, yn, lift) as (values ${pl.map((r) => `('${r[0]}','${r[1]}','${String(r[2]).replace(/'/g, "''")}','${String(r[3]).replace(/'/g, "''")}',${r[4]})`).join(",")})
          select pl.x, pl.y, pl.xn, pl.yn, pl.lift::double lift, count(*) filter (where coalesce(fy.fr, 0) < 0.1) n, any_value(med.m) m
          from pl join f fx on fx.product_code = pl.x and fx.fr >= 0.2 left join f fy on fy.customer_key = fx.customer_key and fy.product_code = pl.y join med on med.product_code = pl.y
          group by 1, 2, 3, 4, 5 having n > 0 order by n * any_value(med.m) desc limit 8`,
  } : { none: "select 1" });
  if (!d) return <div className="grid" />;
  const pairOn = (x: string, y: string) => f.products.length === 2 && f.products.includes(x) && f.products.includes(y);
  const pickPair = (x: string, y: string) => set({ products: pairOn(x, y) ? [] : [x, y] });
  const codes = d.top.map((r) => r.product_code), names = d.top.map((r) => r.nm.replace(/ \d.*$/, "").replace(/^Warda /, ""));
  const heat = d.mat.map((r) => [codes.indexOf(r.x), codes.indexOf(r.y), Number(r.lift.toFixed(2))]);
  const opp = (o as any)?.opp ?? [];
  const pot = opp.reduce((a: number, r: any) => a + r.n * r.m * 0.25, 0);

  return (
    <div className="grid" style={{ gridTemplateRows: "auto minmax(0,1fr) minmax(0,.9fr)" }}>
      <div className="kgrid" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        <Kpi label="Invoices analysed" icon="▤" value={d.k[0].n} fmt={num} sub="B2B, selected period" />
        <Kpi label="Products per invoice" icon="▦" value={d.k[0].lines} fmt={(v) => v.toFixed(1)} sub="average basket" />
        <Kpi label="Strongest pair" icon="⇄" value={d.pairs[0]?.lift ?? 0} fmt={(v) => `${v.toFixed(2)}×`} sub={`${d.pairs[0]?.xn} + ${d.pairs[0]?.yn}`.replace(/Warda /g, "")} />
        <Kpi label="Cross-sell potential" icon="€" value={pot} fmt={(v) => `${eur(v)}/yr`} sub="if 1 in 4 gaps below is closed" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1.1fr 1fr" }}>
        <Card title="Bought together · top 10 products" icon="▦" hint="lift: 1.0 = by chance, 1.4 = 40% more often · click to filter">
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              tooltip: { trigger: "item", formatter: (p: any) => `${d.top[p.value[0]].nm} + ${d.top[p.value[1]].nm}<br><b>${p.value[2]}×</b> more often than chance` },
              grid: { left: 118, right: 70, top: 6, bottom: 56 },
              xAxis: { type: "category", data: names, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: "#5d5a6e", rotate: 35, fontSize: 10.5 } },
              yAxis: { type: "category", data: names, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: DARK, fontWeight: 600, fontSize: 11 } },
              visualMap: { min: 0.9, max: 1.3, calculable: false, orient: "vertical", right: 0, top: "middle", itemHeight: 120, itemWidth: 10, text: ["often", "rare"], textStyle: { color: "#9a97ab", fontSize: 10 },
                inRange: { color: ["#f3f1fa", ACCENT_FADE, ACCENT_SOFT, ORANGE] } },
              series: [{ type: "heatmap", cursor: "pointer", data: heat, itemStyle: { borderColor: "rgba(255,255,255,.9)", borderWidth: 2, borderRadius: 5 } }],
            }} onClick={(p) => p.componentType === "series" && pickPair(codes[p.value[0]], codes[p.value[1]])} />
          </div>
        </Card>
        <Card title="Strongest pairs" icon="⇄" hint="same invoice · click a pair to filter">
          <div className="pairs">{d.pairs.map((p: any, i: number) => (
            <div key={i} className={`click ${pairOn(p.x, p.y) ? "on" : ""}`} onClick={() => pickPair(p.x, p.y)}><span className="pn">{i + 1}</span><b>{p.xn}</b><i>+</i><b>{p.yn}</b>
              <em>{num(p.c)} invoices</em><strong>{p.lift.toFixed(2)}×</strong></div>))}</div>
        </Card>
      </div>
      <Card title="Cross-sell list for the sales team" icon="✦" hint="customers with the first product on 1 in 5 orders or more, but the second on fewer than 1 in 10">
        <div className="scroll">
          <table className="tbl">
            <thead><tr><th>They buy</th><th>Offer them</th><th className="n">Lift</th><th className="n">Customers to call</th><th className="n">Regular buyers spend / yr</th><th className="n">Potential / yr</th></tr></thead>
            <tbody>{opp.map((r: any, i: number) => (
              <tr key={i} onClick={() => pickPair(r.x, r.y)} className={f.products.length ? (pairOn(r.x, r.y) ? "sel" : "dim") : ""}><td>{r.xn}</td><td><b>{r.yn}</b></td><td className="n">{r.lift.toFixed(2)}×</td><td className="n">{r.n}</td><td className="n">{eur(r.m, 1)}</td><td className="n"><b>{eur(r.n * r.m * 0.25)}</b></td></tr>))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
