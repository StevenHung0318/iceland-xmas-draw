"use client";

import { useState } from "react";

import { ApiError } from "@/lib/client";
import { GEAR_CATEGORIES, PACK_CATEGORIES, unifiedPackingProgress, type GearCategory, type PackCategory } from "@/lib/gear";
import type { HubState, PublicGearItem, PublicPerson } from "@/lib/hub-types";
import { Avatar } from "./avatar";
import { Modal } from "./modal";

import { saveHub } from "./use-hub";

type GearFilter = "all" | "short" | "mine";

export function GearPanel({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [mode, setMode] = useState<"shared" | "personal">("shared");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(path: string, body: unknown, method = "POST") {
    setPending(true);
    setError(null);
    try {
      onHub(await saveHub(path, body, method));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-4" data-testid="hub-gear">
      <div className="mode-switch" role="tablist" aria-label="裝備">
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

function SharedGear({
  hub,
  pending,
  onRun,
}: {
  hub: HubState;
  pending: boolean;
  onRun: (path: string, body: unknown, method?: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState<GearFilter>("all");
  const [adding, setAdding] = useState(false);
  const summary = hub.gearSummary;
  const width = summary.total === 0 ? 0 : Math.round((summary.ready / summary.total) * 100);
  const visible = hub.gear.filter((item) => {
    if (filter === "short") return item.status !== "full";
    if (filter === "mine") return item.mine !== null;
    return true;
  });

  return (
    <div className="mt-4 grid gap-4">
      <section className="hub-card p-4">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">已湊齊</p>
        <p className="gear-score">{summary.ready}<span>/{summary.total}</span></p>
        <div className="pack-track mt-2" role="progressbar" aria-valuenow={summary.ready} aria-valuemin={0} aria-valuemax={summary.total} aria-label="公用物品進度">
          <span style={{ width: `${width}%` }} />
        </div>
        <p className="mt-2 text-sm font-bold text-[#13221c]">{summary.short === 0 ? "都齊了" : `還缺 ${summary.short} 項`}</p>
      </section>
      <button type="button" className="btn btn-gold btn-block" onClick={() => setAdding(true)}>＋ 新增公用物品</button>
      <div className="filter-row" role="tablist" aria-label="裝備篩選">
        <FilterButton on={filter === "all"} onClick={() => setFilter("all")}>全部 {summary.total}</FilterButton>
        <FilterButton on={filter === "short"} onClick={() => setFilter("short")}>還缺 {summary.short}</FilterButton>
        <FilterButton on={filter === "mine"} onClick={() => setFilter("mine")}>我的 {summary.mine}</FilterButton>
      </div>
      {visible.length === 0 ? <p className="hub-card px-4 py-5 text-sm font-bold text-[#4b5b53]">沒有符合的項目</p> : null}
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
                <li key={item.id}>
                  <GearCard item={item} people={hub.people} pending={pending} onRun={onRun} />
                </li>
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

function GearCard({
  item,
  people,
  pending,
  onRun,
}: {
  item: PublicGearItem;
  people: PublicPerson[];
  pending: boolean;
  onRun: (path: string, body: unknown, method?: string) => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const unit = item.unit ? ` ${item.unit}` : "";
  const tone = item.status === "empty" ? "badge-miss" : item.status === "short" ? "badge-short" : "badge-ready";

  return (
    <article className="gear-item">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="m-0 text-base font-bold leading-snug text-[#13221c]">{item.name}</h4>
          <p className="mt-1 text-sm font-bold text-[#4b5b53]">{item.claimedQty}/{item.targetQty}{unit}</p>
        </div>
        <span className={tone}>{item.badge}</span>
      </div>
      {item.note ? <p className="mt-2 text-sm text-[#4b5b53]">{item.note}</p> : null}
      {item.claims.length > 0 ? (
        <ul className="chip-row">
          {item.claims.map((claim) => (
            <li key={claim.nickname} className={claim.packed ? "gear-chip is-packed" : "gear-chip"}>
              <Avatar person={people.find((person) => person.nickname === claim.nickname)} name={claim.nickname} size={18} />
              {claim.nickname} ×{claim.qty}
              {claim.packed ? " ✓" : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3">
        {item.mine ? (
          <div className="flex flex-wrap items-center gap-3">
            <QtyStepper
              key={item.mine.qty}
              qty={item.mine.qty}
              max={item.maxMine}
              pending={pending}
              onQty={(qty) => void onRun("/api/hub/gear", { op: "claim", id: item.id, qty })}
            />
            <label className="pack-check">
              <input
                type="checkbox"
                checked={item.mine.packed}
                disabled={pending}
                onChange={(event) => void onRun("/api/hub/gear", { op: "packed", id: item.id, packed: event.target.checked })}
              />
              已打包
            </label>
          </div>
        ) : item.maxMine > 0 ? (
          <button type="button" className="btn btn-ink" disabled={pending} onClick={() => void onRun("/api/hub/gear", { op: "claim", id: item.id, qty: 1 })}>
            我來帶
          </button>
        ) : (
          <p className="text-sm font-bold text-[#14532d]">已湊齊</p>
        )}
      </div>
      {item.canDelete ? (
        <div className="mt-1">
          {confirm ? (
            <button type="button" className="text-btn" disabled={pending} onClick={() => void onRun("/api/hub/gear", { id: item.id }, "DELETE")}>
              確定刪除
            </button>
          ) : (
            <button type="button" className="text-btn" onClick={() => setConfirm(true)}>刪除</button>
          )}
        </div>
      ) : null}
    </article>
  );
}

function QtyStepper({
  qty,
  max,
  pending,
  onQty,
}: {
  qty: number;
  max: number;
  pending: boolean;
  onQty: (qty: number) => void;
}) {
  const [text, setText] = useState(String(qty));
  return (
    <div className="stepper">
      <button type="button" aria-label="減少" disabled={pending || qty <= 0} onClick={() => onQty(qty - 1)}>−</button>
      <input
        aria-label="我帶的數量"
        inputMode="numeric"
        value={text}
        onChange={(event) => setText(event.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={() => {
          const next = Number(text);
          if (Number.isInteger(next) && next !== qty) onQty(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <button type="button" aria-label="增加" disabled={pending || qty >= max} onClick={() => onQty(qty + 1)}>+</button>
    </div>
  );
}

function ProposeForm({
  pending,
  onRun,
  onClose,
}: {
  pending: boolean;
  onRun: (path: string, body: unknown) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GearCategory>("電子＆充電");
  const [targetQty, setTargetQty] = useState(1);
  const [unit, setUnit] = useState("");
  const [note, setNote] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onRun("/api/hub/gear", { op: "add", name, category, targetQty, unit, note });
    onClose();
  }

  return (
    <Modal title="新增公用物品" onClose={onClose}>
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
        <label className="label mt-3" htmlFor="gear-qty">目標數量</label>
        <input id="gear-qty" className="field" inputMode="numeric" value={targetQty} onChange={(event) => setTargetQty(Number(event.target.value.replace(/\D/g, "")) || 1)} />
        <label className="label mt-3" htmlFor="gear-unit">單位（可空白）</label>
        <input id="gear-unit" className="field" maxLength={8} placeholder="個" value={unit} onChange={(event) => setUnit(event.target.value)} />
        <label className="label mt-3" htmlFor="gear-note">備註（可空白）</label>
        <input id="gear-note" className="field" maxLength={40} placeholder="三孔多孔佳" value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-line" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-ink" disabled={pending}>{pending ? "…" : "加入"}</button>
        </div>
      </form>
    </Modal>
  );
}

function PersonalGear({
  hub,
  pending,
  onRun,
}: {
  hub: HubState;
  pending: boolean;
  onRun: (path: string, body: unknown, method?: string) => Promise<void>;
}) {
  const progress = unifiedPackingProgress(hub.syncedGear, hub.packing);
  const width = progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);

  return (
    <div className="mt-4 grid gap-4">
      <section className="hub-card p-4">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">只有你看得到</p>
        <p className="gear-score">{progress.done}<span>/{progress.total}</span></p>
        <div className="pack-track mt-2" role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total} aria-label="行李進度">
          <span style={{ width: `${width}%` }} />
        </div>
      </section>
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
              <li key={item.id} className={item.packed ? "gear-check is-done" : "gear-check"}>
                <label>
                  <input
                    type="checkbox"
                    checked={item.packed}
                    disabled={pending}
                    onChange={(event) => void onRun("/api/hub/gear", { op: "packed", id: item.id, packed: event.target.checked })}
                  />
                  <span>{item.name}</span>
                  <strong>×{item.qty}{item.unit ? ` ${item.unit}` : ""}</strong>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
      {PACK_CATEGORIES.map((category) => {
        const items = hub.packing.filter((item) => item.category === category);
        const done = items.filter((item) => item.checked).length;
        return (
          <section key={category} className="hub-card gear-bucket">
            <header className="gear-bucket-head">
              <h3>{category}</h3>
              <span>{done}/{items.length}</span>
            </header>
            <ul>
              {items.map((item) => (
                <li key={item.id} className={item.checked ? "gear-check is-done" : "gear-check"}>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={pending}
                      onChange={(event) => void onRun("/api/hub/packing", { op: "toggle", id: item.id, checked: event.target.checked })}
                    />
                    <span>{item.title}</span>
                  </label>
                  <button type="button" className="text-btn" disabled={pending} onClick={() => void onRun("/api/hub/packing", { id: item.id }, "DELETE")}>
                    刪除
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <AddPersonal pending={pending} onRun={onRun} />
    </div>
  );
}

function AddPersonal({
  pending,
  onRun,
}: {
  pending: boolean;
  onRun: (path: string, body: unknown) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PackCategory>("個人用品");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onRun("/api/hub/packing", { op: "add", title, category });
    setTitle("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-gold btn-block" onClick={() => setOpen(true)}>
        ＋ 新增個人物品
      </button>
    );
  }

  return (
    <form className="hub-card p-4" onSubmit={(event) => void submit(event)}>
      <label className="label" htmlFor="pack-title">物品</label>
      <input id="pack-title" className="field" maxLength={24} value={title} onChange={(event) => setTitle(event.target.value)} required />
      <div className="choice-row mt-3">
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
  );
}
