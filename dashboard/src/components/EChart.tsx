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

export function EChart({ option, style, onClick }: { option: any; style?: React.CSSProperties; onClick?: (p: any) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  useEffect(() => {
    chart.current = echarts.init(ref.current!, undefined, { renderer: "svg" });
    const ro = new ResizeObserver(() => chart.current?.resize());
    ro.observe(ref.current!);
    return () => { ro.disconnect(); chart.current?.dispose(); };
  }, []);
  useEffect(() => { chart.current?.setOption({ ...base, ...option }, true); }, [option]);
  useEffect(() => {
    if (!onClick || !chart.current) return;
    chart.current.on("click", onClick);
    return () => { chart.current?.off("click"); };
  }, [onClick]);
  return <div ref={ref} style={{ width: "100%", height: "100%", minHeight: 0, ...style }} />;
}
export { echarts };
