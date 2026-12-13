"use client";

import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/avatar";
import { ApiError } from "@/lib/client";
import type { HubState, PublicExpense, PublicPerson } from "@/lib/hub-types";
import { formatBalance, formatTwd, type Currency } from "@/lib/settlement";

import { Modal } from "./modal";
import { ProfileButton } from "./profile-button";
import { saveHub, useHub } from "./use-hub";

type Segment = "list" | "summary";

export function SplitTab() {
  const { hub, setHub, error } = useHub();
  const [segment, setSegment] = useState<Segment>("list");
  const [editing, setEditing] = useState<PublicExpense | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <main className="hub-main" data-testid="hub-split">
      <header className="page-head">
        <div>
          <h1 className="font-serif text-[1.7rem] leading-tight">分帳</h1>
        </div>
        <ProfileButton />
      </header>
      {error ? <p className="mt-3 text-sm text-[#ffd0c8]" role="alert">{error}</p> : null}
      {!hub ? <p className="mt-6 text-sm text-[#e7c87e]">載入中</p> : (
        <>
          <Hero hub={hub} onHub={setHub} />
          <button type="button" className="btn btn-gold btn-compact btn-block mt-3" onClick={() => setCreating(true)}>＋ 記一筆</button>
          <div className="seg is-two mt-4" role="tablist" aria-label="分帳">
            {([["list", "明細"], ["summary", "結算"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={segment === id} className={segment === id ? "is-on" : undefined} onClick={() => setSegment(id)}>{label}</button>
            ))}
          </div>
          {segment === "list" ? <ExpenseList hub={hub} onEdit={setEditing} /> : null}
          {segment === "summary" ? <Summary hub={hub} onHub={setHub} /> : null}
          {creating || editing ? (
            <ExpenseSheet
              hub={hub}
              expense={editing}
              onClose={() => { setCreating(false); setEditing(null); }}
              onHub={(next) => { setHub(next); setCreating(false); setEditing(null); }}
            />
          ) : null}
        </>
      )}
    </main>
  );
}

function findPerson(hub: HubState, name: string): PublicPerson | null {
  return hub.people.find((person) => person.nickname === name) ?? null;
}

