"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function Modal({
  title,
  children,
  onClose,
  testId,
  centered = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  testId?: string;
  /** Content-sized dialog in the middle of the screen. Other dialogs stay bottom sheets. */
  centered?: boolean;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className={centered ? "modal-scrim is-center" : "modal-scrim"} role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        data-testid={testId}
        className={centered ? "modal-card is-center" : "modal-card"}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="modal-title" className="font-serif text-[1.7rem] leading-tight text-[#13221c]">
            {title}
          </h2>
          <button type="button" className="modal-x" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        <div className={centered ? "mt-3 text-[15px] leading-normal" : "mt-3 text-[15px] leading-7"}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
