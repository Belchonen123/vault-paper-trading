"use client";

import { useEffect, useRef } from "react";
import { AreaSeries, ColorType, createChart, LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";

type Snapshot = { date: string; equity: number };

export function BotEquityChart({ snapshots, benchmark }: { snapshots: Snapshot[]; benchmark?: Snapshot[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const equityRef = useRef<ISeriesApi<"Area"> | null>(null);
  const benchmarkRef = useRef<ISeriesApi<"Line"> | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 360,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#9CA3AF" },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)" },
    });
    equityRef.current = chart.addSeries(AreaSeries, {
      lineColor: "#00C805",
      topColor: "rgba(0,200,5,0.24)",
      bottomColor: "rgba(0,200,5,0.02)",
      lineWidth: 2,
    });
    benchmarkRef.current = chart.addSeries(LineSeries, { color: "rgba(255,255,255,0.42)", lineWidth: 2 });
    chartRef.current = chart;
    return () => chart.remove();
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const equity = equityRef.current;
    const line = benchmarkRef.current;
    if (!chart || !equity || !line) return;
    equity.setData(snapshots.map((point) => ({ time: toTime(point.date), value: point.equity })));
    line.setData((benchmark ?? []).map((point) => ({ time: toTime(point.date), value: point.equity })));
    chart.timeScale().fitContent();
  }, [benchmark, snapshots]);

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-10 flex gap-3 rounded-md border border-border bg-background/80 px-3 py-2 text-xs text-muted-foreground backdrop-blur">
        <span className="text-primary">Bot</span>
        <span>SPY benchmark</span>
      </div>
      <div ref={containerRef} className="h-[360px] w-full" />
    </div>
  );
}

function toTime(date: string) {
  return Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 1000) as UTCTimestamp;
}
