"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { api, ApiError, copyText } from "@/lib/client";
import type { PublicRoom } from "@/lib/types";
import { TRIP_NAME, tripDateSpan } from "@/lib/trip-data";
import { zhuyinMessage } from "@/lib/zhuyin";

import { Avatar } from "./avatar";
import { ProfileButton } from "./profile-button";
import { HubProvider, useHub } from "./use-hub";
import { Envelope } from "./envelope";
import { FunTab } from "./fun-tab";
import { Modal } from "./modal";
import { PaperSlip } from "./paper-slip";
import { PinInput } from "./pin-input";
import { PreviewBadge } from "./preview-badge";
import { RevealBoard } from "./reveal-board";
import { SplitTab } from "./split-tab";
import { TabBar, type HubTab } from "./tab-bar";
import { TripTab } from "./trip-tab";
import { ZhuyinField } from "./zhuyin-field";

const STEPS = ["登入", "心願", "抽籤", "禮物", "揭曉"] as const;

export function EventApp({ preview = false }: { preview?: boolean }) {
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [tab, setTab] = useState<HubTab>("trip");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const hasRoom = useRef(false);

  const reload = useCallback(async () => {
    try {
      const next = await api<PublicRoom>("/api/event");
      hasRoom.current = true;
      setRoom(next);
      setLoadError(null);
    } catch (error) {
      if (!hasRoom.current) setLoadError(error instanceof ApiError ? error.message : "請再試一次");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (room?.status === "revealed") return;
    let stop = false;
    const tick = () => {
      if (!stop) void reload();
    };
    tick();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      tick();
    }, 3000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [reload, room?.status]);

  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<HubTab>).detail;
      if (detail === "trip" || detail === "gift" || detail === "split" || detail === "fun") setTab(detail);
    };
    const onReload = () => { void reload(); };
    window.addEventListener("hub-tab", onTab);
    window.addEventListener("santa-reload", onReload);
    return () => {
      window.removeEventListener("hub-tab", onTab);
      window.removeEventListener("santa-reload", onReload);
    };
  }, [reload]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 1800);
  }

  const onRoom = (next: PublicRoom) => {
    hasRoom.current = true;
    setRoom(next);
  };

  const badge = preview ? <PreviewBadge /> : null;

  if (loading && !room) {
    return (
      <>
        {badge}
        <Gate>
          <p className="mt-8 text-center text-sm text-[#e7c87e]">載入中</p>
        </Gate>
      </>
    );
  }

  if (!room) {
    return (
      <>
        {badge}
        <Gate>
          <p className="card mt-6 p-5 text-center text-sm">{loadError ?? "請再試一次"}</p>
        </Gate>
      </>
    );
  }

  if (!room.you) {
    return (
      <>
        {badge}
        <Gate>
          <Login onDone={onRoom} />
        </Gate>
      </>
    );
  }

  const step = stepFor(room);
  const ready = room.joinedCount === 5 && room.submittedCount === 5;

  return (
    <HubProvider>
      {badge}
      <div className="has-tabs">
      <PageHeader tab={tab} />
      {tab === "trip" ? <TripTab /> : null}
      {tab === "gift" ? (
        <Shell step={step} pad={room.status === "lobby"} tabbed>
          <p className="pill mt-4" data-testid="progress">
            {room.status === "revealed" ? "已揭曉" : room.status === "drawn" ? "已抽籤" : `${room.submittedCount} / 5 已完成`}
          </p>
          {room.status === "lobby" ? (
            <WishEditor
              room={room}
              showDraw={Boolean(room.you.isHost && ready)}
              onRoom={onRoom}
              onNotify={notify}
            />
          ) : (
            <GiftView room={room} onRoom={onRoom} onNotify={notify} />
          )}
          {room.status === "lobby" ? <Roster room={room} /> : null}
        </Shell>
      ) : null}
      {tab === "split" ? <SplitTab /> : null}
      {tab === "fun" ? <FunTab preview={preview} /> : null}
      <TabBar value={tab} onChange={setTab} />
      {toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
    </HubProvider>
  );
}

function Gate({ children }: { children: ReactNode }) {
  return (
    <main className="gate">
      <header className="gate-brand">
        <img className="gate-logo" src="/apple-touch-icon.png" alt="" width={72} height={72} />
        <p className="gate-word">Tripola</p>
        <h1 className="gate-trip">{TRIP_NAME}</h1>
        <p className="gate-dates">{tripDateSpan()}</p>
        <p className="gate-sub">登入後查看行程、分帳與交換禮物</p>
      </header>
      {children}
    </main>
  );
}

