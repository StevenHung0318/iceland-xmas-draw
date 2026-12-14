"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { ApiError, api } from "@/lib/client";
import type { HubState } from "@/lib/hub-types";
import { IMPORT_IMAGE_LIMIT, IMPORT_IMAGE_MAX_CHARS } from "@/lib/import-images";
import {
  IMPORT_MAX_CHARS,
  UNSET_TIME,
  applyGate,
  clockKey,
  duplicateTimeKeys,
  duplicateItemCount,
  importSummary,
  isChosenTime,
  needsChosenTime,
  imageMissNote,
  orderDayStops,
  restatus,
  willWrite,
  type ImportDayView,
  type ImportStopDraft,
} from "@/lib/itinerary-import";
import { formatDay, TIME_SLOTS } from "@/lib/trip-data";
import { Modal } from "./modal";

const LOADING = ["正在讀你貼的文字", "正在對照每一天", "再一下下就好"];
const PHOTO_LOADING = ["正在看照片", "正在對照每一天", "再一下下就好"];
const PLACEHOLDER = "例如：21 晚上 8:15 到羅瓦涅米，住 Santa Claus village";

type ImportPhoto = { id: string; dataUrl: string };

async function compressPhoto(file: File): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    const heic = /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
    throw new Error(heic ? "這張照片讀不了，請改存成 JPEG" : "這張照片讀不了");
  }
  try {
    const edge = Math.max(bitmap.width, bitmap.height) || 1;
    const scale = edge > 1600 ? 1600 / edge : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("這張照片讀不了");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = 0.8;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > IMPORT_IMAGE_MAX_CHARS && quality > 0.45) {
      quality = Math.round((quality - 0.1) * 10) / 10;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (!dataUrl.startsWith("data:image/jpeg") || dataUrl.length > IMPORT_IMAGE_MAX_CHARS) {
      throw new Error("照片太大，請少傳一點");
    }
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

export function ItineraryImport({
  onHub,
  onFresh,
  open,
  onClose,
  manual,
  editing = false,
}: {
  onHub: (next: HubState) => void;
  onFresh: (dates: string[]) => void;
  open: boolean;
  onClose: () => void;
  manual: ReactNode;
  editing?: boolean;
}) {
  const [mode, setMode] = useState<"manual" | "paste">("manual");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<ImportPhoto[]>([]);
  const [missed, setMissed] = useState<number[]>([]);
  const [phase, setPhase] = useState<"paste" | "loading" | "review">("paste");
  const [days, setDays] = useState<ImportDayView[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState(false);
  const [editingItem, setEditingItem] = useState<{ date: string; index: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const wasOpen = useRef(false);
  const nearLimit = text.length >= IMPORT_MAX_CHARS * 0.8;
  const gate = applyGate(days);
  const same = days.filter((day) => day.status === "same");
  const cards = days.filter((day) => day.status !== "same");

  useEffect(() => {
    if (open && !wasOpen.current) setMode("manual");
    if (!open && phase === "loading") {
      abortRef.current?.abort();
      setPhase("paste");
      setNotice("已取消，文字還在");
    }
    wasOpen.current = open;
  }, [open, phase]);

  useEffect(() => {
    if (phase !== "loading") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setLine((current) => (current + 1) % LOADING.length), 2000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  function close() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (phase === "loading") {
      setPhase("paste");
      setNotice("已取消，文字還在");
    }
    onClose();
  }

  async function addPhotos(list: FileList | null) {
    if (!list?.length) return;
    const room = IMPORT_IMAGE_LIMIT - photos.length;
    if (room <= 0) {
      setNotice("最多 3 張照片");
      return;
    }
    const picked = Array.from(list).slice(0, room);
    if (list.length > room) setNotice("最多 3 張照片");
    else setNotice(null);
    const next: ImportPhoto[] = [];
    for (const file of picked) {
      try {
        next.push({ id: `${file.name}-${file.size}-${file.lastModified}-${next.length}`, dataUrl: await compressPhoto(file) });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "這張照片讀不了");
      }
    }
    if (next.length) setPhotos((current) => [...current, ...next].slice(0, IMPORT_IMAGE_LIMIT));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit() {
    if (!text.trim() && photos.length === 0) {
      setNotice("請先貼上行程或上傳照片");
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
      const result = await api<{ days: ImportDayView[]; missed?: number[] }>("/api/hub/itinerary", {
        method: "POST",
        body: JSON.stringify({ text, images: photos.map((photo) => photo.dataUrl) }),
        signal: controller.signal,
      });
      const blank = result.missed ?? [];
      setMissed(blank);
      setDays(result.days.map((day) => ({ ...day, stops: orderDayStops(day.stops), before: orderDayStops(day.before) })));
      if (!result.days.length) {
        setPhase("paste");
        setNotice(blank.length ? blank.map(imageMissNote).join(" ") : "沒有讀到可以排的日子。空著的日子會維持還沒排。");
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

  function rewriteStop(stop: ImportStopDraft, patch: Partial<ImportStopDraft>): ImportStopDraft {
    const next = { ...stop, ...patch };
    if ("time" in patch) {
      const time = patch.time ?? "";
      next.needsConfirm = Boolean(time) && time !== UNSET_TIME && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
    }
    return next;
  }

  function patchStop(dateKey: string, index: number, patch: Partial<ImportStopDraft>) {
    const currentDay = days.find((day) => day.date === dateKey);
    const drafted = currentDay?.stops.map((stop, stopIndex) => (stopIndex === index ? rewriteStop(stop, patch) : stop));
    const movedTo = drafted ? orderDayStops(drafted).indexOf(drafted[index]) : index;
    setDays((current) => current.map((day) => {
      if (day.date !== dateKey) return day;
      const stops = day.stops.map((stop, stopIndex) => (stopIndex === index ? rewriteStop(stop, patch) : stop));
      return restatus({ ...day, stops: orderDayStops(stops) });
    }));
    if (movedTo !== index) setEditingItem((item) => (item && item.date === dateKey && item.index === index ? { date: dateKey, index: movedTo } : item));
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
      onClose();
      setPhase("paste");
      setMode("manual");
      setText("");
      setPhotos([]);
      setMissed([]);
      setToast(true);
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : "沒寫入，行程還是原本的。");
    } finally {
      setPending(false);
    }
  }

  const toastNode = toast ? (
    <div className="toast" role="status" data-testid="import-toast">行程已更新</div>
  ) : null;

  const showTabs = !editing && (mode === "manual" || phase === "paste");
  const draft = editingItem ? days.find((day) => day.date === editingItem.date)?.stops[editingItem.index] : null;

  return (
    <>
      {open ? (
        <Modal centered title={editing ? "編輯行程" : mode === "paste" && phase === "review" ? "檢查整理結果" : "新增行程"} onClose={close} testId="stop-modal">
          {showTabs ? (
            <div className="mini-tabs mb-3" role="tablist" aria-label="新增方式">
              <button type="button" role="tab" aria-selected={mode === "manual"} className={mode === "manual" ? "is-on whitespace-normal leading-tight" : "whitespace-normal leading-tight"} onClick={() => setMode("manual")}>手動新增</button>
              <button type="button" role="tab" data-testid="import-open" aria-selected={mode === "paste"} className={mode === "paste" ? "is-on whitespace-normal leading-tight" : "whitespace-normal leading-tight"} onClick={() => setMode("paste")}>AI 新增行程</button>
            </div>
          ) : null}
          {mode === "manual" ? manual : null}
          {mode === "paste" ? (
            <>
          {phase === "loading" ? (
            <div data-testid="import-loading">
              <p className="m-0 text-sm font-bold text-[#4b5b53]">{(photos.length ? PHOTO_LOADING : LOADING)[line]}</p>
              <p className="field-hint">通常要幾秒。文字還留著。</p>
              <button type="button" className="btn btn-line btn-block mt-4" data-testid="import-cancel" onClick={() => abortRef.current?.abort()}>取消</button>
            </div>
          ) : null}
          {phase === "paste" ? (
            <>
              <p className="m-0 text-sm font-bold text-[#4b5b53]">貼上文字，或上傳行程照片。沒寫到的日子不會被填上。</p>
              <label className="label mt-3" htmlFor="import-text">行程文字</label>
              <textarea
                id="import-text"
                className="field"
                rows={7}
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
              {nearLimit ? <p className={text.length > IMPORT_MAX_CHARS ? "field-error" : "field-hint"}>{text.length} / {IMPORT_MAX_CHARS}</p> : null}
              <button type="button" className="btn btn-line btn-block import-upload" data-testid="import-upload" disabled={photos.length >= IMPORT_IMAGE_LIMIT} onClick={() => fileRef.current?.click()}>＋ 上傳圖片</button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                data-testid="import-file"
                onChange={(event) => void addPhotos(event.target.files)}
              />
              {photos.length ? (
                <div className="import-photos" data-testid="import-photos">
                  {photos.map((photo) => (
                    <div className="import-thumb" key={photo.id}>
                      <img src={photo.dataUrl} alt="" />
                      <button type="button" aria-label="拿掉照片" onClick={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))}>✕</button>
                    </div>
                  ))}
                </div>
              ) : null}
              {notice ? <p className="field-error" role="alert">{notice}</p> : null}
              {days.length ? <button type="button" className="btn btn-line btn-block mt-3" onClick={() => { setNotice(null); setPhase("review"); }}>回到檢查</button> : null}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-line" onClick={close}>取消</button>
                <button type="button" className="btn btn-ink" data-testid="import-submit" disabled={text.length > IMPORT_MAX_CHARS || (!text.trim() && photos.length === 0)} onClick={() => void submit()}>讓 AI 整理</button>
              </div>
            </>
          ) : null}
          {phase === "review" ? (
            <div className="review-sheet">
            <div className="review-scroll">
              <p className="m-0 text-sm font-extrabold text-[#13221c]" data-testid="import-summary">{importSummary(days)}</p>
              <p className="field-hint">勾選的日子會改成下面這份。沒勾的、沒寫到的日子不會動。</p>
              {missed.map((index) => <p key={index} className="field-hint" role="status" data-testid={`import-missed-${index}`}>{imageMissNote(index)}</p>)}
              {cards.map((day) => {
                const tone = dayTone(day);
                const clashes = duplicateTimeKeys(day.stops);
                return (
                <article key={day.date} className="review-day" data-testid={`import-day-${day.date}`}>
                  <div className="review-head">
                    <p className="review-date">
                      <span className="review-place">{formatDay(day.date)}{day.city ? ` · ${day.city}` : ""}</span>
                      <span className={`review-state ${tone.tone}`}>{tone.label}</span>
                    </p>
                    <input type="checkbox" className="review-check" aria-label={`寫入 ${formatDay(day.date)}`} checked={day.included} onChange={(event) => patchDay(day.date, (current) => ({ ...current, included: event.target.checked }))} />
                  </div>
                  {day.stops.map((stop, index) => {
                    const missing = needsChosenTime(stop);
                    const clash = clockKey(stop) != null && clashes.has(stop.time ?? "");
                    return (
                      <div key={`${day.date}-${stop.category}-${stop.title}-${index}`} className="review-row" data-needs-time={missing ? "" : undefined} data-time-clash={clash ? "" : undefined}>
                        <span className={`stop-tag review-tag is-${stop.category}`}>{stop.category}</span>
                        {stop.category === "住宿" ? (
                          <span className="review-time-spacer" aria-hidden="true" />
                        ) : (
                          <TimeMenu
                            title={stop.title}
                            value={stop.time}
                            missing={missing}
                            duplicate={clash}
                            onChange={(time) => patchStop(day.date, index, { time })}
                          />
                        )}
                        <button type="button" className="review-main" onClick={() => setEditingItem({ date: day.date, index })}>
                          <span className="review-title-line">
                            {stop.fresh ? <span className="review-new">新</span> : null}
                            <span className="review-title">{stop.title}</span>
                          </span>
                          {stop.address ? <span className="review-address">{stop.address}</span> : null}
                        </button>
                        <button type="button" className="review-x" aria-label="拿掉" onClick={() => patchDay(day.date, (current) => ({ ...current, stops: current.stops.filter((_, stopIndex) => stopIndex !== index) }))}>✕</button>
                      </div>
                    );
                  })}
                </article>
                );
              })}
              {same.length ? <p className="field-hint">{same.map((day) => formatDay(day.date).split(" ")[0]).join("、")} 和原本一樣，不會改。</p> : null}
              {notice ? <p className="field-error" role="alert">{notice}</p> : null}
            </div>
              <div className="review-foot" data-testid="import-foot">
                {!gate.ok && gate.reason ? <p className="field-error">{gate.reason}</p> : null}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-line" onClick={() => { setNotice(null); setPhase("paste"); }}>取消</button>
                  <button
                    type="button"
                    className={gate.ok ? "btn btn-ink" : "btn btn-ink is-blocked"}
                    data-testid="import-apply"
                    aria-disabled={!gate.ok || pending}
                    onClick={() => {
                      if (!gate.ok) {
                        document.querySelector("[data-time-clash], [data-needs-time]")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
                        return;
                      }
                      void apply();
                    }}
                  >
                    {gate.count ? `套用 ${gate.count} 天` : "套用"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
            </>
          ) : null}
        </Modal>
      ) : null}
      {draft && editingItem ? (
        <Modal centered title="修改這一項" onClose={() => setEditingItem(null)} testId="import-item">
          <label className="label" htmlFor="item-title">名稱</label>
          <input id="item-title" className="field" maxLength={60} value={draft.title} onChange={(event) => patchStop(editingItem.date, editingItem.index, { title: event.target.value })} />
          {draft.category === "住宿" ? (
            rowTime(draft) ? <p className="field-hint">入住時間 {rowTime(draft)}</p> : null
          ) : (
            <>
              <label className="label mt-3" htmlFor="item-time">時間</label>
              <select id="item-time" className="field" value={draft.time ?? ""} onChange={(event) => patchStop(editingItem.date, editingItem.index, { time: event.target.value || null })}>
                <option value="">請選時間</option>
                <option value={UNSET_TIME}>未定</option>
                {draft.time && draft.time !== UNSET_TIME && !(TIME_SLOTS as readonly string[]).includes(draft.time) ? <option value={draft.time}>{draft.time}</option> : null}
                {TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
              </select>
            </>
          )}
          <label className="label mt-3" htmlFor="item-address">地點或地址</label>
          <input id="item-address" className="field" maxLength={80} value={draft.address ?? ""} onChange={(event) => patchStop(editingItem.date, editingItem.index, { address: event.target.value })} />
          <label className="label mt-3" htmlFor="item-note">備註</label>
          <input id="item-note" className="field" maxLength={80} value={draft.note ?? ""} onChange={(event) => patchStop(editingItem.date, editingItem.index, { note: event.target.value })} />
          <button type="button" className="btn btn-ink btn-block mt-4" onClick={() => setEditingItem(null)}>完成</button>
        </Modal>
      ) : null}
      {toastNode && typeof document !== "undefined" ? createPortal(toastNode, document.body) : null}
    </>
  );
}

function TimeMenu({ title, value, missing, duplicate, onChange }: { title: string; value: string | null; missing: boolean; duplicate: boolean; onChange: (time: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    const selected = ref.current?.querySelector("[aria-selected=true]");
    selected?.scrollIntoView({ block: "center" });
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  const extra = value && value !== UNSET_TIME && !(TIME_SLOTS as readonly string[]).includes(value) ? [value] : [];
  const options = ["", UNSET_TIME, ...extra, ...TIME_SLOTS];
  const label = !value ? "請選時間" : value === UNSET_TIME ? "未定" : value;
  return (
    <div className="review-pick" ref={ref}>
      <button type="button" className={["review-time", missing ? "is-missing" : "", duplicate ? "is-duplicate" : ""].filter(Boolean).join(" ")} aria-label={`時間 ${title}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <span className="review-time-label">{label}</span>
        <span className="review-chevron" aria-hidden="true">▾</span>
      </button>
      {open ? (
        <ul className="review-time-menu" role="listbox" aria-label={`時間 ${title}`}>
          {options.map((option) => (
            <li key={option || "empty"}>
              <button type="button" role="option" aria-selected={(value ?? "") === option} onClick={() => { onChange(option || null); setOpen(false); }}>
                {option === "" ? "請選時間" : option === UNSET_TIME ? "未定" : option}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function rowTime(stop: ImportStopDraft): string {
  if (stop.category === "住宿") {
    if (stop.time && stop.time !== UNSET_TIME && isChosenTime(stop.time)) return stop.time;
    return "";
  }
  if (!isChosenTime(stop.time)) return "";
  return stop.time === UNSET_TIME ? "未定" : stop.time ?? "";
}

function dayTone(day: ImportDayView): { label: string; tone: string } {
  const duplicates = duplicateItemCount(day.stops);
  if (duplicates) return { label: `有 ${duplicates} 筆時間重複`, tone: "is-wait" };
  if (day.status === "conflict") return { label: "修改", tone: "is-edit" };
  return { label: "新增", tone: "is-add" };
}
