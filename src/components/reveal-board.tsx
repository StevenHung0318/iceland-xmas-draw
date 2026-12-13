"use client";

import { useState } from "react";

import { Avatar } from "@/components/avatar";
import { useHub } from "@/components/use-hub";
import type { PublicPair } from "@/lib/types";

function shufflePairs(items: readonly PublicPair[]): PublicPair[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = copy[i] as PublicPair;
    copy[i] = copy[j] as PublicPair;
    copy[j] = current;
  }
  return copy;
}

function PairCard({ pair, yours, showAnswer, onRevealAnswer }: { pair: PublicPair; yours: boolean; showAnswer: boolean; onRevealAnswer?: () => void }) {
  const { hub } = useHub();
  const face = (name: string) => hub?.people.find((person) => person.nickname === name);
  return (
    <article className={yours ? "pair-card is-yours" : "pair-card"}>
      <p className="pair-names">
        <Avatar person={face(pair.giver)} name={pair.giver} size={28} />
        {pair.giver}
        <span className="pair-arrow">🎁→</span>
        <Avatar person={face(pair.receiver)} name={pair.receiver} size={28} />
        {pair.receiver}
      </p>
      {yours ? <p className="pair-tag">你的這一組</p> : null}
      <p className="pair-zhuyin">{pair.zhuyin}</p>
      <p className="pair-line">
        <span className="pair-label">提示：</span>
        <span className="pair-value">{pair.hint}</span>
      </p>
      {showAnswer ? (
        <p className="pair-line">
          <span className="pair-label">正解：</span>
          <span className="pair-value">{pair.answer?.trim() ? pair.answer : "沒有留下正解"}</span>
        </p>
      ) : (
        <button type="button" className="btn btn-line mt-3 h-11 min-h-11 px-4 text-sm" onClick={onRevealAnswer}>
          翻開正解
        </button>
      )}
    </article>
  );
}

export function RevealBoard({ you, board }: { you: string; board: PublicPair[] }) {
  const [order] = useState(() => shufflePairs(board));
  const [mode, setMode] = useState<"choose" | "one" | "all">("choose");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  const current = order[index];

  if (mode === "choose") {
    return (
      <section className="card p-5" data-testid="reveal-choice">
        <h2 className="font-serif text-[1.8rem] leading-tight text-[#0f2e24]">冰島現場揭曉</h2>
        <div className="mt-4 grid gap-2">
          <button type="button" className="btn btn-primary btn-block" onClick={() => setMode("one")}>
            一張一張看
          </button>
          <button type="button" className="btn btn-line btn-block" data-testid="show-all" onClick={() => setMode("all")}>
            一次看全部
          </button>
        </div>
      </section>
    );
  }

  if (mode === "one" && current) {
    return (
      <section data-testid="reveal-one">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-[#f7f1e4]">
            第 {index + 1} 組，共 {order.length} 組
          </p>
          <button type="button" className="btn btn-ghost h-11 min-h-11 px-4 text-sm" onClick={() => setMode("all")}>
            一次看全部
          </button>
        </div>
        <PairCard
          pair={current}
          yours={current.giver === you}
          showAnswer={Boolean(answers[index])}
          onRevealAnswer={() => setAnswers((prev) => ({ ...prev, [index]: true }))}
        />
        <button
          type="button"
          className="btn btn-primary btn-block mt-3"
          onClick={() => {
            if (index < order.length - 1) setIndex(index + 1);
            else setMode("all");
          }}
        >
          {index < order.length - 1 ? "下一組" : "看完整配對"}
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-3" data-testid="board">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-serif text-2xl text-[#fdf8f0]">完整配對</h2>
        <button type="button" className="btn btn-ghost h-11 min-h-11 px-4 text-sm" onClick={() => { setIndex(0); setMode("one"); }}>
          一張一張看
        </button>
      </div>
      {board.map((pair) => (
        <PairCard key={`${pair.giver}-${pair.receiver}`} pair={pair} yours={pair.giver === you} showAnswer />
      ))}
    </section>
  );
}
