"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  ColorType,
  LineSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

import type { PortfolioPoint } from "@/lib/alpaca/types";

type AnalyticsEquityChartProps = {
  equity: PortfolioPoint[];
  benchmark: PortfolioPoint[];
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function AnalyticsEquityChart({ equity, benchmark }: AnalyticsEquityChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const equityRef = useRef<ISeriesApi<"Area"> | null>(null);
  const benchmarkRef = useRef<ISeriesApi<"Line"> | null>(null);
  const [hover, setHover] = useState<PortfolioPoint | null>(null);
  const isPositive = useMemo(() => (equity.at(-1)?.value ?? 0) >= (equity[0]?.value ?? 0), [equity]);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 360,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9CA3AF",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "rgba(255,255,255,0.2)" },
        horzLine: { color: "rgba(255,255,255,0.2)" },
      },
    });
    const equitySeries = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });
    const benchmarkSeries = chart.addSeries(LineSeries, {
      color: "#9CA3AF",
      lineWidth: 1,
      lineStyle: 2,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });

    chart.subscribeCrosshairMove((param) => {
      const point = param.seriesData.get(equitySeries);
      if (point && "value" in point) {
        setHover({
          time: Number(param.time ?? 0),
          value: Number(point.value),
        });
      }
    });

    chartRef.current = chart;
    equityRef.current = equitySeries;
    benchmarkRef.current = benchmarkSeries;

    return () => {
      chart.remove();
      chartRef.current = null;
      equityRef.current = null;
      benchmarkRef.current = null;
    };
  }, []);

  useEffect(() => {
    const equitySeries = equityRef.current;
    const benchmarkSeries = benchmarkRef.current;
    const chart = chartRef.current;
    if (!equitySeries || !benchmarkSeries || !chart) return;

    const color = isPositive ? "#00C805" : "#FF5000";
    equitySeries.applyOptions({
      lineColor: color,
      topColor: isPositive ? "rgba(0,200,5,0.28)" : "rgba(255,80,0,0.28)",
      bottomColor: isPositive ? "rgba(0,200,5,0.02)" : "rgba(255,80,0,0.02)",
    });
    equitySeries.setData(equity.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })));
    benchmarkSeries.setData(benchmark.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })));
    chart.timeScale().fitContent();
  }, [benchmark, equity, isPositive]);

  const active = hover ?? equity.at(-1);
  const first = equity[0]?.value ?? active?.value ?? 0;
  const returnPercent = first > 0 && active ? (active.value - first) / first : 0;

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-10 rounded-md border border-border bg-background/85 px-3 py-2 text-sm text-white backdrop-blur">
        <span>{active ? new Date(active.time * 1000).toLocaleDateString() : "-"}</span>
        <span className="ml-3 font-semibold">{currencyFormatter.format(active?.value ?? 0)}</span>
        <span className={returnPercent >= 0 ? "ml-3 text-primary" : "ml-3 text-[#FF5000]"}>
          {percentFormatter.format(returnPercent)}
        </span>
      </div>
      <div className="absolute left-3 top-3 z-10 flex gap-3 rounded-md border border-border bg-background/85 px-3 py-2 text-xs text-muted-foreground backdrop-blur">
        <span><span className="mr-1 inline-block h-2 w-5 rounded-sm bg-primary" />Vault</span>
        <span><span className="mr-1 inline-block h-0.5 w-5 bg-muted-foreground" />SPY</span>
      </div>
      <div ref={containerRef} className="h-[360px] w-full" />
    </div>
  );
}
