import { useMemo, useState } from "react";
import { useFilters, where } from "../filters";
import { useQueries } from "../useQuery";
import { Card, CountUp, Kpi } from "../components/ui";
import { EChart, axisX, axisY } from "../components/EChart";
import { GREY, MON, ORANGE, eur, growth, num, pct } from "../format";
import { eurAxis } from "../format";
import { PackStage } from "../three/PackStage";

export default function Spotlight({ products, product, setProduct }: { products: any[]; product: string; setProduct: (c: string) => void }) {
  const { f, dataStart, dataEnd } = useFilters();
  const [zoom, setZoom] = useState(1);
  const [uploads, setUploads] = useState<Record<string, string>>({});
  const p = products.find((x) => x.product_code === product) ?? products[0];
  const code = p.product_code.replace(/'/g, "''");
  const W = where(f, { noProductDims: true }), WP = where(f, { prevYear: true, noProductDims: true });
  const and = (w: string) => (w ? `${w} and` : "where");
  const custOnly = where(f, { noDate: true, noProductDims: true });
  const y = Number(f.to.slice(0, 4));
  const d = useQueries({
    k: `select sum(revenue) rev, sum(cartons) cartons, sum(pieces) pieces, sum(profit) gp from sales ${and(W)} product_code = '${code}'`,
    kp: `select sum(revenue) rev, sum(pieces) pieces from sales ${and(WP)} product_code = '${code}'`,
    rank: `select product_code, rank() over (order by sum(revenue) desc) rk, count(*) over () n from sales ${W} group by 1`,
    share: `select sum(case when product_code = '${code}' then revenue end) / nullif(sum(revenue), 0) * 100 s from sales ${and(W)} category = '${p.category.replace(/'/g, "''")}'`,
    ram: `with dd as (select date_day, is_ramadan or is_pre_ramadan r from dim_date where date_day between date '${dataStart}' and date '${dataEnd}'),
               s as (select invoice_date, sum(revenue) v from sales ${and(custOnly)} product_code = '${code}' group by 1)
          select avg(case when r then coalesce(v, 0) end) ram, avg(case when not r and month(date_day) in (5, 6, 9, 10) then coalesce(v, 0) end) norm
          from dd left join s on s.invoice_date = dd.date_day`,
    cities: `select city, sum(revenue) v from sales ${and(W)} product_code = '${code}' and city <> 'Germany-wide' group by 1 order by 2 desc limit 6`,
    trend: `select year(invoice_date) yr, month(invoice_date) m, sum(revenue) v from sales ${and(custOnly)} product_code = '${code}' and year(invoice_date) in (${y}, ${y - 1}) group by 1, 2`,
    cust: `select customer_name, segment, sum(revenue) v from sales ${and(W)} product_code = '${code}' group by 1, 2 order by 3 desc limit 3`,
  });

  const photo = uploads[p.product_code] ?? (p.photo_file ? `packs/${p.photo_file}` : undefined);
  const trendOpt = useMemo(() => {
    if (!d) return null;
    const cur = MON.map((_, i) => d.trend.find((r) => r.yr === y && r.m === i + 1)?.v ?? null);
    const prev = MON.map((_, i) => d.trend.find((r) => r.yr === y - 1 && r.m === i + 1)?.v ?? null);
    const vals = cur.map((v) => v ?? -1), pk = vals.indexOf(Math.max(...vals));
    return {
      legend: { bottom: 0, left: "center", icon: "roundRect", itemWidth: 14, itemHeight: 4, textStyle: { fontWeight: 600 } },
      tooltip: { trigger: "axis", valueFormatter: (v: number) => (v == null ? "–" : eur(v, 1)) }, grid: { left: 44, right: 10, top: 34, bottom: 44 },
      xAxis: axisX(MON, { boundaryGap: false }), yAxis: axisY(eurAxis),
      series: [
        { name: String(y), type: "line", smooth: true, symbol: "none", data: cur, lineStyle: { width: 3, color: ORANGE }, itemStyle: { color: ORANGE },
          areaStyle: { color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "rgba(232,98,44,.28)" }, { offset: 1, color: "rgba(232,98,44,0)" }] } },
          markPoint: pk >= 0 ? { symbol: "roundRect", symbolSize: [86, 26], symbolOffset: [0, -22], itemStyle: { color: "#1f2125" }, label: { color: "#fff", fontWeight: 700, fontSize: 11.5, formatter: () => `${MON[pk]} · ${eur(cur[pk] as number)}` }, data: [{ coord: [pk, cur[pk]] }] } : undefined },
        { name: String(y - 1), type: "line", smooth: true, symbol: "none", data: prev, lineStyle: { width: 2, type: "dashed", color: GREY }, itemStyle: { color: GREY } },
      ],
      _peak: pk, _cur: cur,
    };
  }, [d, y]);

  const sorted = [...products].sort((a, b) => Number(!!b.photo_file) - Number(!!a.photo_file) || a.product_name.localeCompare(b.product_name));
  const brandLen = p.brand.length;
  const short = p.product_name.startsWith(p.brand) ? p.product_name.slice(brandLen + 1) : p.product_name;

  if (!d) return <div className="grid" />;
  const k = d.k[0], kp = d.kp[0];
  const rk = d.rank.find((r) => r.product_code === p.product_code);
  const ramUp = growth(d.ram[0].ram, d.ram[0].norm);
  const cur = (trendOpt as any)?._cur ?? [], pk = (trendOpt as any)?._peak ?? 0;
  const months = cur.filter((v: any) => v != null);
  const ppp = k.rev / k.pieces, pppPrev = kp.rev / kp.pieces;
  const maxCity = d.cities[0]?.v ?? 1;

  return (
    <div className="grid" style={{ gridTemplateColumns: "320px 1fr 360px", gridTemplateRows: "minmax(0,1fr) auto" }}>
      <div className="grid" style={{ gridTemplateRows: "auto auto minmax(0,1fr)", minHeight: 0 }}>
        <div className="kgrid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <Kpi label="Revenue" icon="€" value={k.rev} fmt={(v) => eur(v)} delta={growth(k.rev, kp.rev)} sub="vs LY" />
          <Kpi label="Packs sold" icon="▦" value={k.pieces} fmt={num} sub={`${num(k.cartons)} cartons`} />
          <Kpi label="Gross margin" icon="%" value={(100 * k.gp) / k.rev} fmt={(v) => `${v.toFixed(1)}%`} sub={`${eur(k.gp)} profit`} />
          <Kpi label="Ramadan effect" icon="☾" value={ramUp} fmt={(v) => pct(v, 0)} sub="per day vs normal" />
        </div>
        <Card title="Share of its category" icon="◔" hint={p.category}>
          <div className="ring">
            <EChart style={{ width: 96, height: 96, flex: "none" }} option={{ tooltip: { show: false }, series: [{ type: "pie", radius: ["72%", "92%"], silent: true, label: { show: false },
              data: [{ value: d.share[0].s ?? 0, itemStyle: { color: ORANGE, borderRadius: 8 } }, { value: 100 - (d.share[0].s ?? 0), itemStyle: { color: "#eef0f3" } }] }] }} />
            <div><div className="big"><CountUp value={d.share[0].s ?? 0} fmt={(v) => `${v.toFixed(1)}%`} /></div>
              <div className="sub">of {p.category.toLowerCase()} revenue<br /><b style={{ color: "#16181d" }}>#{rk?.rk ?? "–"}</b> of {rk?.n ?? "–"} products</div></div>
          </div>
        </Card>
        <Card title="Top cities" icon="⌖" hint="revenue in period">
          {d.cities.map((c) => (
            <div key={c.city} className="cline" style={{ gridTemplateColumns: "1fr auto" }}>
              <div><b>{c.city}</b></div><div className="q">{eur(c.v)}</div>
              <div className="mb"><i style={{ width: `${(100 * c.v) / maxCity}%` }} /></div>
            </div>
          ))}
        </Card>
      </div>

      <section className="stage">
        <div className="stagehead">
          <div><div className="eyebrow">Product spotlight · {p.category}</div><h1>{p.brand !== "Medina Select" && <span className="acc">{p.brand} </span>}{p.brand === "Medina Select" ? p.product_name : short}</h1><p>{p.product_code}{p.brand === "Medina Select" ? " · Medina Select own label" : ""}</p></div>
          <div className="badge"><b><CountUp value={k.rev} fmt={(v) => eur(v)} /></b><span>{f.from} → {f.to}</span></div>
        </div>
        <PackStage photoUrl={photo} name={p.product_name} code={p.product_code} category={p.category} zoom={zoom} />
        <div className="zoom"><button onClick={() => setZoom(Math.min(1.5, zoom * 1.15))}>−</button><button onClick={() => setZoom(Math.max(0.6, zoom / 1.15))}>+</button><button onClick={() => setZoom(1)}>↻ Reset view</button></div>
        {!photo && (
          <div className="nophoto">No photo for this product yet
            <label>Add photo<input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) setUploads({ ...uploads, [p.product_code]: URL.createObjectURL(file) }); }} /></label>
          </div>
        )}
      </section>

      <div className="grid" style={{ gridTemplateRows: "minmax(0,1fr) auto auto", minHeight: 0 }}>
        <Card title="Sales trend" icon="∿" hint="by month"><div style={{ flex: 1, minHeight: 200 }}>{trendOpt && <EChart option={trendOpt} />}</div></Card>
        <div className="card"><div className="stats3">
          <div><span>Best month</span><b>{MON[pk]}</b><em>{eur(cur[pk] ?? 0)}</em></div>
          <div><span>Avg per month</span><b>{eur(months.reduce((a: number, v: number) => a + v, 0) / Math.max(1, months.length))}</b><em>{y}</em></div>
          <div><span>Price per pack</span><b>€{(ppp || 0).toFixed(2)}</b><em>{pct(growth(ppp, pppPrev))} vs LY</em></div>
        </div></div>
        <Card title="Top customers" icon="★" hint="share of this product">
          {d.cust.map((c) => { const sh = (100 * c.v) / k.rev; return (
            <div key={c.customer_name} className="cline"><div><b>{c.customer_name}</b><span>{c.segment}</span></div><div className="q">{eur(c.v)}<span>{sh.toFixed(1)}%</span></div>
              <div className="mb"><i style={{ width: `${Math.min(100, sh * 8)}%` }} /></div></div>); })}
        </Card>
      </div>

      <div className="plist" style={{ gridColumn: "1 / 4" }}>
        {sorted.map((x) => (
          <div key={x.product_code} className={`pchip ${x.product_code === p.product_code ? "on" : ""}`} onClick={() => setProduct(x.product_code)}>
            {x.photo_file || uploads[x.product_code] ? <img src={uploads[x.product_code] ?? `packs/${x.photo_file}`} alt="" /> : <i>{x.category[0]}</i>}{x.product_name}
          </div>
        ))}
      </div>
    </div>
  );
}
