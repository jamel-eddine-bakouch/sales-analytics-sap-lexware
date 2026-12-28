import { useEffect, useRef, useState } from "react";
import { pct } from "../format";

export function Card({ title, icon, hint, children, className = "", style }: { title?: string; icon?: string; hint?: string; children: any; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`card ${className}`} style={style}>
      {title && <h3><span className="ic">{icon ?? "◦"}</span>{title}{hint && <span className="hint">{hint}</span>}</h3>}
      {children}
    </div>
  );
}

/** Counts up to the value when it changes */
export function CountUp({ value, fmt }: { value: number; fmt: (v: number) => string }) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value ?? 0;
    let raf = 0;
    const step = (t: number) => {
      const u = Math.min(1, (t - start) / 700), e = 1 - Math.pow(1 - u, 3);
      setV(a + (b - a) * e);
      if (u < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmt(v)}</>;
}

export function Kpi({ label, icon, value, fmt, delta, sub }: { label: string; icon: string; value: number; fmt: (v: number) => string; delta?: number; sub?: string }) {
  return (
    <div className="k">
      <div className="kl"><i>{icon}</i>{label}</div>
      <div className="kv"><CountUp value={value} fmt={fmt} /></div>
      <div className="kd">
        {delta !== undefined && <b className={delta >= 0 ? "up" : "down"}>{delta >= 0 ? "▲" : "▼"} {pct(delta)}</b>} {sub}
      </div>
    </div>
  );
}

export function MultiSelect({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <div className="ms" ref={ref}>
      <button className={`chipbtn ${value.length ? "active" : ""}`} onClick={() => setOpen(!open)}>
        {label}{value.length ? <em>{value.length === 1 ? value[0] : `${value.length} selected`}</em> : <em>All</em>}<span>▾</span>
      </button>
      {open && (
        <div className="menu">
          <div className="menuhead"><b>{label}</b>{value.length > 0 && <a onClick={() => onChange([])}>Clear</a>}</div>
          {options.map((o) => (
            <label key={o}><input type="checkbox" checked={value.includes(o)} onChange={() => toggle(o)} />{o}</label>
          ))}
        </div>
      )}
    </div>
  );
}
