export function PaperSlip({
  zhuyin,
  hint,
  author,
  answer,
  showAnswer = false,
  testId = "slip-preview",
}: {
  zhuyin: string;
  hint: string;
  author?: string;
  answer?: string | null;
  showAnswer?: boolean;
  testId?: string;
}) {
  return (
    <article className="slip" data-testid={testId}>
      <div className="min-w-0 flex-1 px-4 py-3.5 pr-5">
        <p className={zhuyin ? "slip-zhuyin" : "slip-zhuyin is-placeholder"}>{zhuyin || "字首"}</p>
        <p className="slip-hint">
          <span>提示：</span>
          {hint || "……"}
        </p>
        {author ? <p className="mt-1.5 text-sm">來自 {author}</p> : null}
        {showAnswer ? <p className="mt-1 text-sm font-medium">正解：{answer?.trim() ? answer : "沒有留下正解"}</p> : null}
      </div>
    </article>
  );
}
