"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { getAlpacaCryptoWsManager, getAlpacaWsManager } from "./ws-manager";
import type { RealtimeStatus } from "./subscriber-registry";

type RealtimeContextValue = {
  status: RealtimeStatus;
  manager: ReturnType<typeof getAlpacaWsManager>;
  cryptoStatus: RealtimeStatus;
  cryptoManager: ReturnType<typeof getAlpacaCryptoWsManager>;
};

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const manager = useMemo(() => getAlpacaWsManager(), []);
  const cryptoManager = useMemo(() => getAlpacaCryptoWsManager(), []);
  const [status, setStatus] = useState<RealtimeStatus>(manager.getStatus());
  const [cryptoStatus, setCryptoStatus] = useState<RealtimeStatus>(cryptoManager.getStatus());

  useEffect(() => manager.addStatusListener(setStatus), [manager]);
  useEffect(() => cryptoManager.addStatusListener(setCryptoStatus), [cryptoManager]);

  return (
    <RealtimeContext.Provider value={{ status, manager, cryptoStatus, cryptoManager }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtimeManager() {
  const context = useContext(RealtimeContext);

  if (!context) {
    return getAlpacaWsManager();
  }

  return context.manager;
}

export function useCryptoRealtimeManager() {
  const context = useContext(RealtimeContext);

  if (!context) {
    return getAlpacaCryptoWsManager();
  }

  return context.cryptoManager;
}

export function useRealtimeStatus() {
  const context = useContext(RealtimeContext);

  return context?.status ?? "offline";
}

export function useCryptoRealtimeStatus() {
  const context = useContext(RealtimeContext);

  return context?.cryptoStatus ?? "offline";
}
