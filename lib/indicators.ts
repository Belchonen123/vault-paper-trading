export function sma(values: number[], period: number): Array<number | null> {
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    const window = values.slice(index + 1 - period, index + 1);
    return window.reduce((sum, value) => sum + value, 0) / period;
  });
}

export function ema(values: number[], period: number): Array<number | null> {
  const multiplier = 2 / (period + 1);
  const output: Array<number | null> = [];
  let previous: number | null = null;

  values.forEach((value, index) => {
    if (index + 1 < period) {
      output.push(null);
      return;
    }

    if (previous === null) {
      previous = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
      output.push(previous);
      return;
    }

    previous = (value - previous) * multiplier + previous;
    output.push(previous);
  });

  return output;
}

export function rsi(values: number[], period: number): Array<number | null> {
  const output: Array<number | null> = Array(values.length).fill(null);
  if (values.length <= period) return output;

  let gains = 0;
  let losses = 0;
  for (let index = 1; index <= period; index += 1) {
    const change = values[index] - values[index - 1];
    gains += Math.max(change, 0);
    losses += Math.max(-change, 0);
  }

  let averageGain = gains / period;
  let averageLoss = losses / period;
  output[period] = toRsi(averageGain, averageLoss);

  for (let index = period + 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
    output[index] = toRsi(averageGain, averageLoss);
  }

  return output;
}

export function bollingerBands(values: number[], period: number, stdDev: number) {
  const middle = sma(values, period);

  return values.map((_, index) => {
    const average = middle[index];
    if (average === null) {
      return { upper: null, middle: null, lower: null };
    }

    const window = values.slice(index + 1 - period, index + 1);
    const variance = window.reduce((sum, value) => sum + (value - average) ** 2, 0) / period;
    const deviation = Math.sqrt(variance) * stdDev;

    return {
      upper: average + deviation,
      middle: average,
      lower: average - deviation,
    };
  });
}

function toRsi(averageGain: number, averageLoss: number) {
  if (averageLoss === 0) return 100;
  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}