function Hero({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const cents = hub.expenses.meCents;
  const tone = cents > 0 ? "is-plus" : cents < 0 ? "is-minus" : "is-even";
  const label = cents > 0 ? `你目前應收 ${formatBalance(cents)}` : cents < 0 ? `你目前應付 ${formatBalance(cents)}` : "已結清 ✓";
  return (
    <section className={`hero-card mt-4 ${tone}`}>
      <p className="m-0 text-sm font-bold">團隊總支出 {formatTwd(hub.expenses.totalCents)}</p>
      <p className="mt-1 font-serif text-2xl font-bold">{label}</p>
      <RateChip hub={hub} onHub={onHub} />
    </section>
  );
}

function RateChip({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [open, setOpen] = useState(false);
  const [eur, setEur] = useState(String(hub.expenses.rates.eur));
  const [isk, setIsk] = useState(String(hub.expenses.rates.isk));
  const rates = hub.expenses.rates;
  return (
    <>
      <button type="button" className="rate-chip mt-3" onClick={() => setOpen(true)}>
        1 EUR ≈ {rates.eur.toFixed(2)} TWD · 1 ISK ≈ {rates.isk.toFixed(3)} TWD
      </button>
      {open ? (
        <Modal title="匯率" onClose={() => setOpen(false)}>
          <form onSubmit={(event) => {
            event.preventDefault();
            void saveHub("/api/hub/fx", { eur: Number(eur), isk: Number(isk) }, "PUT").then((next) => { onHub(next); setOpen(false); });
          }}>
            <label className="label" htmlFor="fx-eur">1 EUR 換台幣</label>
            <input id="fx-eur" className="field" inputMode="decimal" value={eur} onChange={(event) => setEur(event.target.value)} />
            <label className="label mt-3" htmlFor="fx-isk">1 ISK 換台幣</label>
            <input id="fx-isk" className="field" inputMode="decimal" value={isk} onChange={(event) => setIsk(event.target.value)} />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-line" onClick={() => void saveHub("/api/hub/fx", { clear: true }, "PUT").then(onHub)}>恢復即時</button>
              <button className="btn btn-ink" type="submit">使用</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function ExpenseList({ hub, onEdit }: { hub: HubState; onEdit: (expense: PublicExpense) => void }) {
  if (hub.expenses.items.length === 0) return <p className="mt-4 text-sm text-[#e7c87e]">還沒有帳</p>;
  return (
    <ul className="mt-3 grid gap-2">
      {hub.expenses.items.map((item) => (
        <li key={item.id} className={item.settled ? "hub-card is-settled" : "hub-card"}>
          <button type="button" className="expense-row" onClick={() => onEdit(item)}>
            <span className="expense-head">
              <span className={item.settled ? "expense-title is-settled" : "expense-title"}>{item.title}</span>
              {item.settled ? <span className="settled-tag">已結</span> : null}
            </span>
            <span className="mt-1 flex items-center gap-2 text-sm text-[#4b5b53]">
              <Avatar person={findPerson(hub, item.payer)} size={22} />
              {item.payer} 付了 {item.amount} {item.currency}
            </span>
            <span className="mt-1 block text-sm font-bold text-[#13221c]">{formatTwd(item.twdCents)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function TransferFaces({ hub, from, to, cents }: { hub: HubState; from: string; to: string; cents: number }) {
  return (
    <>
      <Avatar person={findPerson(hub, from)} size={28} />
      <span className="transfer-name">{from}</span>
      <span className="transfer-arrow" aria-hidden="true">→</span>
      <Avatar person={findPerson(hub, to)} size={28} />
      <span className="transfer-name">{to}</span>
      <span className="transfer-amount">{formatTwd(cents)}</span>
    </>
  );
}

function Summary({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [confirming, setConfirming] = useState<HubState["expenses"]["transfers"][number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function settle() {
    if (!confirming) return;
    setError(null);
    setPending(true);
    void saveHub("/api/hub/expenses", {
      op: "settle",
      from: confirming.from,
      to: confirming.to,
      cents: confirming.cents,
    })
      .then((next) => {
        onHub(next);
        setConfirming(null);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "請再試一次");
      })
      .finally(() => setPending(false));
  }

  return (
    <div className="mt-3 grid gap-3">
      <section className="hub-card p-4">
        <h2 className="m-0 font-serif text-lg text-[#13221c]">誰該付給誰</h2>
        {hub.expenses.transfers.length === 0 ? (
          <p className="mt-3 text-sm font-bold text-[#14532d]">目前不用轉帳</p>
        ) : (
          <ul className="transfer-list">
            {hub.expenses.transfers.map((transfer, index) => {
              const key = `${transfer.from}-${transfer.to}-${transfer.cents}-${index}`;
              const faces = <TransferFaces hub={hub} from={transfer.from} to={transfer.to} cents={transfer.cents} />;
              return (
                <li key={key}>
                  {transfer.mine ? (
                    <button type="button" className="transfer-row" onClick={() => { setError(null); setConfirming(transfer); }}>
                      {faces}
                      <span className="transfer-go" aria-hidden="true">›</span>
                    </button>
                  ) : (
                    <div className="transfer-row">
                      {faces}
                      <span className="transfer-go" aria-hidden="true" />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {confirming ? (
        <Modal title="結清這筆" onClose={() => { if (!pending) setConfirming(null); }} testId="settle-confirm">
          <div className="transfer-confirm">
            <div className="transfer-confirm-people">
              <span><Avatar person={findPerson(hub, confirming.from)} size={40} />{confirming.from}</span>
              <span aria-hidden="true">→</span>
              <span><Avatar person={findPerson(hub, confirming.to)} size={40} />{confirming.to}</span>
            </div>
            <p className="transfer-confirm-amount">{formatTwd(confirming.cents)}</p>
            <p className="transfer-confirm-copy">確認這筆轉帳已結清？</p>
          </div>
          {error ? <p className="mt-2 text-sm font-bold text-[#9a3412]">{error}</p> : null}
          <button className="btn btn-ink btn-block mt-4" type="button" disabled={pending} onClick={settle}>標記已結清</button>
          <button className="btn btn-line btn-block mt-2" type="button" disabled={pending} onClick={() => setConfirming(null)}>取消</button>
        </Modal>
      ) : null}
      <section className="hub-card p-4">
        <h2 className="m-0 font-serif text-lg text-[#13221c]">這趟花了</h2>
        <p className="mt-2 font-serif text-2xl font-bold text-[#13221c]">{formatTwd(hub.expenses.totalCents)}</p>
        <ul className="mt-3 grid gap-3">
          {hub.expenses.paid.map((row) => (
            <li key={row.nickname} className="flex items-center gap-2">
              <Avatar person={findPerson(hub, row.nickname)} size={32} />
              <p className="m-0 min-w-0 flex-1 font-bold text-[#13221c]">{row.nickname}</p>
              <p className="m-0 text-sm font-bold text-[#4b5b53]">{formatTwd(row.paid)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: "EUR", label: "歐元" },
  { value: "ISK", label: "冰島克朗" },
  { value: "TWD", label: "台幣" },
];

function CurrencyMenu({ value, onChange }: { value: Currency; onChange: (next: Currency) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const label = CURRENCY_OPTIONS.find((item) => item.value === value)?.label ?? "歐元";

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const options = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? Math.min(options.length - 1, Math.max(0, index) + (index < 0 ? 0 : 1)) : Math.max(0, index - 1);
      options[next]?.focus();
      event.preventDefault();
    }
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="currency-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className={open ? "currency-pill is-open" : "currency-pill"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="currency-listbox"
        onClick={() => setOpen((current) => !current)}
      >
        {label}
        <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <ul id="currency-listbox" className="currency-list" role="listbox" aria-label="幣別">
          {CURRENCY_OPTIONS.map((item) => (
            <li key={item.value} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={item.value === value}
                onClick={() => {
                  onChange(item.value);
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                <span>{item.label}</span>
                <span aria-hidden="true">{item.value === value ? "✓" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ExpenseSheet({
  hub,
  expense,
  onClose,
  onHub,
}: {
  hub: HubState;
  expense: PublicExpense | null;
  onClose: () => void;
  onHub: (next: HubState) => void;
}) {
  const [title, setTitle] = useState(expense?.title ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [currency, setCurrency] = useState<Currency>(expense?.currency ?? "EUR");
  const [payer, setPayer] = useState(expense?.payer ?? hub.me.nickname);
  const [mode, setMode] = useState<"equal" | "custom">(expense?.mode ?? "equal");
  const [split, setSplit] = useState<string[]>(expense?.split ?? hub.people.map((person) => person.nickname));
  const [custom, setCustom] = useState<Record<string, string>>(() => {
    const seed: Record<string, string> = {};
    for (const person of hub.people) {
      const found = expense?.custom?.find((share) => share.nickname === person.nickname);
      seed[person.nickname] = found ? String(found.amount) : "";
    }
    return seed;
  });
  const [error, setError] = useState<string | null>(null);
  const rate = currency === "EUR" ? hub.expenses.rates.eur : currency === "ISK" ? hub.expenses.rates.isk : 1;
  const value = Number(amount);
  const preview = Number.isFinite(value) && value > 0 ? Math.round(value * rate * 100) : null;
  const customSum = split.reduce((sum, name) => sum + (Number(custom[name]) || 0), 0);
  const remaining = Number.isFinite(value) ? Math.round((value - customSum) * 100) / 100 : 0;

  function toggle(name: string) {
    setSplit((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const body = {
      id: expense?.id,
      title,
      amount: Number(amount),
      currency,
      payer,
      mode,
      split,
      custom: split.map((name) => ({ nickname: name, amount: Number(custom[name]) || 0 })),
    };
    try {
      onHub(await saveHub("/api/hub/expenses", body, expense ? "PATCH" : "POST"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }

  const eachShare = preview !== null && split.length > 0 ? Math.round(preview / split.length) : null;
  const ready = Number(amount) > 0 && title.trim().length > 0 && split.length > 0 && (mode === "equal" || Math.abs(remaining) < 0.02);
  const everyone = hub.people.map((person) => person.nickname);
  const allOn = everyone.length > 0 && everyone.every((name) => split.includes(name));

  return (
    <Modal title="記一筆" onClose={onClose} testId="expense-modal">
      <form className="expense-sheet" onSubmit={(event) => void submit(event)}>
        <div className="amount-hero">
          <input
            id="sheet-amount"
            inputMode="decimal"
            aria-label="金額"
            placeholder="0"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <CurrencyMenu value={currency} onChange={setCurrency} />
        </div>
        {currency !== "TWD" && preview !== null ? <p className="mt-2 text-center text-sm font-bold text-[#4b5b53]">約折合 {formatTwd(preview)}</p> : null}
        <label className="label mt-5" htmlFor="sheet-title">項目名稱</label>
        <input id="sheet-title" className="field" maxLength={24} placeholder="例如：超市採買、加油、晚餐" value={title} onChange={(event) => setTitle(event.target.value)} />
        <p className="label mt-5">誰先付</p>
        <div className="member-grid">
          {hub.people.map((person) => (
            <button key={person.nickname} type="button" className={payer === person.nickname ? "member-tile is-on" : "member-tile"} aria-pressed={payer === person.nickname} onClick={() => setPayer(person.nickname)}>
              <span className="member-face"><Avatar person={person} size={36} /></span>
              <span>{person.nickname}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          <p className="label mb-0">分攤給誰</p>
          <button
            type="button"
            className="text-action"
            onClick={() => setSplit(allOn ? [] : everyone)}
          >
            {split.length === 0 ? "全選" : allOn ? `已選 ${split.length} 人 · 清除` : `已選 ${split.length} 人 · 全選`}
          </button>
        </div>
        <div className="currency-seg is-pair mt-2" role="group" aria-label="分攤方式">
          <button type="button" className={mode === "equal" ? "is-on" : undefined} onClick={() => setMode("equal")}>平均分攤</button>
          <button type="button" className={mode === "custom" ? "is-on" : undefined} onClick={() => setMode("custom")}>自訂金額</button>
        </div>
        <div className="member-grid mt-3">
          {hub.people.map((person) => (
            <button key={person.nickname} type="button" className={split.includes(person.nickname) ? "member-tile is-on" : "member-tile"} aria-pressed={split.includes(person.nickname)} onClick={() => toggle(person.nickname)}>
              <span className="member-face"><Avatar person={person} size={36} /></span>
              <span>{person.nickname}</span>
            </button>
          ))}
        </div>
        {mode === "equal" && eachShare !== null ? (
          <p className="mt-3 text-sm font-bold text-[#13221c]">共 {split.length} 人分攤 · 每人約 {formatTwd(eachShare)}</p>
        ) : null}
        {mode === "custom" ? (
          <div className="mt-3 grid gap-2">
            {split.map((name) => (
              <label key={name} className="flex items-center gap-2 text-sm font-bold text-[#13221c]">
                <Avatar person={findPerson(hub, name)} name={name} size={28} />
                <span className="w-14">{name}</span>
                <input className="field" inputMode="decimal" aria-label={`${name}的金額`} value={custom[name] ?? ""} onChange={(event) => setCustom((current) => ({ ...current, [name]: event.target.value }))} />
              </label>
            ))}
            <p className={Math.abs(remaining) < 0.02 ? "text-sm font-bold text-[#14532d]" : "text-sm font-bold text-[#9a3412]"}>
              {Math.abs(remaining) < 0.02 ? "金額已剛好 ✓" : `尚餘 ${remaining}`}
            </p>
          </div>
        ) : null}
        {error ? <p className="mt-2 text-sm text-[#8e1515]">{error}</p> : null}
        <button className="btn btn-ink btn-block mt-4" type="submit" disabled={!ready}>儲存這筆花費</button>
        {expense ? (
          <div className="sheet-foot">
            <button
              type="button"
              className="sheet-delete"
              onClick={() => void saveHub("/api/hub/expenses", { id: expense.id }, "DELETE").then(onHub)}
            >
              刪除這筆
            </button>
            <button
              type="button"
              className={expense.settled ? "sheet-settle is-on" : "sheet-settle"}
              onClick={() => void saveHub("/api/hub/expenses", { op: "toggle-settled", id: expense.id, settled: !expense.settled }).then(onHub)}
            >
              {expense.settled ? "改回未結" : "標記為已結"}
            </button>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

