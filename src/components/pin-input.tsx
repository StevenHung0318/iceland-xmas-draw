"use client";

import { useRef } from "react";

export function PinInput({
  value,
  onChange,
  labelledBy,
}: {
  value: string;
  onChange: (next: string) => void;
  labelledBy: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  function commit(next: string) {
    onChange(next.replace(/\D/g, "").slice(0, 4));
  }

  return (
    <div className="flex gap-2" role="group" aria-labelledby={labelledBy}>
      {[0, 1, 2, 3].map((index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          className="pin-box"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`密碼第 ${index + 1} 位`}
          value={value[index] ?? ""}
          onChange={(event) => {
            const raw = event.target.value.replace(/\D/g, "");
            if (!raw) {
              commit(value.slice(0, index) + value.slice(index + 1));
              return;
            }
            if (index > value.length) return;
            const next = (value.slice(0, index) + raw).replace(/\D/g, "").slice(0, 4);
            commit(next);
            const focusAt = Math.min(next.length, 3);
            refs.current[focusAt]?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Backspace") return;
            if (value[index]) return;
            event.preventDefault();
            if (index === 0) return;
            commit(value.slice(0, index - 1) + value.slice(index));
            refs.current[index - 1]?.focus();
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (!text) return;
            event.preventDefault();
            const next = (value.slice(0, index) + text).replace(/\D/g, "").slice(0, 4);
            commit(next);
            refs.current[Math.min(next.length, 3)]?.focus();
          }}
        />
      ))}
    </div>
  );
}
