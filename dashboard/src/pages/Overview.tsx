import { useMemo, useState } from "react";
import { isOn, periodOf, useFilters, where } from "../filters";
import { useQueries } from "../useQuery";
import { Card, Kpi } from "../components/ui";
import { EChart, axisX, axisY } from "../components/EChart";
import { ACCENT_FADE, ACCENT_SOFT, DARK, DOWN, GREY, MON, ORANGE, UP, areaFade, eur, growth, num, pct , STRIPE } from "../format";
import { eurAxis } from "../format";

type Gran = "day" | "week" | "month" | "year";
const TRUNC: Record<Gran, string> = { day: "day", week: "week", month: "month", year: "year" };
const FMT: Record<Gran, string> = { day: "%Y-%m-%d", week: "%Y-%m-%d", month: "%Y-%m", year: "%Y" };

export default function Overview() {
  const { f, toggle, drill } = useFilters();
  const [g, setG] = useState<Gran>("month");
  const W = where(f), WP = where(f, { prevYear: true }), WND = where(f, { noDate: true });
  const WC = where(f, { skip: ["categories"] }), WCP = where(f, { prevYear: true, skip: ["categories"] });
  const catOnly = f.categories.length ? `where category in (${f.categories.map((c) => `'${c}'`).join(",")})` : "";
  const planValid = !f.segments.length && !f.cities.length && !f.brands.length && !f.products.length && !f.customers.length;
  const d = useQueries({
    k: `select sum(revenue) rev, sum(profit) gp, count(distinct case when document_type='invoice' then invoice_number end) orders,
               sum(cartons) cartons, count(distinct case when customer_key <> 'ONLINE' then customer_key end) customers from sales ${W}`,
    kp: `select sum(revenue) rev, sum(profit) gp, count(distinct case when document_type='invoice' then invoice_number end) orders,
                sum(cartons) cartons, count(distinct case when customer_key <> 'ONLINE' then customer_key end) customers from sales ${WP}`,
    spark: `select strftime(date_trunc('month', invoice_date), '%Y-%m') m, sum(revenue) r, sum(profit) p, count(distinct invoice_number) o, sum(cartons) c
            from sales ${W} group by 1 order by 1`,
    main: g === "year"
      ? `select strftime(invoice_date, '%Y') x, sum(revenue) v, sum(profit) p from sales ${WND} group by 1 order by 1`
      : `select strftime(date_trunc('${TRUNC[g]}', invoice_date), '${FMT[g]}') x, sum(revenue) v from sales ${W} group by 1 order by 1`,
    prev: g === "year" ? `select 1 x` : `select strftime(date_trunc('${TRUNC[g]}', invoice_date + interval 1 year), '${FMT[g]}') x, sum(revenue) v from sales ${WP} group by 1`,
    plan: `select strftime(plan_month, '%Y-%m') x, sum(plan_net_eur) v from fct_plan ${catOnly} group by 1 order by 1`,
    cat: `select category, sum(revenue) v from sales ${WC} group by 1 order by 2 desc`,
    catp: `select category, sum(revenue) v from sales ${WCP} group by 1`,
    act26: `select strftime(date_trunc('month', invoice_date), '%Y-%m') x, sum(revenue) v from sales ${catOnly ? catOnly + " and" : "where"} year(invoice_date) = 2026 group by 1 order by 1`,
    top: `select product_name, sum(revenue) v from sales ${W} group by 1 order by 2 desc limit 1`,
    week: `select strftime(date_trunc('week', invoice_date), '%d %b %Y') w, sum(revenue) v from sales ${W} group by date_trunc('week', invoice_date) order by v desc limit 1`,
    online: `select sum(case when source_system = 'Lexware only' then revenue else 0 end) / nullif(sum(revenue), 0) * 100 s from sales ${W}`,
  });

  const mainOpt = useMemo(() => {
    if (!d) return null;
    if (g === "year") {
      return {
        tooltip: { trigger: "axis", valueFormatter: (v: number) => eur(v, 2) },
        xAxis: axisX(d.main.map((r) => r.x)), yAxis: axisY(eurAxis),
        series: [{ type: "bar", barWidth: "38%", data: d.main.map((r, i) => ({ value: r.v, itemStyle: { color: i === d.main.length - 1 ? ORANGE : ACCENT_SOFT, decal: i === d.main.length - 1 ? STRIPE : undefined, borderRadius: [12, 12, 0, 0] } })),
          label: { show: true, position: "top", fontWeight: 700, color: DARK, formatter: (p: any) => `${eur(p.value)}${p.dataIndex ? `  ${pct(growth(p.value, d.main[p.dataIndex - 1].v))}` : ""}` } }],
      };
    }
    const prev = new Map(d.prev.map((r) => [r.x, r.v]));
    const plan = new Map(d.plan.map((r) => [r.x, r.v]));
    const xs = d.main.map((r) => r.x);
    const lbl = (x: string) => (g === "month" ? `${MON[Number(x.slice(5, 7)) - 1]} ${x.slice(2, 4)}` : x.slice(5));
    const series: any[] = [
      { name: "Selected period", type: g === "day" ? "bar" : "line", smooth: true, symbol: "none", data: d.main.map((r) => r.v),
        itemStyle: { color: ORANGE, borderRadius: [3, 3, 0, 0] }, lineStyle: { width: 3, color: ORANGE },
        areaStyle: g === "day" ? undefined : { color: areaFade(0.28) } },
      { name: "Same period last year", type: "line", smooth: true, symbol: "none", data: xs.map((x) => prev.get(x) ?? null), lineStyle: { width: 2, type: "dashed", color: GREY }, itemStyle: { color: GREY } },
    ];
    if (g === "month" && planValid && xs.some((x) => plan.has(x)))
      series.push({ name: "Plan 2026", type: "line", step: "middle", symbol: "none", data: xs.map((x) => plan.get(x) ?? null), lineStyle: { width: 2, color: DARK }, itemStyle: { color: DARK } });
    return {
      legend: { top: 0, right: 0, icon: "roundRect", itemWidth: 14, itemHeight: 4, textStyle: { fontWeight: 600 } },
      tooltip: { trigger: "axis", valueFormatter: (v: number) => (v == null ? "–" : eur(v, 1)) },
      grid: { left: 52, right: 14, top: 34, bottom: 28 },
      xAxis: axisX(xs.map(lbl), { boundaryGap: g === "day" }), yAxis: axisY(eurAxis),
      dataZoom: g === "day" ? [{ type: "inside" }] : undefined,
      series,
    };
  }, [d, g, planValid]);

  if (!d) return <div className="grid" />;
  const FINER: Record<Gran, Gran> = { year: "month", month: "day", week: "day", day: "day" };
  const onTime = (i: number) => {
    const x = d.main[i]?.x; if (!x) return;
    const [a, b] = periodOf(x, g); drill(a, b); setG(FINER[g]);
  };
  const onMonth = (m?: string) => { if (!m) return; const [a, b] = periodOf(m, "month"); drill(a, b); setG("day"); };
  const catName = (p: any) => (p.componentType === "yAxis" ? p.value : p.name);
  const k = d.k[0], kp = d.kp[0];
  const catPrev = new Map(d.catp.map((r) => [r.category, r.v]));
  const planMap = new Map(d.plan.map((r) => [r.x, r.v]));
  const pv = d.act26.map((r) => ({ x: r.x, a: r.v, p: planMap.get(r.x) as number, var: growth(r.v, planMap.get(r.x) as number) }));
  const ytdA = pv.reduce((a, r) => a + r.a, 0), ytdP = pv.reduce((a, r) => a + (r.p || 0), 0);
  const sp = (key: string) => d.spark.map((r) => r[key]);

  return (
    <div className="grid" style={{ gridTemplateRows: "auto minmax(0,1.35fr) minmax(0,1fr)" }}>
      <div className="kgrid" style={{ gridTemplateColumns: "repeat(6,1fr)" }}>
        <Kpi label="Net revenue" icon="€" value={k.rev} fmt={(v) => eur(v)} delta={growth(k.rev, kp.rev)} sub="vs last year" />
        <Kpi label="Gross profit" icon="↗" value={k.gp} fmt={(v) => eur(v)} delta={growth(k.gp, kp.gp)} sub={`margin ${((100 * k.gp) / k.rev).toFixed(1)}%`} />
        <Kpi label="Invoices" icon="▤" value={k.orders} fmt={num} delta={growth(k.orders, kp.orders)} sub="vs last year" />
        <Kpi label="Avg invoice value" icon="Ø" value={k.rev / k.orders} fmt={(v) => `€${num(v)}`} delta={growth(k.rev / k.orders, kp.rev / kp.orders)} sub="net" />
        <Kpi label="Active B2B customers" icon="☺" value={k.customers} fmt={num} delta={growth(k.customers, kp.customers)} sub="bought in period" />
        <Kpi label="Cartons sold" icon="▦" value={k.cartons} fmt={num} delta={growth(k.cartons, kp.cartons)} sub="vs last year" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: "2fr 1fr", minHeight: 0 }}>
        <Card title="Revenue over time" icon="∿" className="fill">
          <div className="seg" style={{ position: "absolute", right: 16, top: 12 }}>
            {(["day", "week", "month", "year"] as Gran[]).map((x) => <button key={x} className={g === x ? "on" : ""} onClick={() => setG(x)}>{x === "day" ? "Daily" : x === "week" ? "Weekly" : x === "month" ? "Monthly" : "Yearly"}</button>)}
          </div>
          <div style={{ flex: 1, minHeight: 0, marginTop: 4 }}>{mainOpt && <EChart option={mainOpt} onAxisClick={onTime} />}</div>
        </Card>
        <Card title="Revenue by category" icon="▥" hint="click to filter">
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              grid: { left: 82, right: 92, top: 4, bottom: 4 }, tooltip: { trigger: "item", formatter: (p: any) => `${p.name}<br>${eur(p.value, 2)}` },
              xAxis: { type: "value", show: false }, yAxis: { type: "category", inverse: true, triggerEvent: true, data: d.cat.map((r) => r.category), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: "#16181d", fontWeight: 600, formatter: (v: string) => (isOn(f.categories, v) ? v : `{m|${v}}`), rich: { m: { color: "#b4b8c0", fontWeight: 600 } } } },
              series: [{ type: "bar", barWidth: 14, showBackground: true, backgroundStyle: { color: "#f1f2f5", borderRadius: 7 }, itemStyle: { color: ORANGE, borderRadius: 7 }, cursor: "pointer",
                data: d.cat.map((r) => ({ value: r.v, itemStyle: { color: isOn(f.categories, r.category) ? ORANGE : ACCENT_FADE, decal: f.categories.includes(r.category) || (!f.categories.length && r === d.cat[0]) ? STRIPE : undefined } })),
                label: { show: true, position: "right", fontWeight: 700, color: "#16181d", formatter: (p: any) => { const gr = growth(p.value, catPrev.get(d.cat[p.dataIndex].category) as number); return `${eur(p.value)}  {${gr >= 0 ? "u" : "d"}|${pct(gr, 0)}}`; },
                  rich: { u: { color: UP, fontWeight: 800 }, d: { color: DOWN, fontWeight: 800 } } } }],
            }} onClick={(p) => toggle("categories", catName(p))} />
          </div>
        </Card>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1.25fr 1fr" }}>
        <Card title="Actual vs plan · 2026" icon="◎" hint={`YTD ${eur(ytdA)} vs plan ${eur(ytdP)} · ${pct(growth(ytdA, ytdP))}`}>
          <div style={{ flex: 1, minHeight: 0 }}>
            <EChart option={{
              legend: { top: 0, left: 0, icon: "roundRect", itemWidth: 12, itemHeight: 8, textStyle: { fontWeight: 600 } },
              tooltip: { trigger: "axis", valueFormatter: (v: number) => eur(v, 1) }, grid: { left: 52, right: 10, top: 30, bottom: 26 },
              xAxis: axisX(pv.map((r) => MON[Number(r.x.slice(5, 7)) - 1])), yAxis: axisY(eurAxis),
              series: [
                { name: "Actual", type: "bar", barWidth: "46%", itemStyle: { color: ORANGE }, data: pv.map((r) => ({ value: r.a, itemStyle: { color: r.var >= 0 ? ORANGE : ACCENT_SOFT, decal: r.var >= 0 ? STRIPE : undefined, borderRadius: [8, 8, 0, 0] } })),
                  label: { show: true, position: "top", fontSize: 10.5, fontWeight: 700, formatter: (p: any) => pct(pv[p.dataIndex].var, 0), color: DARK } },
                { name: "Plan", type: "line", step: "middle", symbol: "none", data: pv.map((r) => r.p), lineStyle: { color: DARK, width: 2 }, itemStyle: { color: DARK } },
              ],
            }} onAxisClick={(i) => onMonth(pv[i]?.x)} />
          </div>
          {!planValid && <div className="sub" style={{ marginTop: 4 }}>The plan exists per category only, so segment, city and brand filters are not applied here.</div>}
        </Card>
        <Card title="What the numbers say" icon="✦">
          <ol className="ins">
            <li><i>1</i><span>Revenue in the selected period is <b>{eur(k.rev)}</b>, <b>{pct(growth(k.rev, kp.rev))}</b> on the same period last year, at a <b>{((100 * k.gp) / k.rev).toFixed(1)}%</b> gross margin.</span></li>
            <li><i>2</i><span>The best week started <b>{d.week[0]?.w}</b> with <b>{eur(d.week[0]?.v)}</b>. Peaks sit just before and inside Ramadan, when shops stock up.</span></li>
            <li><i>3</i><span><b>{d.top[0]?.product_name}</b> is the top product ({eur(d.top[0]?.v)}). The online shop brings <b>{(d.online[0]?.s ?? 0).toFixed(1)}%</b>.</span></li>
            <li><i>4</i><span>2026 to date is <b>{pct(growth(ytdA, ytdP))}</b> against plan; {pv.filter((r) => r.var < 0).length} of {pv.length} months fell short.</span></li>
          </ol>
          <div style={{ flex: 1, minHeight: 60, marginTop: 8 }}>
            <EChart option={{ grid: { left: 0, right: 0, top: 6, bottom: 0 }, tooltip: { trigger: "axis", valueFormatter: (v: number) => eur(v, 1) }, xAxis: { type: "category", show: false, data: d.spark.map((r) => r.m) }, yAxis: { type: "value", show: false },
              series: [{ type: "bar", data: sp("r"), barWidth: "62%", itemStyle: { color: ACCENT_SOFT, borderRadius: [5, 5, 0, 0] }, emphasis: { itemStyle: { color: ORANGE } } }] }} onAxisClick={(i) => onMonth(d.spark[i]?.m)} />
          </div>
        </Card>
      </div>
    </div>
  );
}