function PageHeader({ tab }: { tab: HubTab }) {
  const copy = {
    trip: { eyebrow: "芬蘭 · 冰島", title: "旅程" },
    gift: { eyebrow: "冰島團", title: "聖誕交換禮物" },
    split: { eyebrow: "", title: "分帳" },
    fun: { eyebrow: "", title: "互動" },
  }[tab];
  return (
    <header className="app-head">
      <p className={copy.eyebrow ? "eyebrow" : "eyebrow is-reserve"} aria-hidden={copy.eyebrow ? undefined : true}>
        {copy.eyebrow || "芬蘭 · 冰島"}
      </p>
      <div className="page-title-row">
        <h1 className="font-serif text-[1.7rem] leading-tight">{copy.title}</h1>
        <ProfileButton />
      </div>
    </header>
  );
}

function Shell({
  step,
  children,
  pad = false,
  tabbed = false,
}: {
  step: number;
  children: ReactNode;
  pad?: boolean;
  tabbed?: boolean;
}) {
  const padClass = tabbed ? (pad ? "hub-tabbed pad-sticky" : "hub-tabbed") : pad ? "pb-28" : "pb-10";
  return (
    <main className={`mx-auto w-full max-w-[440px] px-5 ${padClass}`}>
      <ol className="steps mt-3" aria-label="流程">
        {STEPS.map((label, index) => (
          <li key={label} className={index === step ? "is-on" : undefined} aria-current={index === step ? "step" : undefined}>
            {label}
          </li>
        ))}
      </ol>
      {children}
    </main>
  );
}

function stepFor(room: PublicRoom): number {
  if (!room.you) return 0;
  if (room.status === "revealed") return 4;
  if (room.status === "drawn") return 3;
  if (!room.you.submitted) return 1;
  return 2;
}

