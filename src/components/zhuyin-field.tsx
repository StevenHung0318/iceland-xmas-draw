"use client";

import { useState } from "react";

import { INITIALS, MAX_ZHUYIN, ZERO_INITIALS, isZhuyinInitial, zhuyinMessage } from "@/lib/zhuyin";

export function ZhuyinField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const [showZero, setShowZero] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const count = [...value].length;

  function apply(next: string) {
    const message = next ? zhuyinMessage(next) : null;
    if (message && next.replace(/\s+/g, "").length > 0 && [...next.replace(/\s+/g, "")].some((char) => !isZhuyinInitial(char))) {
      const kept = [...next.replace(/\s+/g, "")].filter((char) => isZhuyinInitial(char)).slice(0, MAX_ZHUYIN).join("");
      setNote(message);
      onChange(kept);
      return;
    }
    if ([...next.replace(/\s+/g, "")].length > MAX_ZHUYIN) {
      setNote(`最多 ${MAX_ZHUYIN} 個字`);
      return;
    }
    setNote(message && next ? message : null);
    onChange([...next.replace(/\s+/g, "")].join(""));
  }

  function append(symbol: string) {
    apply(value + symbol);
  }

  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <label className="label mb-0" htmlFor="zhuyin">
          注音字首
        </label>
        <span className="whitespace-nowrap text-sm text-[#8e1518]" data-testid="zhuyin-count">
          {count} 個字
        </span>
      </div>
      <input
        id="zhuyin"
        data-testid="zhuyin-input"
        className="field tracking-[0.2em]"
        inputMode="text"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="ㄒㄊㄒㄍ"
        value={value}
        onChange={(event) => apply(event.target.value)}
      />
      {note ? <p className="mt-1 text-sm text-[#b91c1c]">{note}</p> : null}
      <div className="mt-3 grid grid-cols-6 gap-1.5" data-testid="zhuyin-pad">
        {INITIALS.map((symbol) => (
          <button key={symbol} type="button" className="key" onClick={() => append(symbol)} aria-label={`輸入 ${symbol}`}>
            {symbol}
          </button>
        ))}
        <button
          type="button"
          className="key col-span-3 text-sm"
          onClick={() => apply(value.slice(0, -1))}
          aria-label="刪除最後一個字首"
        >
          刪除
        </button>
      </div>
      <button type="button" className="mt-2 min-h-11 text-sm text-[#0f2e24] underline decoration-[#d4a853] underline-offset-4" onClick={() => setShowZero((open) => !open)}>
        {showZero ? "收合" : "零聲母"}
      </button>
      {showZero ? (
        <div className="mt-2 grid grid-cols-6 gap-1.5">
          {ZERO_INITIALS.map((symbol) => (
            <button key={symbol} type="button" className="key" onClick={() => append(symbol)} aria-label={`輸入 ${symbol}`}>
              {symbol}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
