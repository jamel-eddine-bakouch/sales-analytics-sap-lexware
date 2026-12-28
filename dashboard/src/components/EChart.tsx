import { useEffect, useRef } from "react";
import * as echarts from "echarts";

const FONT = "Urbanist, system-ui, sans-serif";
export const base = {
  textStyle: { fontFamily: FONT, color: "#5e636e" },
  animationDuration: 900, animationEasing: "cubicOut", animationDurationUpdate: 700,
  tooltip: { trigger: "axis", backgroundColor: "#1f2125", borderWidth: 0, padding: [8, 11], textStyle: { color: "#fff", fontFamily: FONT, fontSize: 12 } },
  grid: { left: 48, right: 16, top: 26, bottom: 28, containLabel: false },
};
export const axisX = (data: any[], extra: any = {}) => ({ type: "category", data, axisLine: { lineStyle: { color: "#e6e8ec" } }, axisTick: { show: false }, axisLabel: { color: "#9aa0aa", fontSize: 11 }, ...extra });
export const axisY = (fmt?: (v: number) => string, extra: any = {}) => ({ type: "value", splitLine: { lineStyle: { color: "#eef0f3" } }, axisLabel: { color: "#9aa0aa", fontSize: 11, formatter: fmt }, ...extra });

export function EChart({ option, style, onClick, onAxisClick }: { option: any; style?: React.CSSProperties; onClick?: (p: any) => void; onAxisClick?: (index: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const click = useRef(onClick), axis = useRef(onAxisClick);
  click.current = onClick; axis.current = onAxisClick;
  useEffect(() => {
    const c = echarts.init(ref.current!, undefined, { renderer: "svg" });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(ref.current!);
    // item clicks (bars, slices, bubbles) and clicks on category axis labels
    c.on("click", (p: any) => click.current?.(p));
    // anywhere inside the plot area of a time chart: pick the nearest x position
    c.getZr().on("click", (e: any) => {
      if (!axis.current) return;
      const pt = [e.offsetX, e.offsetY];
      if (!c.containPixel({ gridIndex: 0 }, pt)) return;
      const x = c.convertFromPixel({ gridIndex: 0 }, pt)?.[0];
      if (x != null && Number.isFinite(x)) axis.current(Math.round(x));
    });
    c.getZr().on("mousemove", (e: any) => {
      if (axis.current) c.getZr().setCursorStyle(c.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]) ? "pointer" : "default");
    });
    return () => { ro.disconnect(); c.dispose(); };
  }, []);
  useEffect(() => { chart.current?.setOption({ ...base, ...option }, true); }, [option]);
  return <div ref={ref} style={{ width: "100%", height: "100%", minHeight: 0, ...style }} />;
}
export { echarts };
