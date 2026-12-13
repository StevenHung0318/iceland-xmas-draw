"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { api, ApiError } from "@/lib/client";
import { rememberViewer } from "@/lib/avatar-cache";
import type { HubState } from "@/lib/hub-types";

type HubApi = {
  hub: HubState | null;
  setHub: (next: HubState) => void;
  error: string | null;
  reload: () => Promise<void>;
};

const HubContext = createContext<HubApi | null>(null);

export function HubProvider({ children }: { children: ReactNode }) {
  const [hub, setHubState] = useState<HubState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setHub = useCallback((next: HubState) => {
    rememberViewer(next.me.id, next.me.avatar);
    setHubState(next);
  }, []);

  const reload = useCallback(async () => {
    try {
      setHub(await api<HubState>("/api/hub"));
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }, [setHub]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onReload = () => {
      void reload();
    };
    window.addEventListener("santa-reload", onReload);
    return () => window.removeEventListener("santa-reload", onReload);
  }, [reload]);

  const value = useMemo(() => ({ hub, setHub, error, reload }), [hub, setHub, error, reload]);
  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}

export function useHub(): HubApi {
  const value = useContext(HubContext);
  if (!value) throw new Error("useHub must be used inside HubProvider");
  return value;
}

export async function saveHub(path: string, body: unknown, method = "POST"): Promise<HubState> {
  return api<HubState>(path, { method, body: JSON.stringify(body) });
}
