"use client";

import { useEffect, useRef } from "react";
import {
  AreaSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

import type { BacktestResult } from "@/lib/backtest/types";

export function BacktestEquityChart({ result }: { result: BacktestResult }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const strategyRef = useRef<ISeriesApi<"Area"> | null>(null);
  const buyHoldRef = useRef<ISeriesApi<"Line"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 360,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#9CA3AF" },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)" },
    });
    const strategy = chart.addSeries(AreaSeries, {
      lineColor: "#00C805",
      topColor: "rgba(0,200,5,0.28)",
      bottomColor: "rgba(0,200,5,0.02)",
      lineWidth: 2,
    });
    const buyHold = chart.addSeries(LineSeries, {
      color: "rgba(255,255,255,0.45)",
      lineWidth: 2,
    });
    const markers = createSeriesMarkers(strategy, []);

    chartRef.current = chart;
    strategyRef.current = strategy;
    buyHoldRef.current = buyHold;
    markersRef.current = markers;

    return () => {
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const strategy = strategyRef.current;
    const buyHold = buyHoldRef.current;
    const chart = chartRef.current;
    const markers = markersRef.current;
    if (!strategy || !buyHold || !chart || !markers) return;

    strategy.setData(result.equity_curve.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })));
    buyHold.setData(result.buy_hold.equity_curve.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })));
    markers.setMarkers(result.trades.map((trade) => ({
      time: Math.floor(new Date(`${trade.date}T00:00:00Z`).getTime() / 1000) as UTCTimestamp,
      position: trade.action === "buy" ? "belowBar" : "aboveBar",
      color: trade.action === "buy" ? "#00C805" : "#FF5000",
      shape: trade.action === "buy" ? "arrowUp" : "arrowDown",
      text: trade.action.toUpperCase(),
    })));
    chart.timeScale().fitContent();
  }, [result]);

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-10 flex gap-3 rounded-md border border-border bg-background/80 px-3 py-2 text-xs text-muted-foreground backdrop-blur">
        <span className="text-primary">Strategy</span>
        <span>Buy & hold</span>
      </div>
      <div ref={containerRef} className="h-[360px] w-full" />
    </div>
  );
}
