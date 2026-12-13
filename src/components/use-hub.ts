"use client";

import { useCallback, useEffect, useState } from "react";

import { api, ApiError } from "@/lib/client";
import type { HubState } from "@/lib/hub-types";

export function useHub() {
  const [hub, setHub] = useState<HubState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setHub(await api<HubState>("/api/hub"));
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onReload = () => { void reload(); };
    window.addEventListener("santa-reload", onReload);
    return () => window.removeEventListener("santa-reload", onReload);
  }, [reload]);

  return { hub, setHub, error, reload };
}

export async function saveHub(path: string, body: unknown, method = "POST"): Promise<HubState> {
  return api<HubState>(path, { method, body: JSON.stringify(body) });
}
