import { useEffect, useMemo, useState } from "react";
import { initDB, q } from "./db";
import { FilterCtx, Filters, LIST_KEYS, ListKey, isISODate, presets } from "./filters";
import { MultiSelect } from "./components/ui";
import Overview from "./pages/Overview";
import Spotlight from "./pages/Spotlight";
import Products from "./pages/Products";
import Customers from "./pages/Customers";
import { PAGE_ICONS } from "./icons";
import { BootCredit, ProfileCard, RailSignature } from "./credit";
import { IdeaCross, IdeaForecast, IdeaRegions, IdeaRisk } from "./pages/Ideas";

const PAGES = [
  { id: "overview", label: "Sales overview", icon: "⌂" },
  { id: "spotlight", label: "Product spotlight", icon: "◈" },
  { id: "products", label: "Products & ABC", icon: "▦" },
  { id: "customers", label: "Customers & regions", icon: "⌖" },
  { id: "regions", label: "Regions & targets", icon: "◎" },
  { id: "risk", label: "Customers at risk", icon: "!" },
  { id: "forecast", label: "Forecast & Ramadan plan", icon: "☾" },
  { id: "crosssell", label: "Cross-sell", icon: "⇄" },
] as const;
type PageId = (typeof PAGES)[number]["id"];

export default function App() {
  const [meta, setMeta] = useState<any>(null);
  const [step, setStep] = useState("Starting DuckDB");
  const [err, setErr] = useState("");
  const [page, setPage] = useState<PageId>(() => {
    const q = new URLSearchParams(location.search).get("page");
    return (PAGES.some((p) => p.id === q) ? q : "overview") as PageId;   // unknown ?page= values fall back to the overview
  });
  const [opts, setOpts] = useState<{ segments: string[]; cities: string[]; brands: string[]; categories: string[]; products: any[] } | null>(null);
  const [f, setF] = useState<Filters | null>(null);
  const [product, setProduct] = useState<string>("W-FA2");
  const [search, setSearch] = useState("");
  const [card, setCard] = useState(false);

  useEffect(() => {
    initDB(setStep).then(async (m) => {
      const [s, c, b, k, p] = await Promise.all([
        q("select distinct segment v from dim_customer order by 1"), q("select distinct city v from dim_customer where lat is not null order by 1"),
        q("select distinct brand v from dim_product order by 1"), q("select distinct category v from dim_product order by 1"),
        q("select product_code, product_name, brand, category, photo_file from dim_product order by product_name"),
      ]);
      setOpts({ segments: s.map((x) => x.v), cities: c.map((x) => x.v), brands: b.map((x) => x.v), categories: k.map((x) => x.v), products: p });
      const ps = presets(m.data_end, m.data_start);
      setF({ from: ps[0].from, to: ps[0].to, preset: "ytd", segments: [], cities: [], brands: [], categories: [], products: [], customers: [] });
      setMeta(m);
    }).catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => { const u = new URL(location.href); u.searchParams.set("page", page); history.replaceState(null, "", u); }, [page]);
  const cur = PAGES.find((p) => p.id === page) ?? PAGES[0];
  useEffect(() => { document.title = `${cur.label} · Medina Foods`; }, [cur]);

  const ps = useMemo(() => (meta ? presets(meta.data_end, meta.data_start) : []), [meta]);
  if (err) return <div className="boot"><b>Could not start the dashboard</b><span>{err}</span></div>;
  if (!meta || !f || !opts) return <div className="boot"><i className="spin" /><b>Medina Foods · Sales</b><span>{step}…</span><BootCredit /></div>;

  const set = (p: Partial<Filters>) => {
    if (("from" in p && !isISODate(p.from)) || ("to" in p && !isISODate(p.to))) return;   // ignore cleared or malformed dates
    setF((cur) => ({ ...cur!, ...p }));
  };
  const toggle = (k: ListKey, v: string) => setF((cur) => ({ ...cur!, [k]: cur![k].includes(v) ? cur![k].filter((x) => x !== v) : [...cur![k], v] }));
  const drill = (from: string, to: string) => set({
    from: from < meta.data_start ? meta.data_start : from, to: to > meta.data_end ? meta.data_end : to, preset: "custom",
  });
  const hits = search ? opts.products.filter((p) => p.product_name.toLowerCase().includes(search.toLowerCase())).slice(0, 6) : [];
  const pname = new Map(opts.products.map((p) => [p.product_code, p.product_name]));
  const LABEL: Record<ListKey, string> = { categories: "Category", brands: "Brand", products: "Product", segments: "Segment", cities: "City", customers: "Customer" };
  const chips = LIST_KEYS.flatMap((k) => f[k].map((v) => ({ k, v, label: LABEL[k], text: k === "products" ? pname.get(v) ?? v : v })));
  const dmy = (x: string) => `${x.slice(8, 10)}.${x.slice(5, 7)}.${x.slice(0, 4)}`;
  const clearAll = () => set({ segments: [], cities: [], brands: [], categories: [], products: [], customers: [], ...(f.preset === "custom" ? { from: ps[0].from, to: ps[0].to, preset: "ytd" } : {}) });
  // opening the 3D spotlight shows the product that was picked by a click
  const go = (id: PageId) => { if (id === "spotlight" && f.products.length) setProduct(f.products[f.products.length - 1]); setPage(id); };

  return (
    <FilterCtx.Provider value={{ f, set, toggle, drill, dataEnd: meta.data_end, dataStart: meta.data_start }}>
      <div className="app">
        <nav className="rail">
          <div className="brand"><svg viewBox="0 0 40 40" width="26" height="26"><path d="M8 36V18a12 12 0 0 1 24 0v18" fill="none" stroke="#fff" strokeWidth="4" /><circle cx="20" cy="24" r="4" fill="#fff" /></svg></div>
          {PAGES.map((p) => (
            <button key={p.id} className={page === p.id ? "on" : ""} onClick={() => go(p.id)} title={p.label}><span>{(() => { const I = PAGE_ICONS[p.id]; return <I size={20} strokeWidth={1.8} />; })()}</span><em>{p.label}</em></button>
          ))}
          <RailSignature />
        </nav>
        <header className="top">
          <div className="logo"><b>Medina Foods</b>
            <span className="pagetitle" key={page}><i>{(() => { const I = PAGE_ICONS[cur.id]; return <I size={12} strokeWidth={2.4} />; })()}</i>{cur.label}</span></div>
          <div className="ask">
            <i className="spark" />
            <input placeholder="Search a product…" value={search} onChange={(e) => setSearch(e.target.value)} />
            {hits.length > 0 && (
              <div className="hits">{hits.map((h) => (
                <a key={h.product_code} onClick={() => { setProduct(h.product_code); setPage("spotlight"); setSearch(""); }}>
                  {h.photo_file ? <img src={`packs/${h.photo_file}`} alt="" /> : <i>{h.category[0]}</i>}<b>{h.product_name}</b><span>{h.brand}</span>
                </a>))}</div>
            )}
          </div>
          <div className="src"><i className="dot" />Data to {new Date(meta.data_end).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</div>
          <div className="avwrap"><button className="av" onClick={() => setCard((c) => !c)} aria-label="About the author">JB</button>
            {card && <ProfileCard onClose={() => setCard(false)} />}</div>
        </header>
        <div className="filters">
          <div className="presets">
            {ps.map((p) => <button key={p.id} className={f.preset === p.id ? "on" : ""} onClick={() => set({ from: p.from, to: p.to, preset: p.id })}>{p.label}</button>)}
          </div>
          <div className="range">
            <input type="date" value={f.from} min={meta.data_start} max={f.to} onChange={(e) => set({ from: e.target.value, preset: "custom" })} />
            <span>→</span>
            <input type="date" value={f.to} min={f.from} max={meta.data_end} onChange={(e) => set({ to: e.target.value, preset: "custom" })} />
          </div>
          <MultiSelect label="Segment" options={opts.segments} value={f.segments} onChange={(v) => set({ segments: v })} />
          <MultiSelect label="City" options={opts.cities} value={f.cities} onChange={(v) => set({ cities: v })} />
          <MultiSelect label="Brand" options={opts.brands} value={f.brands} onChange={(v) => set({ brands: v })} />
          <MultiSelect label="Category" options={opts.categories} value={f.categories} onChange={(v) => set({ categories: v })} />
        {(chips.length > 0 || f.preset === "custom") && (
          <div className="chips">
            <span className="chips-l">Filtered by</span>
            {f.preset === "custom" && <button className="fchip date" onClick={() => set({ from: ps[0].from, to: ps[0].to, preset: "ytd" })}><i>Period</i>{dmy(f.from)} – {dmy(f.to)}<b>×</b></button>}
            {chips.map((c) => <button key={c.k + c.v} className="fchip" onClick={() => toggle(c.k, c.v)}><i>{c.label}</i>{c.text}<b>×</b></button>)}
            <button className="reset" onClick={clearAll}>Clear all</button>
            <span className="chips-tip">Click any bar, slice, bubble, row or month to filter · click it again to remove</span>
          </div>
        )}
        </div>
        <main className="page">
          {page === "overview" && <Overview />}
          {page === "spotlight" && <Spotlight products={opts.products} product={product} setProduct={setProduct} />}
          {page === "products" && <Products onOpen={(c) => { setProduct(c); setPage("spotlight"); }} />}
          {page === "customers" && <Customers />}
          {page === "regions" && <IdeaRegions />}
          {page === "risk" && <IdeaRisk />}
          {page === "forecast" && <IdeaForecast />}
          {page === "crosssell" && <IdeaCross />}
        </main>
        <footer className="foot">Fictional distributor · simulated data · Warda and Randa are real brands used as product names only; the figures do not describe them.</footer>
      </div>
    </FilterCtx.Provider>
  );
}
