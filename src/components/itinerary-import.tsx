"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { ApiError, api } from "@/lib/client";
import type { HubState } from "@/lib/hub-types";
import {
  IMPORT_MAX_CHARS,
  applyGate,
  importSummary,
  restatus,
  willWrite,
  type ImportDayView,
  type ImportStopDraft,
} from "@/lib/itinerary-import";
import { formatDay } from "@/lib/trip-data";
import { Modal } from "./modal";

const LOADING = ["正在讀你貼的文字", "正在對照每一天", "再一下下就好"];
const PLACEHOLDER = "例如：21 晚上 8:15 到羅瓦涅米，住 Santa Claus village";

export function ItineraryImport({
  hub,
  date,
  onHub,
  onFresh,
}: {
  hub: HubState | null;
  date: string;
  onHub: (next: HubState) => void;
  onFresh: (dates: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"paste" | "loading" | "review">("paste");
  const [days, setDays] = useState<ImportDayView[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<"applied" | "restored" | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const empty = Boolean(hub && hub.stops.every((stop) => stop.date !== date));
  const nearLimit = text.length >= IMPORT_MAX_CHARS * 0.8;
  const gate = applyGate(days);
  const conflicts = days.filter((day) => day.status === "conflict");
  const same = days.filter((day) => day.status === "same");
  const cards = days.filter((day) => day.status !== "same");

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "0px";
    box.style.height = `${Math.max(168, Math.min(box.scrollHeight, 320))}px`;
  }, [text, open, phase]);

  useEffect(() => {
    if (phase !== "loading") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setLine((current) => (current + 1) % LOADING.length), 2000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (toast !== "restored") return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  function close() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (phase === "loading") {
      setPhase("paste");
      setNotice("已取消，文字還在");
    }
    setOpen(false);
  }

  async function submit() {
    if (!text.trim()) {
      setNotice("請先貼上行程");
      return;
    }
    if (text.length > IMPORT_MAX_CHARS) {
      setNotice("文字太長，請少貼一點");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("loading");
    setNotice(null);
    setLine(0);
    try {
      const result = await api<{ days: ImportDayView[] }>("/api/hub/itinerary", {
        method: "POST",
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      setDays(result.days);
      if (!result.days.length) {
        setPhase("paste");
        setNotice("沒有讀到可以排的日子。空著的日子會維持還沒排。");
        return;
      }
      setPhase("review");
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setPhase("paste");
        setNotice("已取消，文字還在");
        return;
      }
      setPhase("paste");
      setNotice(caught instanceof ApiError ? caught.message : "沒讀成，再按一次就好。你貼的文字還在。");
    } finally {
      abortRef.current = null;
    }
  }

  function patchDay(dateKey: string, update: (day: ImportDayView) => ImportDayView) {
    setDays((current) => current.map((day) => (day.date === dateKey ? restatus(update(day)) : day)));
  }

  function patchStop(dateKey: string, index: number, patch: Partial<ImportStopDraft>) {
    patchDay(dateKey, (day) => ({
      ...day,
      stops: day.stops.map((stop, stopIndex) => {
        if (stopIndex !== index) return stop;
        const next = { ...stop, ...patch };
        if ("time" in patch) {
          const time = patch.time ?? "";
          next.needsConfirm = Boolean(time) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
        }
        return next;
      }),
    }));
  }

  async function apply() {
    if (!gate.ok || pending) return;
    setPending(true);
    setNotice(null);
    try {
      const next = await api<HubState>("/api/hub/itinerary", {
        method: "POST",
        body: JSON.stringify({
          op: "apply",
          days: days.map((day) => ({
            date: day.date,
            city: day.city,
            included: day.included,
            choice: day.choice,
            dateUncertain: day.dateUncertain,
            needsConfirm: day.needsConfirm,
            stops: day.stops,
          })),
        }),
      });
      onHub(next);
      onFresh(days.filter(willWrite).map((day) => day.date).sort());
      setOpen(false);
      setPhase("paste");
      setToast("applied");
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : "沒寫入，行程還是原本的。");
    } finally {
      setPending(false);
    }
  }

  async function undo() {
    setPending(true);
    setEntryError(null);
    try {
      onHub(await api<HubState>("/api/hub/itinerary", { method: "POST", body: JSON.stringify({ op: "undo" }) }));
      onFresh([]);
      setToast("restored");
    } catch (caught) {
      setToast(null);
      setEntryError(caught instanceof ApiError ? caught.message : "沒有回到上一版");
    } finally {
      setPending(false);
    }
  }

  const toastNode = toast ? (
    <div className="import-toast" role="status" data-testid="import-toast">
      <p>{toast === "applied" ? "行程已更新" : "已回到上一版"}</p>
      {toast === "applied" ? (
        <button type="button" className="btn btn-gold" data-testid="import-undo" disabled={pending} onClick={() => void undo()}>
          復原上一版
        </button>
      ) : null}
      <button type="button" className="import-toast-x" aria-label="關閉提示" onClick={() => setToast(null)}>✕</button>
    </div>
  ) : null;

  return (
    <>
      <div className="import-entry">
        <button type="button" className="import-open" data-testid="import-open" onClick={() => { setNotice(null); setOpen(true); }}>
          <span aria-hidden="true">✨</span>
          用文字匯入行程
        </button>
        {empty ? <p className="import-hint">這天還沒排。貼上朋友傳的訊息，例如「21 晚上 8:15 到羅瓦涅米」</p> : null}
        {hub?.itineraryUndo && toast !== "applied" ? (
          <button type="button" className="import-undo-link" disabled={pending} onClick={() => void undo()}>復原上一版</button>
        ) : null}
        {entryError ? <p className="import-hint" role="alert">{entryError}</p> : null}
      </div>
      {open ? (
        <Modal sheet title={phase === "review" ? "檢查整理結果" : "用文字匯入行程"} onClose={close} testId="import-sheet">
          <div className="import-scroll">
            {phase === "loading" ? (
              <div data-testid="import-loading">
                <p className="import-lead">{LOADING[line]}</p>
                <p className="import-sub">通常要幾秒。</p>
                <p className="import-excerpt">{text.trim().split("\n").find(Boolean)}</p>
              </div>
            ) : null}
            {phase === "paste" ? (
              <>
                <p className="import-sub">整段貼上就好。沒寫到的日子不會被填上。</p>
                <label className="label" htmlFor="import-text">行程文字</label>
                <textarea
                  id="import-text"
                  ref={boxRef}
                  className="import-box"
                  data-testid="import-text"
                  value={text}
                  placeholder={PLACEHOLDER}
                  maxLength={IMPORT_MAX_CHARS + 200}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setText(event.target.value);
                    if (notice) setNotice(null);
                  }}
                />
                {nearLimit ? (
                  <p className={text.length > IMPORT_MAX_CHARS ? "import-count is-over" : "import-count"}>
                    {text.length} / {IMPORT_MAX_CHARS}
                  </p>
                ) : null}
              </>
            ) : null}
            {phase === "review" ? (
              <>
                <p className="import-lead" data-testid="import-summary">{importSummary(days)}</p>
                <p className="import-sub">只會改有勾選的日子。沒寫到的日子不會動。</p>
                {conflicts.length > 0 ? (
                  <div className="import-bulk">
                    <button type="button" onClick={() => setDays((current) => current.map((day) => (day.status === "conflict" ? { ...day, choice: "replace", included: true } : day)))}>全部取代</button>
                    <button type="button" onClick={() => setDays((current) => current.map((day) => (day.status === "conflict" ? { ...day, choice: "keep", included: true } : day)))}>全部保留</button>
                  </div>
                ) : null}
                {cards.map((day) => (
                  <article key={day.date} className={day.status === "conflict" ? "import-day is-conflict" : "import-day"} data-testid={`import-day-${day.date}`}>
                    <label className="import-check">
                      <input
                        type="checkbox"
                        checked={day.included}
                        onChange={(event) => patchDay(day.date, (current) => ({ ...current, included: event.target.checked }))}
                      />
                      <span>{formatDay(day.date)}</span>
                      <span className={`import-badge is-${day.status}`}>{day.status === "conflict" ? "修改" : "新增"}</span>
                      {day.needsConfirm ? <span className="import-flag">請確認</span> : null}
                    </label>
                    {day.city ? <p className="import-city">{day.city}</p> : null}
                    <div className="import-compare">
                      <div>
                        <p className="import-kicker">原本</p>
                        {day.before.length === 0 ? <p className="import-muted">這天還沒排</p> : day.before.map((stop, index) => (
                          <p key={`${stop.title}-${index}`} className="import-before">{stop.time ? `${stop.time} ` : ""}{stop.title}</p>
                        ))}
                      </div>
                      <div>
                        <p className="import-kicker">整理後</p>
                        {day.stops.length === 0 ? <p className="import-muted">這天會變回還沒排</p> : null}
                        {day.stops.map((stop, index) => (
                          <div key={`${day.date}-${index}`} className="import-stop">
                            <p className="import-kicker">{stop.category}{stop.needsConfirm ? " · 請確認" : ""}</p>
                            <label className="label" htmlFor={`${day.date}-title-${index}`}>名稱</label>
                            <input id={`${day.date}-title-${index}`} className="field" maxLength={60} value={stop.title} onChange={(event) => patchStop(day.date, index, { title: event.target.value })} />
                            {stop.category !== "住宿" ? (
                              <>
                                <label className="label mt-2" htmlFor={`${day.date}-time-${index}`}>時間</label>
                                <input id={`${day.date}-time-${index}`} className="field" inputMode="numeric" placeholder="20:15" maxLength={5} value={stop.time ?? ""} onChange={(event) => patchStop(day.date, index, { time: event.target.value })} />
                              </>
                            ) : null}
                            {stop.category === "住宿" ? (
                              <>
                                <label className="label mt-2" htmlFor={`${day.date}-address-${index}`}>地址</label>
                                <input id={`${day.date}-address-${index}`} className="field" maxLength={80} value={stop.address ?? ""} onChange={(event) => patchStop(day.date, index, { address: event.target.value })} />
                              </>
                            ) : null}
                            {stop.note ? (
                              <>
                                <label className="label mt-2" htmlFor={`${day.date}-note-${index}`}>備註</label>
                                <input id={`${day.date}-note-${index}`} className="field" maxLength={80} value={stop.note} onChange={(event) => patchStop(day.date, index, { note: event.target.value })} />
                              </>
                            ) : null}
                            <button type="button" className="import-remove" onClick={() => patchDay(day.date, (current) => ({ ...current, stops: current.stops.filter((_, stopIndex) => stopIndex !== index) }))}>拿掉</button>
                          </div>
                        ))}
                      </div>
                    </div>
                    {day.status === "conflict" ? (
                      <div className="import-choices">
                        <button type="button" className={day.choice === "replace" ? "is-on" : ""} data-testid={`import-replace-${day.date}`} onClick={() => patchDay(day.date, (current) => ({ ...current, choice: "replace", included: true }))}>取代</button>
                        <button type="button" className={day.choice === "keep" ? "is-on" : ""} data-testid={`import-keep-${day.date}`} onClick={() => patchDay(day.date, (current) => ({ ...current, choice: "keep", included: true }))}>保留原本</button>
                      </div>
                    ) : null}
                  </article>
                ))}
                {same.length ? <p className="import-same">{same.map((day) => formatDay(day.date).split(" ")[0]).join("、")} 和原本一樣，不會改。</p> : null}
              </>
            ) : null}
            {notice ? <p className="import-alert" role="alert">{notice}</p> : null}
          </div>
          <div className="import-foot">
            {phase === "loading" ? (
              <button type="button" className="btn btn-line btn-block" data-testid="import-cancel" onClick={() => abortRef.current?.abort()}>取消</button>
            ) : null}
            {phase === "paste" ? (
              <>
                {days.length ? <button type="button" className="btn btn-line btn-block" onClick={() => { setNotice(null); setPhase("review"); }}>回到檢查</button> : null}
                <button type="button" className="btn btn-gold btn-block" data-testid="import-submit" disabled={text.length > IMPORT_MAX_CHARS} onClick={() => void submit()}>讓 AI 整理</button>
              </>
            ) : null}
            {phase === "review" ? (
              <>
                <button type="button" className="import-back" onClick={() => { setNotice(null); setPhase("paste"); }}>返回改文字</button>
                <button type="button" className="btn btn-gold btn-block import-apply" data-testid="import-apply" disabled={!gate.ok || pending} onClick={() => void apply()}>
                  {gate.ok ? `套用 ${gate.count} 天` : gate.reason}
                </button>
              </>
            ) : null}
          </div>
        </Modal>
      ) : null}
      {toastNode && typeof document !== "undefined" ? createPortal(toastNode, document.body) : null}
    </>
  );
}
