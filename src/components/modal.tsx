"use client";

import { useEffect } from "react";

export function Modal({
  title,
  children,
  onClose,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  testId?: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#071610]/70 px-4 pb-6 pt-16 sm:items-center" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        data-testid={testId}
        className="modal-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="modal-title" className="font-serif text-[1.7rem] leading-tight text-[#13221c]">
            {title}
          </h2>
          <button type="button" className="modal-x" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        <div className="mt-3 text-[15px] leading-7">{children}</div>
      </div>
    </div>
  );
}
