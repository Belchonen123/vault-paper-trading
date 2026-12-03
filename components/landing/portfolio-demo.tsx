const points = [
  [0, 82],
  [12, 74],
  [24, 76],
  [36, 58],
  [48, 62],
  [60, 44],
  [72, 38],
  [84, 25],
  [100, 16],
] as const;

const path = points
  .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
  .join(" ");

export function PortfolioDemo() {
  return (
    <div className="relative w-full max-w-md rounded-lg border border-border bg-card p-4 shadow-2xl">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Demo portfolio</p>
          <p className="mt-1 text-3xl font-semibold text-white">$117,428.20</p>
        </div>
        <div className="rounded-md bg-primary/10 px-2 py-1 text-sm font-semibold text-primary">
          +17.4%
        </div>
      </div>
      <div className="mt-6 h-44">
        <svg viewBox="0 0 100 100" className="h-full w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="portfolio-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#00C805" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#00C805" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${path} L 100 100 L 0 100 Z`} fill="url(#portfolio-fill)" />
          <path
            d={path}
            fill="none"
            stroke="#00C805"
            strokeLinecap="round"
            strokeWidth="2.8"
            vectorEffect="non-scaling-stroke"
            className="[stroke-dasharray:220] [stroke-dashoffset:220] [animation:draw-chart_3.4s_ease-in-out_infinite]"
          />
        </svg>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <div className="rounded-md bg-background p-3">
          <p className="text-muted-foreground">Cash</p>
          <p className="mt-1 text-white">$42.5K</p>
        </div>
        <div className="rounded-md bg-background p-3">
          <p className="text-muted-foreground">P&L</p>
          <p className="mt-1 text-primary">+$17.4K</p>
        </div>
        <div className="rounded-md bg-background p-3">
          <p className="text-muted-foreground">Trades</p>
          <p className="mt-1 text-white">28</p>
        </div>
      </div>
    </div>
  );
}
