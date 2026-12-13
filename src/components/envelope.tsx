"use client";

import { useState } from "react";

import { PaperSlip } from "./paper-slip";

export function Envelope({
  zhuyin,
  hint,
  startOpen = false,
  onOpen,
}: {
  zhuyin: string;
  hint: string;
  startOpen?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(startOpen);

  if (open) {
    return (
      <div className="letter-rise" data-testid="open-slip">
        <PaperSlip zhuyin={zhuyin} hint={hint} testId="my-slip" />
      </div>
    );
  }

  return (
    <button
      type="button"
      className="envelope"
      data-testid="envelope"
      aria-label="拆開聖誕信封"
      onClick={() => {
        setOpen(true);
        onOpen?.();
      }}
    >
      <span className="envelope-flap" />
      <span className="envelope-pocket" />
      <span className="wax" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <path d="M14 3l2.1 6.4H23l-5.4 4 2 6.4L14 16.2 8.4 19.8l2-6.4L5 9.4h6.9L14 3z" fill="#6d1a1a" />
        </svg>
      </span>
      <p className="envelope-caption">點一下拆開</p>
    </button>
  );
}
