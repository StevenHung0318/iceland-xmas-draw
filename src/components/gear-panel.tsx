"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/client";
import { claimActionLabel, GEAR_CATEGORIES, gearTargetFloor, gearTargetFloorMessage, numericDraft, PACK_CATEGORIES, parseQtyDraft, type GearCategory, type PackCategory } from "@/lib/gear";
import type { HubState, PublicGearItem } from "@/lib/hub-types";
import { Modal } from "./modal";

import { saveHub } from "./use-hub";

type GearFilter = "all" | "short" | "mine";
type Run = (path: string, body: unknown, method?: string) => Promise<boolean>;

export function GearPanel({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [mode, setMode] = useState<"shared" | "personal">("shared");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(path: string, body: unknown, method = "POST") {
    setPending(true);
    setError(null);
    try {
      onHub(await saveHub(path, body, method));
      return true;
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-4" data-testid="hub-gear">
      <div className="mode-switch is-sub" role="tablist" aria-label="行李">
        <button type="button" role="tab" aria-selected={mode === "shared"} className={mode === "shared" ? "is-on" : undefined} onClick={() => setMode("shared")}>
          公用物品
        </button>
        <button type="button" role="tab" aria-selected={mode === "personal"} className={mode === "personal" ? "is-on" : undefined} data-testid="mode-personal" onClick={() => setMode("personal")}>
          私人行李
        </button>
      </div>
      {error ? <p className="mt-3 text-sm text-[#ffd0c8]" role="alert">{error}</p> : null}
      {mode === "shared" ? <SharedGear hub={hub} pending={pending} onRun={run} /> : <PersonalGear hub={hub} pending={pending} onRun={run} />}
    </section>
  );
}

function SharedGear({ hub, pending, onRun }: { hub: HubState; pending: boolean; onRun: Run }) {
  const [filter, setFilter] = useState<GearFilter>("all");
  const [adding, setAdding] = useState(false);
  const summary = hub.gearSummary;
  const visible = hub.gear.filter((item) => {
    if (filter === "short") return item.status !== "full";
    if (filter === "mine") return item.mine !== null;
    return true;
  });

  // Host-only: items synced from chat carry the bringer in their note
  // (e.g. "Alice帶"). Record those claims for the bringer in one tap.
  const NOTE_BRINGERS: Record<string, string> = { Alice: "Alice", 黃鈺婷: "Una", Jennn: "Jen", Sun: "S" };
  const assignable = hub.gear.filter((item) => {
    if (item.claimedQty > 0 || !item.note) return false;
    const bringer = Object.keys(NOTE_BRINGERS).find((name) => item.note?.startsWith(name));
    return bringer !== undefined && hub.people.some((person) => person.nickname === NOTE_BRINGERS[bringer]);
  });

  async function assignAll() {
    for (const item of assignable) {
      const bringer = Object.keys(NOTE_BRINGERS).find((name) => item.note?.startsWith(name));
      if (!bringer) continue;
      const ok = await onRun("/api/hub/gear", { op: "assign", id: item.id, nickname: NOTE_BRINGERS[bringer], qty: item.targetQty });
      if (!ok) return;
    }
  }

  // Host-only departure checklist top-up (researched 2026-12-18 from
  // Finland/Iceland winter travellers): adds only what's missing.
  const MISSING_GEAR = [
    { name: "簡易冰爪", category: "保暖＆衣物", targetQty: 5, unit: "雙", note: "結冰路面防滑，一人一雙" },
    { name: "多孔充電器", category: "電子＆充電", targetQty: 1, unit: "個", note: "住宿插座少" },
    { name: "手機防水袋", category: "電子＆充電", targetQty: 2, unit: "個", note: "瀑布、溫泉用" },
    { name: "防水收納袋", category: "其他", targetQty: 2, unit: "個", note: "裝濕衣物、泳衣" },
    { name: "夾鏈袋", category: "飲食＆生活", targetQty: 1, unit: "包", note: "分裝、防水" },
    { name: "垃圾袋", category: "飲食＆生活", targetQty: 1, unit: "包", note: "車上、濕衣物" },
    { name: "退燒藥", category: "藥品＆應急", targetQty: 1, unit: "盒", note: "" },
    { name: "暈車藥", category: "藥品＆應急", targetQty: 1, unit: "盒", note: "長途自駕" },
    { name: "OK繃水泡貼", category: "藥品＆應急", targetQty: 1, unit: "包", note: "" },
  ] as const;
  const MISSING_PACKING = [
    ["美麗諾發熱衣褲2套", "洋蔥保暖穿搭"], ["刷毛或輕羽絨中層", "洋蔥保暖穿搭"],
    ["防水防風硬殼外套", "洋蔥保暖穿搭"], ["防水長褲或雪褲", "洋蔥保暖穿搭"],
    ["羊毛襪3到4雙", "洋蔥保暖穿搭"], ["毛帽脖圍", "洋蔥保暖穿搭"],
    ["防水觸控手套加薄內手套", "洋蔥保暖穿搭"], ["防水登山靴", "洋蔥保暖穿搭"],
    ["日常長褲2條", "洋蔥保暖穿搭"], ["內衣褲睡衣", "洋蔥保暖穿搭"], ["室內拖鞋", "洋蔥保暖穿搭"],
    ["簡易冰爪", "雪地與極光裝備"], ["墨鏡", "雪地與極光裝備"], ["泳衣快乾毛巾", "雪地與極光裝備"],
    ["暖暖包手腳底", "雪地與極光裝備"], ["保溫瓶水壺", "雪地與極光裝備"], ["聖誕帽", "雪地與極光裝備"],
    ["護照", "證件與金融"], ["信用卡2張開通PIN", "證件與金融"], ["歐元現金分攤", "證件與金融"],
    ["旅平險保單確認", "證件與金融"], ["eSIM安裝開通", "證件與金融"], ["訂房機票離線存檔", "證件與金融"],
    ["牙刷牙膏洗面乳", "個人用品"], ["保濕乳液防曬", "個人用品"], ["刮鬍刀", "個人用品"],
    ["眼鏡隱形眼鏡藥水", "個人用品"], ["個人藥品", "個人用品"], ["耳塞眼罩頸枕", "個人用品"],
    ["行動電源充電線", "個人用品"], ["歐規轉接頭", "個人用品"], ["髒衣袋液體夾鏈袋", "個人用品"],
    ["交換禮物", "個人用品"],
    ["多孔充電器", "個人用品"], ["手機防水袋", "雪地與極光裝備"], ["防水收納袋", "個人用品"],
    ["夾鏈袋", "個人用品"], ["垃圾袋", "個人用品"], ["退燒藥", "個人用品"],
  ] as const;
  const missingGear = MISSING_GEAR.filter((item) => !hub.gear.some((entry) => entry.name === item.name));
  const missingPacking = MISSING_PACKING.filter(([title]) => !hub.packing.some((entry) => entry.title === title));

  async function topUpChecklist() {
    // Private packing only; shared-gear suggestions need host confirmation.
    for (const [title, category] of missingPacking) {
      const ok = await onRun("/api/hub/packing", { op: "add", title, category });
      if (!ok) return;
    }
  }

  return (
    <div className="gear-stack mt-3 grid gap-3">
      <button type="button" className="btn btn-gold btn-compact btn-block" onClick={() => setAdding(true)}>＋ 新增公用物品</button>
      {hub.me.isHost && assignable.length > 0 ? (
        <button type="button" className="btn btn-line btn-compact btn-block" disabled={pending} onClick={() => void assignAll()}>
          依備註代認領 {assignable.length} 項
        </button>
      ) : null}
      {hub.me.isHost && hub.gear.some((item) => item.claimedQty > 0 && item.note && /^(Alice|黃鈺婷|Jennn|Sun)(帶|訂|保管|代買)/.test(item.note)) ? (
        <button type="button" className="btn btn-line btn-compact btn-block" disabled={pending} onClick={() => void onRun("/api/hub/gear", { op: "clean-notes" })}>
          清理代認領備註
        </button>
      ) : null}
      {hub.me.isHost && missingPacking.length > 0 ? (
        <button type="button" className="btn btn-line btn-compact btn-block" disabled={pending} onClick={() => void topUpChecklist()}>
          補齊我的私人清單（{missingPacking.length} 項）
        </button>
      ) : null}
      <div className="filter-row" role="tablist" aria-label="行李篩選">
        <FilterButton on={filter === "all"} onClick={() => setFilter("all")}>全部 {summary.total}</FilterButton>
        <FilterButton on={filter === "short"} onClick={() => setFilter("short")}>還缺 {summary.short}</FilterButton>
        <FilterButton on={filter === "mine"} onClick={() => setFilter("mine")}>我的 {summary.mine}</FilterButton>
      </div>
      {summary.total === 0 ? (
        <p className="hub-card px-4 py-5 text-sm font-bold text-[#4b5b53]">還沒有項目，點「新增」開始準備行李</p>
      ) : visible.length === 0 ? (
        <p className="hub-card px-4 py-5 text-sm font-bold text-[#4b5b53]">沒有符合的項目</p>
      ) : null}
      {GEAR_CATEGORIES.map((category) => {
        const items = visible.filter((item) => item.category === category);
        if (items.length === 0) return null;
        const ready = items.filter((item) => item.status === "full").length;
        return (
          <section key={category} className="hub-card gear-bucket">
            <header className="gear-bucket-head">
              <h3>{category}</h3>
              <span>{ready}/{items.length}</span>
            </header>
            <ul>
              {items.map((item) => (
                <GearRow key={item.id} item={item} pending={pending} onRun={onRun} />
              ))}
            </ul>
          </section>
        );
      })}
      {adding ? <ProposeForm pending={pending} onRun={onRun} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function FilterButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={on ? "filter-pill is-on" : "filter-pill"} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

function GearRow({
  item,
  pending,
  onRun,
}: {
  item: PublicGearItem;
  pending: boolean;
  onRun: Run;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const [editing, setEditing] = useState(false);
  const unit = item.unit?.trim() || "個";
  const names = item.claims.map((claim) => (claim.qty > 1 ? `${claim.nickname}×${claim.qty}` : claim.nickname)).join("、");
  const statusLabel = item.status === "full" ? "已備齊" : item.badge;
  const statusTone = item.status === "full" ? "is-ready" : "is-short";
  const label = claimActionLabel(item.mine?.qty ?? null, item.targetQty);
  const singleClaim = item.mine?.qty === 1 && item.targetQty === 1;
  const canClaim = item.mine !== null || item.maxMine > 0;

  async function claim() {
    if (!item.mine) {
      await onRun("/api/hub/gear", { op: "claim", id: item.id, qty: 1 });
      return;
    }
    if (singleClaim) {
      await onRun("/api/hub/gear", { op: "claim", id: item.id, qty: 0 });
      return;
    }
    setAdjusting(true);
  }

  return (
    <li className="gear-row">
      <div className="gear-row-copy">
        <h4 className="gear-row-name">{item.name}</h4>
        <p className="gear-row-meta">
          <span className={`gear-status ${statusTone}`}>{item.claimedQty}/{item.targetQty} {unit} · {statusLabel}</span>
          {names ? <span>{` · ${names}`}</span> : null}
          {item.note ? <span>{` · ${item.note}`}</span> : null}
        </p>
      </div>
      <div className="gear-row-side">
        {canClaim ? (
          <button type="button" className={item.mine ? "gear-claim is-mine" : "gear-claim"} disabled={pending} onClick={() => void claim()}>
            {label}
          </button>
        ) : null}
        <RowMenu
          pending={pending}
          packed={item.mine?.packed}
          onPacked={item.mine ? (packed) => void onRun("/api/hub/gear", { op: "packed", id: item.id, packed }) : undefined}
          onUnclaim={item.mine && !singleClaim ? () => void onRun("/api/hub/gear", { op: "claim", id: item.id, qty: 0 }) : undefined}
          onEdit={() => setEditing(true)}
          onDelete={item.canDelete ? () => void onRun("/api/hub/gear", { id: item.id }, "DELETE") : undefined}
        />
      </div>
      {editing ? <ProposeForm item={item} pending={pending} onRun={onRun} onClose={() => setEditing(false)} /> : null}
      {adjusting && item.mine ? (
        <ClaimSheet
          item={item}
          pending={pending}
          onRun={onRun}
          onClose={() => setAdjusting(false)}
        />
      ) : null}
    </li>
  );
}

function ClaimSheet({
  item,
  pending,
  onRun,
  onClose,
}: {
  item: PublicGearItem;
  pending: boolean;
  onRun: Run;
  onClose: () => void;
}) {
  const [text, setText] = useState(String(item.mine?.qty ?? 1));
  const [qtyError, setQtyError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseQtyDraft(text);
    if (parsed === null) {
      setQtyError("請輸入至少 1");
      return;
    }
    const qty = Math.min(parsed, Math.max(1, item.maxMine));
    const ok = await onRun("/api/hub/gear", { op: "claim", id: item.id, qty });
    if (ok) onClose();
  }

  return (
    <Modal title="我帶幾個" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <QtyField id="claim-qty" label="數量" value={text} error={qtyError} onChange={(value) => { setText(value); setQtyError(null); }} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn btn-line"
            disabled={pending}
            onClick={() => void onRun("/api/hub/gear", { op: "claim", id: item.id, qty: 0 }).then((ok) => { if (ok) onClose(); })}
          >
            取消
          </button>
          <button type="submit" className="btn btn-ink" disabled={pending} onPointerDown={(event) => event.preventDefault()}>
            {pending ? "…" : "更新"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ProposeForm({
  item,
  pending,
  onRun,
  onClose,
}: {
  item?: PublicGearItem;
  pending: boolean;
  onRun: Run;
  onClose: () => void;
}) {
  const floor = item ? gearTargetFloor(item.claims.map((claim) => ({ qty: claim.qty }))) : 1;
  const claimed = item?.claimedQty ?? 0;
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<GearCategory>(item?.category ?? "電子＆充電");
  const [targetQty, setTargetQty] = useState(String(item?.targetQty ?? 1));
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [note, setNote] = useState(item?.note ?? "");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const qty = parseQtyDraft(targetQty, 1, 9999);
    if (qty === null) {
      setQtyError("請輸入至少 1");
      return;
    }
    if (qty < floor) {
      setQtyError(gearTargetFloorMessage(claimed));
      return;
    }
    const ok = item
      ? await onRun("/api/hub/gear", { op: "edit", id: item.id, name, category, targetQty: qty, unit })
      : await onRun("/api/hub/gear", { op: "add", name, category, targetQty: qty, unit, note });
    if (ok) onClose();
  }

  return (
    <Modal title={item ? "編輯公用物品" : "新增公用物品"} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <label className="label" htmlFor="gear-name">名稱</label>
        <input id="gear-name" className="field" maxLength={24} value={name} onChange={(event) => setName(event.target.value)} required />
        <p className="label mt-3">分類</p>
        <div className="choice-row">
          {GEAR_CATEGORIES.map((item) => (
            <button key={item} type="button" className={category === item ? "choice is-on" : "choice"} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
        <QtyField
          id="gear-qty"
          label="目標數量"
          value={targetQty}
          error={qtyError}
          restore={String(floor)}
          onChange={(value) => {
            setTargetQty(value);
            setQtyError(null);
          }}
        />
        {claimed > 0 ? <p className="field-hint">{gearTargetFloorMessage(claimed)}</p> : null}
        <label className="label mt-3" htmlFor="gear-unit">單位（可空白）</label>
        <input id="gear-unit" className="field" maxLength={8} placeholder="個" value={unit} onChange={(event) => setUnit(event.target.value)} />
        <label className="label mt-3" htmlFor="gear-note">備註（可空白）</label>
        <input id="gear-note" className="field" maxLength={40} placeholder="三孔多孔佳" value={note} disabled={Boolean(item)} onChange={(event) => setNote(event.target.value)} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-line" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-ink" disabled={pending} onPointerDown={(event) => event.preventDefault()}>
            {pending ? "…" : item ? "儲存" : "加入"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function QtyField({
  id,
  label,
  value,
  error,
  restore = "1",
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error: string | null;
  restore?: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <label className="label mt-3" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="field"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(numericDraft(event.target.value))}
        onBlur={() => {
          if (value === "") onChange(restore);
        }}
      />
      {error ? <p id={`${id}-error`} className="field-error" role="alert">請輸入至少 1</p> : null}
    </>
  );
}

function PersonalGear({ hub, pending, onRun }: { hub: HubState; pending: boolean; onRun: Run }) {
  return (
    <div className="gear-stack mt-3 grid gap-3">
      <AddPersonal pending={pending} onRun={onRun} />
      <p className="m-0 text-sm font-bold text-[#e7c87e]">只有你看得到</p>
      <section className="hub-card gear-bucket">
        <header className="gear-bucket-head">
          <h3>你要帶的公用物品</h3>
          <span>{hub.syncedGear.filter((item) => item.packed).length}/{hub.syncedGear.length}</span>
        </header>
        {hub.syncedGear.length === 0 ? (
          <p className="px-4 py-4 text-sm font-bold text-[#4b5b53]">還沒認領</p>
        ) : (
          <ul>
            {hub.syncedGear.map((item) => (
              <li key={item.id} className={item.packed ? "gear-row is-done" : "gear-row"}>
                <label className="gear-pack">
                  <input
                    type="checkbox"
                    checked={item.packed}
                    disabled={pending}
                    onChange={(event) => void onRun("/api/hub/gear", { op: "packed", id: item.id, packed: event.target.checked })}
                  />
                  <span className="gear-row-copy">
                    <span className="gear-row-name">{item.name}</span>
                    <span className="gear-row-meta">×{item.qty} {item.unit?.trim() || "個"}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
      {hub.packing.length === 0 ? <p className="hub-card px-4 py-5 text-sm font-bold text-[#4b5b53]">還沒有項目，點「新增」開始準備行李</p> : null}
      {PACK_CATEGORIES.map((category) => {
        const items = hub.packing.filter((item) => item.category === category);
        if (items.length === 0) return null;
        const done = items.filter((item) => item.checked).length;
        return (
          <section key={category} className="hub-card gear-bucket">
            <header className="gear-bucket-head">
              <h3>{category}</h3>
              <span>{done}/{items.length}</span>
            </header>
            <ul>
              {items.map((item) => (
                <li key={item.id} className={item.checked ? "gear-row is-done" : "gear-row"}>
                  <label className="gear-pack">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={pending}
                      onChange={(event) => void onRun("/api/hub/packing", { op: "toggle", id: item.id, checked: event.target.checked })}
                    />
                    <span className="gear-row-name">{item.title}</span>
                  </label>
                  <RowMenu pending={pending} onDelete={() => void onRun("/api/hub/packing", { id: item.id }, "DELETE")} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function AddPersonal({ pending, onRun }: { pending: boolean; onRun: Run }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PackCategory>("個人用品");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await onRun("/api/hub/packing", { op: "add", title, category });
    if (!ok) return;
    setTitle("");
    setOpen(false);
  }

  return (
    <>
      <button type="button" className="btn btn-gold btn-compact btn-block" onClick={() => setOpen(true)}>
        ＋ 新增個人物品
      </button>
      {open ? (
        <Modal title="新增個人物品" onClose={() => setOpen(false)}>
          <form onSubmit={(event) => void submit(event)}>
            <label className="label" htmlFor="pack-title">物品</label>
            <input id="pack-title" className="field" maxLength={24} value={title} onChange={(event) => setTitle(event.target.value)} required />
            <p className="label mt-3">分類</p>
            <div className="choice-row">
              {PACK_CATEGORIES.map((item) => (
                <button key={item} type="button" className={category === item ? "choice is-on" : "choice"} onClick={() => setCategory(item)}>
                  {item}
                </button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>取消</button>
              <button className="btn btn-ink" type="submit" disabled={pending}>{pending ? "…" : "加入"}</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function RowMenu({
  pending,
  packed,
  onPacked,
  onUnclaim,
  onEdit,
  onDelete,
}: {
  pending: boolean;
  packed?: boolean;
  onPacked?: (packed: boolean) => void;
  onUnclaim?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        setOpen(false);
        setConfirm(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setConfirm(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!onPacked && !onUnclaim && !onEdit && !onDelete) return null;

  return (
    <div className="gear-menu-wrap" ref={ref}>
      <button
        type="button"
        className="gear-more"
        aria-label="更多"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setConfirm(false);
          setOpen((value) => !value);
        }}
      >
        ⋯
      </button>
      {open ? (
        <div className="gear-menu" role="menu">
          {confirm ? (
            <div className="gear-menu-confirm">
              <p>確定刪除？</p>
              <button type="button" className="gear-menu-item" onClick={() => setConfirm(false)}>取消</button>
              <button type="button" className="gear-menu-item is-danger" disabled={pending} onClick={() => onDelete?.()}>刪除</button>
            </div>
          ) : (
            <>
              {onPacked ? (
                <button type="button" role="menuitem" className="gear-menu-item" disabled={pending} onClick={() => onPacked(!packed)}>
                  {packed ? "改回未打包" : "標成已打包"}
                </button>
              ) : null}
              {onUnclaim ? (
                <button type="button" role="menuitem" className="gear-menu-item" disabled={pending} onClick={onUnclaim}>取消</button>
              ) : null}
              {onEdit ? (
                <button type="button" role="menuitem" className="gear-menu-item" disabled={pending} onClick={() => { setOpen(false); onEdit(); }}>編輯</button>
              ) : null}
              {onDelete ? (
                <button type="button" role="menuitem" className="gear-menu-item is-danger" onClick={() => setConfirm(true)}>刪除</button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
