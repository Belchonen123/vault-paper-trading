export function equityBucket(equity: number) {
  if (equity < 10_000) return "under_10k";
  if (equity < 25_000) return "10k_25k";
  if (equity < 50_000) return "25k_50k";
  if (equity < 100_000) return "50k_100k";
  return "100k_plus";
}
