"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

import type { StockBar, StockTimeframe } from "@/lib/stock-data";
import { formatAssetPrice } from "@/lib/assets";

type StockPriceChartProps = {
  bars: StockBar[];
  timeframe: StockTimeframe;
  assetClass: "stocks" | "crypto" | "options";
};

export function StockPriceChart({ bars, timeframe, assetClass }: StockPriceChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [hover, setHover] = useState<StockBar | null>(null);
  const useCandles = timeframe === "1D" || timeframe === "1W" || timeframe === "1M" || timeframe === "3M";
  const validBars = useMemo(
    () =>
      bars.filter((bar) =>
        [bar.time, bar.open, bar.high, bar.low, bar.close, bar.volume].every((value) => Number.isFinite(value)),
      ),
    [bars],
  );

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const chart = createChart(containerRef.current, {
      autoSize: true,
      height: 390,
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
      },
      crosshair: {
        vertLine: { color: "rgba(255,255,255,0.2)" },
        horzLine: { color: "rgba(255,255,255,0.2)" },
      },
    });

    chartRef.current = chart;

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;

    if (!chart || validBars.length === 0) {
      return;
    }

    const cleanupSeries: Array<ISeriesApi<"Area"> | ISeriesApi<"Candlestick"> | ISeriesApi<"Histogram">> = [];
    let crosshairHandler: Parameters<IChartApi["subscribeCrosshairMove"]>[0] | null = null;

    if (useCandles) {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#00C805",
        downColor: "#FF5000",
        borderUpColor: "#00C805",
        borderDownColor: "#FF5000",
        wickUpColor: "#00C805",
        wickDownColor: "#FF5000",
        priceFormat: { type: "price", precision: assetClass === "crypto" ? 6 : 2, minMove: assetClass === "crypto" ? 0.000001 : 0.01 },
      });
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });

      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });
      candleSeries.setData(
        validBars.map((bar) => ({
          time: bar.time as UTCTimestamp,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      );
      volumeSeries.setData(
        validBars.map((bar) => ({
          time: bar.time as UTCTimestamp,
          value: bar.volume,
          color: bar.close >= bar.open ? "rgba(0,200,5,0.34)" : "rgba(255,80,0,0.34)",
        })),
      );
      cleanupSeries.push(candleSeries, volumeSeries);
      crosshairHandler = (param) => {
        const point = param.seriesData.get(candleSeries);
        if (point && "close" in point) {
          setHover({
            time: Number(param.time ?? 0),
            open: Number(point.open),
            high: Number(point.high),
            low: Number(point.low),
            close: Number(point.close),
            volume: validBars.find((bar) => bar.time === Number(param.time))?.volume ?? 0,
          });
        }
      };
      chart.subscribeCrosshairMove(crosshairHandler);
    } else {
      const color = (validBars.at(-1)?.close ?? 0) >= (validBars[0]?.close ?? 0) ? "#00C805" : "#FF5000";
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor: color,
        topColor: color === "#00C805" ? "rgba(0,200,5,0.28)" : "rgba(255,80,0,0.28)",
        bottomColor: color === "#00C805" ? "rgba(0,200,5,0.02)" : "rgba(255,80,0,0.02)",
        lineWidth: 2,
        priceFormat: { type: "price", precision: assetClass === "crypto" ? 6 : 2, minMove: assetClass === "crypto" ? 0.000001 : 0.01 },
      });

      areaSeries.setData(validBars.map((bar) => ({ time: bar.time as UTCTimestamp, value: bar.close })));
      cleanupSeries.push(areaSeries);
      crosshairHandler = (param) => {
        const point = param.seriesData.get(areaSeries);
        if (point && "value" in point) {
          const matching = validBars.find((bar) => bar.time === Number(param.time));
          setHover(matching ?? null);
        }
      };
      chart.subscribeCrosshairMove(crosshairHandler);
    }

    chart.timeScale().fitContent();

    return () => {
      if (crosshairHandler) {
        chart.unsubscribeCrosshairMove(crosshairHandler);
      }
      cleanupSeries.forEach((series) => {
        try {
          chart.removeSeries(series);
        } catch {
          // Series may already be removed during route transitions.
        }
      });
    };
  }, [assetClass, validBars, useCandles]);

  const latest = hover ?? validBars.at(-1);

  return (
    <div className="relative">
      {latest ? (
        <div className="absolute left-3 top-3 z-10 rounded-md border border-border bg-background/85 px-3 py-2 text-xs text-muted-foreground backdrop-blur md:text-sm">
          <span className="font-semibold text-white">O</span> {formatAssetPrice(latest.open, assetClass)}{" "}
          <span className="font-semibold text-white">H</span> {formatAssetPrice(latest.high, assetClass)}{" "}
          <span className="font-semibold text-white">L</span> {formatAssetPrice(latest.low, assetClass)}{" "}
          <span className="font-semibold text-white">C</span> {formatAssetPrice(latest.close, assetClass)}
          <span className="ml-2">V {new Intl.NumberFormat("en-US", { notation: "compact" }).format(latest.volume)}</span>
        </div>
      ) : null}
      {validBars.length === 0 ? (
        <div className="flex h-[390px] w-full items-center justify-center text-sm text-muted-foreground">
          Chart data is temporarily unavailable.
        </div>
      ) : (
        <div ref={containerRef} className="h-[390px] w-full" />
      )}
    </div>
  );
}
