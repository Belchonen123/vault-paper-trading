type Point = { equity: number };

export function BotSparkline({ points, positive = true }: { points: Point[]; positive?: boolean }) {
  const values = points.map((point) => point.equity);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const path = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 120;
      const y = 40 - ((value - min) / span) * 34;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg className="h-10 w-[120px]" viewBox="0 0 120 44" role="img" aria-label="Equity sparkline">
      <path d={path} fill="none" stroke={positive ? "#00C805" : "#FF5000"} strokeWidth="2" />
    </svg>
  );
}
