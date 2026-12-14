"use client";

import { useEffect } from "react";

import { latchGap, standaloneGap } from "@/lib/standalone-gap";

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

export function StandaloneViewport() {
  useEffect(() => {
    const root = document.documentElement;
    let latched = 0;

    const apply = () => {
      if (!isStandalone()) {
        root.style.removeProperty("--standalone-gap");
        return;
      }
      latched = latchGap(latched, standaloneGap(window.screen.height, window.innerHeight));
      root.style.setProperty("--standalone-gap", `${latched}px`);
    };

    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    window.visualViewport?.addEventListener("resize", apply);
    return () => {
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      window.visualViewport?.removeEventListener("resize", apply);
    };
  }, []);

  return null;
}
