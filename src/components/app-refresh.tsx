"use client";

import { useEffect, useState } from "react";

import { STALE_HIDDEN_MS, shouldFullReload } from "@/lib/app-refresh";

const LOADED = process.env.NEXT_PUBLIC_BUILD_ID || "dev";
const SPLASH_MS = 1000;

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function isBlocked(): boolean {
  if (document.documentElement.classList.contains("scroll-lock") || document.body.classList.contains("scroll-lock")) return true;
  if (document.querySelector("[role='dialog']")) return true;
  const active = document.activeElement;
  return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement;
}

export function AppRefresh() {
  const [bar, setBar] = useState(false);
  const [splash, setSplash] = useState(false);

  useEffect(() => {
    let hiddenAt = 0;
    let pending: { hiddenMs: number; remoteId: string | null } | null = null;
    let reloading = false;

    const boot = () => {
      if (reloading) return;
      reloading = true;
      setSplash(true);
      window.setTimeout(() => window.location.reload(), SPLASH_MS);
    };

    const consider = (hiddenMs: number, remoteId: string | null) => {
      const decision = shouldFullReload({
        standalone: isStandalone(),
        loadedId: LOADED,
        remoteId,
        hiddenMs,
        blocked: isBlocked(),
      });
      if (decision === "no") return;
      if (decision === "defer") {
        pending = { hiddenMs, remoteId };
        return;
      }
      pending = null;
      boot();
    };

    const onReturn = async () => {
      if (document.visibilityState === "hidden") return;
      const hiddenMs = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      if (!isStandalone()) return;
      setBar(true);
      window.dispatchEvent(new Event("santa-reload"));
      let remoteId: string | null = null;
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        const data = (await response.json()) as { id?: unknown };
        remoteId = typeof data.id === "string" ? data.id : null;
      } catch {
        remoteId = null;
      }
      setBar(false);
      consider(hiddenMs, remoteId);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      void onReturn();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (!hiddenAt) hiddenAt = Date.now() - 1;
      void onReturn();
    };

    const release = () => {
      if (!pending || isBlocked()) return;
      const saved = pending;
      pending = null;
      consider(saved.hiddenMs, saved.remoteId);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("focusout", release);
    const observer = new MutationObserver(release);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("focusout", release);
      observer.disconnect();
    };
  }, []);

  return (
    <>
      {bar ? <div className="top-progress" role="progressbar" aria-label="更新中" /> : null}
      {splash ? (
        <div className="boot-screen" role="status" aria-label="Tripola">
          <div className="boot-lockup">
            <div className="boot-logo-wrap">
              <span className="boot-orbit" aria-hidden="true" />
              <img className="boot-logo" src="/icon-512.png" alt="" width={96} height={96} />
            </div>
            <p className="boot-word">Tripola</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
