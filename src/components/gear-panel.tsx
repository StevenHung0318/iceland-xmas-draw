"use client";

import { useState } from "react";

import { ApiError } from "@/lib/client";
import { GEAR_CATEGORIES, PACK_CATEGORIES, unifiedPackingProgress, type GearCategory, type PackCategory } from "@/lib/gear";
import type { HubState, PublicGearItem, PublicPerson } from "@/lib/hub-types";
import { Avatar } from "./avatar";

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
  const summary = hub.gearSummary;
  const visible = hub.gear.filter((item) => {
    if (filter === "short") return item.status !== "full";
    if (filter === "mine") return item.mine !== null;
    return true;
  });

  return (
    <div className="mt-4">
      <ProposeForm pending={pending} onRun={onRun} />
      <div className="filter-row mt-3" role="tablist" aria-label="裝備篩選">
        <FilterButton on={filter === "all"} onClick={() => setFilter("all")}>全部 {summary.total}</FilterButton>
        <FilterButton on={filter === "short"} onClick={() => setFilter("short")}>缺人認領 {summary.short}</FilterButton>
        <FilterButton on={filter === "mine"} onClick={() => setFilter("mine")}>我認領的 {summary.mine}</FilterButton>
      </div>
      {visible.length === 0 ? <p className="hub-card mt-3 px-4 py-5 text-sm text-[#4b5b53]">沒有符合的項目</p> : null}
      {GEAR_CATEGORIES.map((category) => {
        const items = visible.filter((item) => item.category === category);
        if (items.length === 0) return null;
        return (
          <section key={category} className="mt-4">
            <h3 className="gear-group">{category}</h3>
            <div className="mt-2 grid gap-3">
              {items.map((item) => (
                <GearCard key={item.id} item={item} people={hub.people} pending={pending} onRun={onRun} />
              ))}
            </div>
          </section>
        );
      })}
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
    <article className="hub-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h4 className="m-0 text-base font-bold leading-snug text-[#13221c]">{item.name}</h4>
        <span className={tone}>{item.badge}</span>
      </div>
      {item.note ? <p className="mt-1 text-sm text-[#4b5b53]">{item.note}</p> : null}
      <p className="mt-2 text-sm font-semibold text-[#13221c]">
        目標 {item.targetQty}{unit} · 已認領 {item.claimedQty}
      </p>
      {item.proposer ? <p className="mt-1 text-xs font-semibold text-[#4b5b53]">{item.proposer} 提案</p> : null}
      {item.claims.length > 0 ? (
        <ul className="chip-row">
          {item.claims.map((claim) => (
            <li key={claim.nickname} className={claim.packed ? "gear-chip is-packed" : "gear-chip"}>
              <Avatar person={people.find((person) => person.nickname === claim.nickname)} name={claim.nickname} size={18} />
              {claim.nickname} ×{claim.qty}
              {claim.packed ? " ✓已打包" : ""}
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
          <p className="text-sm font-semibold text-[#14532d]">人數已夠，先別再多帶</p>
        )}
      </div>
      {item.canDelete ? (
        <div className="mt-2">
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
}: {
  pending: boolean;
  onRun: (path: string, body: unknown) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GearCategory>("充電＆轉接");
  const [targetQty, setTargetQty] = useState(1);
  const [unit, setUnit] = useState("");
  const [note, setNote] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await onRun("/api/hub/gear", { op: "add", name, category, targetQty, unit, note });
    setName("");
    setNote("");
    setUnit("");
    setTargetQty(1);
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-gold btn-block mt-4" onClick={() => setOpen(true)}>
        ＋ 新增公用物品
      </button>
    );
  }

  return (
    <form className="hub-card mt-4 p-4" onSubmit={(event) => void submit(event)}>
      <h3 className="m-0 font-serif text-lg text-[#13221c]">新增公用物品</h3>
      <label className="label mt-3" htmlFor="gear-name">名稱</label>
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
        <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>取消</button>
        <button type="submit" className="btn btn-ink" disabled={pending}>{pending ? "…" : "加入"}</button>
      </div>
    </form>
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
    <div className="mt-4">
      <p className="privacy-note">🔒 只有你自己看得到；願意分享給大家用的請加到「公用物品」</p>
      <p className="pack-line">已打包 {progress.done} / {progress.total}</p>
      <div className="pack-track" role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total} aria-label="行李進度">
        <span style={{ width: `${width}%` }} />
      </div>
      <section className="hub-card mt-3 p-4">
        <h3 className="m-0 font-serif text-lg text-[#13221c]">你認領的公用物品</h3>
        {hub.syncedGear.length === 0 ? (
          <p className="mt-3 text-sm font-semibold text-[#13221c]">還沒認領。到公用物品按「我來帶」。</p>
        ) : (
          <ul className="mt-2 divide-y divide-[#eadfcd]">
            {hub.syncedGear.map((item) => (
              <li key={item.id}>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={item.packed}
                    disabled={pending}
                    onChange={(event) => void onRun("/api/hub/gear", { op: "packed", id: item.id, packed: event.target.checked })}
                  />
                  <span className="min-w-0 flex-1 text-[#13221c]">{item.name}</span>
                  <strong className="text-[#13221c]">×{item.qty}{item.unit ? ` ${item.unit}` : ""}</strong>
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
          <section key={category} className="mt-4">
            <div className="flex items-baseline justify-between">
              <h3 className="gear-group">{category}</h3>
              <p className="m-0 text-sm font-semibold text-[#e7c87e]">{done} / {items.length}</p>
            </div>
            <ul className="hub-card mt-2 px-4">
              {items.map((item) => (
                <li key={item.id} className="check-row">
                  <label className="flex min-w-0 flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={pending}
                      onChange={(event) => void onRun("/api/hub/packing", { op: "toggle", id: item.id, checked: event.target.checked })}
                    />
                    <span className="text-[#13221c]">{item.title}</span>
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
      <button type="button" className="btn btn-gold btn-block mt-4" onClick={() => setOpen(true)}>
        新增個人物品
      </button>
    );
  }

  return (
    <form className="hub-card mt-4 p-4" onSubmit={(event) => void submit(event)}>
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