function Login({ onDone }: { onDone: (room: PublicRoom) => void }) {
  const [nickname, setNickname] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      onDone(await api<PublicRoom>("/api/event/join", {
        method: "POST",
        body: JSON.stringify({ nickname, pin }),
      }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  async function revealAnswersNow() {
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/reveal-answers", {
        method: "POST",
        body: JSON.stringify({ confirm: true, acknowledge: true }),
      }));
      setAnswersStep(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card mt-4 p-4" onSubmit={onSubmit} data-testid="join-form">
      <label className="label" htmlFor="join-name">暱稱</label>
      <input id="join-name" className="field" maxLength={16} autoComplete="off" value={nickname} onChange={(event) => setNickname(event.target.value)} required />
      <p id="join-pin-label" className="label mt-3">密碼</p>
      <PinInput value={pin} onChange={setPin} labelledBy="join-pin-label" />
      {error ? <p className="mt-3 text-sm text-[#b91c1c]" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-block mt-4" type="submit" disabled={pending}>
        {pending ? "…" : "登入"}
      </button>
    </form>
  );
}

type WishDraft = {
  zhuyin: string;
  hint: string;
  answer: string;
  showAnswer: boolean;
};

function WishEditor({
  room,
  showDraw,
  onRoom,
  onNotify,
}: {
  room: PublicRoom;
  showDraw: boolean;
  onRoom: (room: PublicRoom) => void;
  onNotify: (message: string) => void;
}) {
  const saved = room.you?.wish ?? null;
  const [draft, setDraft] = useState<WishDraft | null>(null);
  const [forceEdit, setForceEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const zhuyin = draft?.zhuyin ?? saved?.zhuyin ?? "";
  const hint = draft?.hint ?? saved?.hint ?? "";
  const answer = draft?.answer ?? saved?.answer ?? "";
  const showAnswer = draft?.showAnswer ?? Boolean(saved?.answer);
  const editing = forceEdit || !saved;

  function edit(next: Partial<WishDraft>) {
    setDraft({
      zhuyin: next.zhuyin ?? zhuyin,
      hint: next.hint ?? hint,
      answer: next.answer ?? answer,
      showAnswer: next.showAnswer ?? showAnswer,
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = zhuyinMessage(zhuyin);
    if (problem) {
      setError(problem);
      return;
    }
    if (!hint.trim()) {
      setError("寫一個提示");
      return;
    }
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/wish", {
        method: "PUT",
        body: JSON.stringify({ zhuyin, hint, answer }),
      }));
      setDraft(null);
      setForceEdit(false);
      onNotify("已投入");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  if (!editing) {
    return (
      <section className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl">想要的</h2>
          <button type="button" className="btn btn-ghost h-11 min-h-11 px-4 text-sm" onClick={() => setForceEdit(true)}>修改</button>
        </div>
        <PaperSlip zhuyin={zhuyin} hint={hint} />
        {showDraw ? <DrawBar onRoom={onRoom} /> : null}
      </section>
    );
  }

  return (
    <>
      <form id="wish-form" className="mt-4" onSubmit={onSubmit} data-testid="wish-form">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl">想要的</h2>
          {forceEdit && saved ? (
            <button type="button" className="btn btn-ghost h-11 min-h-11 px-4 text-sm" onClick={() => { setDraft(null); setForceEdit(false); }}>
              取消
            </button>
          ) : null}
        </div>
        <PaperSlip zhuyin={zhuyin} hint={hint} />
        <div className="card mt-3 p-4">
          <ZhuyinField value={zhuyin} onChange={(next) => edit({ zhuyin: next })} />
          <label className="label mt-3" htmlFor="hint">提示</label>
          <input id="hint" data-testid="hint-input" className="field" maxLength={24} placeholder="白色的" value={hint} onChange={(event) => edit({ hint: event.target.value })} />
          <button type="button" className="mt-3 min-h-11 text-sm text-[#5c4d3c] underline decoration-[#d4a853] underline-offset-4" onClick={() => edit({ showAnswer: !showAnswer })}>
            {showAnswer ? "收合正解" : "禮物正解"}
          </button>
          {showAnswer ? (
            <input className="field mt-2" maxLength={40} placeholder="揭曉才看得到" aria-label="禮物正解" value={answer} onChange={(event) => edit({ answer: event.target.value })} />
          ) : null}
          {error ? <p className="mt-3 text-sm text-[#b91c1c]" role="alert">{error}</p> : null}
        </div>
      </form>
      <div className="sticky-bar">
        <div className="mx-auto w-full max-w-[440px]">
          <button className="btn btn-primary btn-block" type="submit" form="wish-form" data-testid="submit-wish" disabled={pending}>
            {pending ? "…" : "投入心願"}
          </button>
        </div>
      </div>
    </>
  );
}

function GiftView({
  room,
  onRoom,
  onNotify,
}: {
  room: PublicRoom;
  onRoom: (room: PublicRoom) => void;
  onNotify: (message: string) => void;
}) {
  const you = room.you;
  const slip = room.mySlip;
  const openKey = you ? `iceland-open-${you.nickname}` : "";
  const opened = useSyncExternalStore(
    subscribeOpen,
    () => (openKey ? sessionStorage.getItem(openKey) === "1" : false),
    () => false,
  );
  const [revealStep, setRevealStep] = useState<0 | 1 | 2>(0);
  const [answersStep, setAnswersStep] = useState<0 | 1 | 2>(0);
  const [answersAck, setAnswersAck] = useState(false);
  const [ack, setAck] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!you || !slip) return null;

  if (room.status === "revealed" && room.board) {
    return (
      <div className="mt-4">
        <RevealBoard you={you.nickname} board={room.board} answersRevealed={room.answersRevealed} />
        {you.isHost && !room.answersRevealed ? (
          <button type="button" className="btn btn-primary btn-block mt-3" data-testid="reveal-answers-button" onClick={() => { setAnswersAck(false); setAnswersStep(1); }}>
            公開正解
          </button>
        ) : null}
        {answersStep === 1 ? (
          <Modal title="公開正解" onClose={() => setAnswersStep(0)} testId="reveal-answers-step-1">
            <p>配對已經公開，現在要公開每一份禮物的正解。</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-line" onClick={() => setAnswersStep(0)}>先不要</button>
              <button type="button" className="btn btn-primary" data-testid="reveal-answers-continue" onClick={() => setAnswersStep(2)}>繼續</button>
            </div>
          </Modal>
        ) : null}
        {answersStep === 2 ? (
          <Modal title="最後確認" onClose={() => setAnswersStep(0)} testId="reveal-answers-step-2">
            <p>正解公開後不能收回，猜禮物環節就結束了。</p>
            <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5" checked={answersAck} onChange={(event) => setAnswersAck(event.target.checked)} data-testid="reveal-answers-ack" />
              <span>現在公開正解</span>
            </label>
            {error ? <p className="mt-2 text-sm text-[#b91c1c]">{error}</p> : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-line" onClick={() => setAnswersStep(0)}>取消</button>
              <button type="button" className="btn btn-primary" data-testid="reveal-answers-confirm" disabled={!answersAck || pending} onClick={() => void revealAnswersNow()}>
                {pending ? "…" : "公開正解"}
              </button>
            </div>
          </Modal>
        ) : null}
      </div>
    );
  }

  async function copySlip() {
    if (!slip) return;
    await copyText(`${slip.zhuyin}  提示：${slip.hint}`);
    onNotify("已複製");
  }

  async function reveal() {
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/reveal", {
        method: "POST",
        body: JSON.stringify({ confirm: true, acknowledge: true }),
      }));
      setRevealStep(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  async function revealAnswersNow() {
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/reveal-answers", {
        method: "POST",
        body: JSON.stringify({ confirm: true, acknowledge: true }),
      }));
      setAnswersStep(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-4">
      <h2 className="mb-2 font-serif text-xl">你要準備的</h2>
      <Envelope
        key={opened ? "open" : "closed"}
        zhuyin={slip.zhuyin}
        hint={slip.hint}
        startOpen={opened}
        onOpen={() => rememberOpen(openKey)}
      />
      {opened ? (
        <button type="button" className="btn btn-ghost btn-block mt-3" data-testid="copy-slip" onClick={() => void copySlip()}>
          複製紙條
        </button>
      ) : null}
      {you.isHost ? (
        <button type="button" className="btn btn-primary btn-block mt-3" data-testid="reveal-button" onClick={() => { setAck(false); setRevealStep(1); }}>
          冰島現場揭曉
        </button>
      ) : null}
      {revealStep === 1 ? (
        <Modal title="冰島現場揭曉" onClose={() => setRevealStep(0)} testId="reveal-step-1">
          <p>現在公開誰抽到誰。</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-line" onClick={() => setRevealStep(0)}>先不要</button>
            <button type="button" className="btn btn-primary" data-testid="reveal-continue" onClick={() => setRevealStep(2)}>繼續</button>
          </div>
        </Modal>
      ) : null}
      {revealStep === 2 ? (
        <Modal title="最後確認" onClose={() => setRevealStep(0)} testId="reveal-step-2">
          <p>公開後不能收回。</p>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={ack} onChange={(event) => setAck(event.target.checked)} data-testid="reveal-ack" />
            <span>現在公開</span>
          </label>
          {error ? <p className="mt-2 text-sm text-[#b91c1c]">{error}</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-line" onClick={() => setRevealStep(0)}>取消</button>
            <button type="button" className="btn btn-primary" data-testid="reveal-confirm" disabled={!ack || pending} onClick={() => void reveal()}>
              {pending ? "…" : "揭曉"}
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function roleTag(person: PublicRoom["participants"][number]): string | null {
  if (person.isYou && person.isHost) return "（你 · 主辦）";
  if (person.isYou) return "（你）";
  if (person.isHost) return "（主辦）";
  return null;
}

function Roster({ room }: { room: PublicRoom }) {
  const { hub } = useHub();
  if (room.participants.length === 0) return null;
  const missing = 5 - room.joinedCount;
  return (
    <section className="roster mt-6" data-testid="participant-list">
      <div className="roster-head">
        <h2>團員進度</h2>
        <p>{room.submittedCount} / 5 已填</p>
      </div>
      <ul className="roster-card">
        {room.participants.map((person) => {
          const tag = roleTag(person);
          return (
            <li key={person.nickname}>
              <p className="roster-name">
                <Avatar person={hub?.people.find((entry) => entry.nickname === person.nickname)} name={person.nickname} size={28} />
                <span>{person.nickname}</span>
                {tag ? <span className="roster-tag">{tag}</span> : null}
              </p>
              <span className={person.submitted ? "roster-badge is-done" : "roster-badge"}>{person.submitted ? "✓ 已填心願" : "尚未填寫"}</span>
            </li>
          );
        })}
      </ul>
      {missing > 0 ? <p className="roster-missing">還差 {missing} 位尚未加入</p> : null}
    </section>
  );
}

function DrawBar({ onRoom }: { onRoom: (room: PublicRoom) => void }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draw() {
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/draw", {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      }));
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  async function revealAnswersNow() {
    setPending(true);
    setError(null);
    try {
      onRoom(await api<PublicRoom>("/api/event/reveal-answers", {
        method: "POST",
        body: JSON.stringify({ confirm: true, acknowledge: true }),
      }));
      setAnswersStep(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="sticky-bar">
        <div className="mx-auto w-full max-w-[440px]">
          <button type="button" className="btn btn-primary btn-block" data-testid="draw-button" onClick={() => setOpen(true)}>
            執行抽籤
          </button>
        </div>
      </div>
      {open ? (
        <Modal title="抽籤" onClose={() => setOpen(false)} testId="draw-modal">
          <p>抽完就不能改。</p>
          {error ? <p className="mt-2 text-sm text-[#b91c1c]">{error}</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>取消</button>
            <button type="button" className="btn btn-primary" data-testid="draw-confirm" disabled={pending} onClick={() => void draw()}>
              {pending ? "…" : "確定"}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

const openListeners = new Set<() => void>();

function subscribeOpen(listener: () => void) {
  openListeners.add(listener);
  return () => {
    openListeners.delete(listener);
  };
}

function rememberOpen(key: string) {
  sessionStorage.setItem(key, "1");
  openListeners.forEach((listener) => listener());
}
