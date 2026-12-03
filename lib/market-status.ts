export type MarketStatus = {
  isOpen: boolean;
  nextOpen: string;
  nextOpenLabel: string;
  timestamp: string;
  source: "alpaca" | "fallback";
};

const TIME_ZONE = "America/New_York";

export async function getMarketStatus(): Promise<MarketStatus> {
  const key = process.env.APCA_API_KEY_ID;
  const secret = process.env.APCA_API_SECRET_KEY;

  if (key && secret) {
    try {
      const response = await fetch("https://paper-api.alpaca.markets/v2/clock", {
        headers: {
          "APCA-API-KEY-ID": key,
          "APCA-API-SECRET-KEY": secret,
        },
        cache: "no-store",
      });

      if (response.ok) {
        const data = (await response.json()) as {
          is_open?: boolean;
          next_open?: string;
          timestamp?: string;
        };
        const nextOpen = data.next_open ?? fallbackNextOpenIso();

        return {
          isOpen: Boolean(data.is_open),
          nextOpen,
          nextOpenLabel: formatMarketDate(nextOpen),
          timestamp: data.timestamp ?? new Date().toISOString(),
          source: "alpaca",
        };
      }
    } catch {
      // Fall through to local market-hours fallback.
    }
  }

  const nextOpen = fallbackNextOpenIso();

  return {
    isOpen: isWithinRegularSession(new Date()),
    nextOpen,
    nextOpenLabel: formatMarketDate(nextOpen),
    timestamp: new Date().toISOString(),
    source: "fallback",
  };
}

function getEasternParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);

  return {
    weekday: parts.find((part) => part.type === "weekday")?.value ?? "Mon",
    hour: Number(parts.find((part) => part.type === "hour")?.value ?? "0"),
    minute: Number(parts.find((part) => part.type === "minute")?.value ?? "0"),
  };
}

function isWithinRegularSession(date: Date) {
  const { weekday, hour, minute } = getEasternParts(date);
  const minutes = hour * 60 + minute;

  return !["Sat", "Sun"].includes(weekday) && minutes >= 570 && minutes < 960;
}

function fallbackNextOpenIso() {
  const cursor = new Date();

  for (let day = 0; day < 8; day += 1) {
    const candidate = new Date(cursor);
    candidate.setUTCDate(cursor.getUTCDate() + day);
    candidate.setUTCHours(14, 30, 0, 0);
    const { weekday } = getEasternParts(candidate);

    if (!["Sat", "Sun"].includes(weekday) && candidate > cursor) {
      return candidate.toISOString();
    }
  }

  return cursor.toISOString();
}

function formatMarketDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}
