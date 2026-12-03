"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

import type { PortfolioPoint } from "@/lib/alpaca/client";

type PortfolioChartProps = {
  points: PortfolioPoint[];
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

export function PortfolioChart({ points }: PortfolioChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  const isPositive = useMemo(() => {
    if (points.length < 2) {
      return true;
    }

    return points[points.length - 1].value >= points[0].value;
  }, [points]);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 320,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9CA3AF",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.08)",
      },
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

    const series = chart.addSeries(AreaSeries, {
      lineWidth: 2,
      priceFormat: {
        type: "price",
        precision: 2,
        minMove: 0.01,
      },
    });

    chart.subscribeCrosshairMove((param) => {
      const point = param.seriesData.get(series);
      setHoverValue(point && "value" in point ? Number(point.value) : null);
    });

    chartRef.current = chart;
    seriesRef.current = series;

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;

    if (!series || !chart) {
      return;
    }

    const color = isPositive ? "#00C805" : "#FF5000";

    series.applyOptions({
      lineColor: color,
      topColor: isPositive ? "rgba(0,200,5,0.32)" : "rgba(255,80,0,0.32)",
      bottomColor: isPositive ? "rgba(0,200,5,0.02)" : "rgba(255,80,0,0.02)",
    });
    series.setData(
      points.map((point) => ({
        time: point.time as UTCTimestamp,
        value: point.value,
      })),
    );
    chart.timeScale().fitContent();
  }, [isPositive, points]);

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-10 rounded-md border border-border bg-background/80 px-3 py-2 text-sm text-white backdrop-blur">
        {currencyFormatter.format(hoverValue ?? points.at(-1)?.value ?? 0)}
      </div>
      <div ref={containerRef} className="h-[320px] w-full" />
    </div>
  );
}
