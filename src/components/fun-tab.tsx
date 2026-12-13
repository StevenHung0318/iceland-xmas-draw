"use client";

import { useEffect, useState } from "react";

import { Avatar, compressImage } from "@/components/avatar";
import { ApiError } from "@/lib/client";
import type { HubState, PublicDraw, PublicMemory, PublicPerson, Recap } from "@/lib/hub-types";
import { formatTwd } from "@/lib/settlement";
import { surpriseTabsVisible } from "@/lib/trip-phase";

import { Modal } from "./modal";
import { ProfileButton } from "./profile-button";
import { saveHub, useHub } from "./use-hub";

type Section = "memories" | "notes" | "wheel" | "recap";

export function FunTab({ preview = false }: { preview?: boolean }) {
  const { hub, setHub, error } = useHub();
  const [section, setSection] = useState<Section>("memories");
  const showSurprise = surpriseTabsVisible(preview, Boolean(hub?.finale));
  const previewMark = preview && !hub?.finale;
  useEffect(() => {
    if (!showSurprise && (section === "notes" || section === "recap")) setSection("memories");
  }, [showSurprise, section]);
  const tabs: { id: Section; label: string; testId?: string; mark?: boolean }[] = [
    { id: "memories", label: "經典回憶" },
  ];
  if (showSurprise) tabs.push({ id: "notes", label: "留言", testId: "fun-notes", mark: previewMark });
  tabs.push({ id: "wheel", label: "抽籤", testId: "fun-wheel" });
  if (showSurprise) tabs.push({ id: "recap", label: "結案", testId: "fun-recap", mark: previewMark });
  return (
    <main className="hub-main" data-testid="hub-fun">
      <header className="page-head">
        <div>
          <h1 className="font-serif text-[1.7rem] leading-tight">互動</h1>
        </div>
        <ProfileButton />
      </header>
      <div className="filter-row mt-4" role="tablist" aria-label="互動">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={section === item.id} className={section === item.id ? "filter-pill is-on" : "filter-pill"} data-testid={item.testId} onClick={() => setSection(item.id)}>
            {item.label}
            {item.mark ? <span className="preview-mark">預覽</span> : null}
          </button>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm text-[#ffd0c8]" role="alert">{error}</p> : null}
      {!hub ? <p className="mt-6 text-sm text-[#e7c87e]">載入中</p> : null}
      {hub && section === "memories" ? <Memories hub={hub} onHub={setHub} /> : null}
      {hub && section === "notes" ? <Notes hub={hub} onHub={setHub} /> : null}
      {hub && section === "wheel" ? <WheelPanel hub={hub} onHub={setHub} /> : null}
      {hub && section === "recap" && showSurprise ? <RecapView /> : null}
    </main>
  );
}

function Memories({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [text, setText] = useState("");
  const [place, setPlace] = useState("");
  const [members, setMembers] = useState<string[]>([hub.me.nickname]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [zoom, setZoom] = useState<{ photos: string[]; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function toggle(name: string) {
    setMembers((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  async function addPhotos(files: File[]) {
    const room = 6 - photos.length;
    const next: string[] = [];
    for (const file of files.slice(0, room)) {
      next.push(await compressImage(file, 960, 0.72));
    }
    setPhotos((current) => [...current, ...next].slice(0, 6));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      onHub(await saveHub("/api/hub/memories", { text, place, members, photos }));
      setText("");
      setPlace("");
      setPhotos([]);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-4" data-testid="hub-memories">
      <form className="hub-card p-4" onSubmit={(event) => void submit(event)}>
        <p className="label">參與團員（可複選）</p>
        <div className="people-picks">
          {hub.people.map((person) => (
            <button key={person.nickname} type="button" className={members.includes(person.nickname) ? "person-pick is-on" : "person-pick"} aria-pressed={members.includes(person.nickname)} onClick={() => toggle(person.nickname)}>
              <Avatar person={person} size={28} />
              {person.nickname}
            </button>
          ))}
        </div>
        <label className="label mt-3" htmlFor="memory-text">內容</label>
        <textarea id="memory-text" className="area" maxLength={120} value={text} onChange={(event) => setText(event.target.value)} required />
        <label className="label mt-3" htmlFor="memory-place">地點（可空白）</label>
        <input id="memory-place" className="field" maxLength={24} value={place} onChange={(event) => setPlace(event.target.value)} />
        <label className="btn btn-line mt-3" htmlFor="memory-photo">上傳照片</label>
        <input id="memory-photo" className="sr-only" type="file" accept="image/*" multiple onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void addPhotos(files);
        }} />
        {photos.length > 0 ? (
          <div className="photo-grid is-compose mt-3">
            {photos.map((photo, index) => (
              <div key={`${index}-${photo.length}`} className="photo-thumb">
                <button type="button" onClick={() => setZoom({ photos, index })}><img src={photo} alt="" /></button>
                <button type="button" className="thumb-x" aria-label="移除這張照片" onClick={() => setPhotos((current) => current.filter((item) => item !== photo))}>✕</button>
              </div>
            ))}
          </div>
        ) : null}
        {error ? <p className="mt-2 text-sm text-[#8e1515]">{error}</p> : null}
        <button className="btn btn-ink btn-block mt-4" type="submit" disabled={pending || members.length === 0}>{pending ? "…" : "記下"}</button>
      </form>
      <ul className="mt-3 grid gap-3">
        {hub.memories.map((memory) => (
          <MemoryCard key={memory.id} memory={memory} onOpen={(list, index) => setZoom({ photos: list, index })} onDelete={memory.mine ? () => void saveHub("/api/hub/memories", { id: memory.id }, "DELETE").then(onHub) : undefined} />
        ))}
      </ul>
      {zoom ? <PhotoLightbox photos={zoom.photos} index={zoom.index} onIndex={(index) => setZoom({ photos: zoom.photos, index })} onClose={() => setZoom(null)} /> : null}
    </section>
  );
}

function MemoryCard({ memory, onOpen, onDelete }: { memory: PublicMemory; onOpen: (photos: string[], index: number) => void; onDelete?: () => void }) {
  const when = memory.createdAt.slice(5, 16).replace("T", " ");
  const photos = memory.photos;
  return (
    <li className="polaroid">
      {photos.length > 0 ? (
        <div className={photos.length === 1 ? "photo-grid is-one" : "photo-grid"}>
          {photos.map((photo, index) => (
            <button key={`${memory.id}-${index}`} type="button" className="polaroid-photo" onClick={() => onOpen(photos, index)}>
              <img src={photo} alt="" />
            </button>
          ))}
        </div>
      ) : null}
      <p className="m-0 font-serif text-lg text-[#13221c]">{memory.text}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {memory.members.map((person) => <Avatar key={person.nickname} person={person} size={28} />)}
      </div>
      <p className="mt-2 text-sm text-[#4b5b53]">{memory.members.map((person) => person.nickname).join("、")}{memory.place ? ` · ${memory.place}` : ""} · {when}</p>
      {onDelete ? <button type="button" className="chip-btn is-danger mt-2" onClick={onDelete}>刪除</button> : null}
    </li>
  );
}

function PhotoLightbox({ photos, index, onIndex, onClose }: { photos: string[]; index: number; onIndex: (index: number) => void; onClose: () => void }) {
  const photo = photos[index] ?? photos[0];
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="照片" onClick={onClose}>
      {photos.length > 1 ? (
        <button type="button" className="lightbox-nav is-prev" aria-label="上一張" onClick={(event) => { event.stopPropagation(); onIndex((index - 1 + photos.length) % photos.length); }}>‹</button>
      ) : null}
      <img src={photo} alt="" onClick={(event) => event.stopPropagation()} />
      {photos.length > 1 ? (
        <button type="button" className="lightbox-nav is-next" aria-label="下一張" onClick={(event) => { event.stopPropagation(); onIndex((index + 1) % photos.length); }}>›</button>
      ) : null}
    </div>
  );
}

function Notes({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [ack, setAck] = useState(false);
  const others = hub.people.filter((person) => person.nickname !== hub.me.nickname);

  async function save(scope: "group" | "person", body: string, to?: string) {
    setError(null);
    try {
      onHub(await saveHub("/api/hub/notes", scope === "group" ? { scope, body } : { scope, to, body }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }

  async function unlock() {
    try {
      onHub(await saveHub("/api/hub/notes", { op: "unlock", confirm: true, acknowledge: true }));
      setStep(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }

  return (
    <section className="mt-4">
      {!hub.notes.open ? <p className="mt-2 text-sm font-semibold text-[#e7c87e]">1/4 自動揭曉。已寫下 {hub.notes.writtenCount} 則</p> : <p className="mt-2 text-sm font-semibold text-[#e7c87e]">驚喜已打開</p>}
      {!hub.notes.open ? (
        <div className="mt-3 grid gap-3">
          <DraftCard label="給整個團隊的話" initial={hub.notes.groupDraft} onSave={(body) => save("group", body)} />
          {others.map((person) => (
            <DraftCard key={person.nickname} person={person} label={`給 ${person.nickname}`} initial={hub.notes.drafts.find((draft) => draft.to === person.nickname)?.body ?? ""} onSave={(body) => save("person", body, person.nickname)} />
          ))}
        </div>
      ) : (
        <div className="mt-3 grid gap-3">
          {(hub.notes.groupLetters ?? []).map((note) => (
            <article key={`g-${note.from}`} className="hub-card p-4">
              <p className="m-0 text-sm font-bold text-[#8e1515]">給整個團隊 · {note.from}</p>
              <p className="mt-2 text-[#13221c]">{note.body}</p>
            </article>
          ))}
          {(hub.notes.received ?? []).map((note) => (
            <article key={note.from} className="hub-card p-4">
              <p className="m-0 flex items-center gap-2 text-sm font-bold text-[#8e1515]">
                <Avatar person={hub.people.find((person) => person.nickname === note.from)} size={28} />
                {note.from} 給你
              </p>
              <p className="mt-2 text-[#13221c]">{note.body}</p>
            </article>
          ))}
        </div>
      )}
      {error ? <p className="mt-3 text-sm text-[#ffd0c8]">{error}</p> : null}
      {hub.me.isHost && !hub.notes.open ? (
        <button type="button" className="btn btn-gold btn-block mt-4" onClick={() => { setAck(false); setStep(1); }}>主辦提前解鎖驚喜</button>
      ) : null}
      {step === 1 ? (
        <Modal title="提前解鎖" onClose={() => setStep(0)}>
          <p>現在打開給團隊和給每個人的話，也會打開結案。</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-line" onClick={() => setStep(0)}>先不要</button>
            <button type="button" className="btn btn-ink" onClick={() => setStep(2)}>繼續</button>
          </div>
        </Modal>
      ) : null}
      {step === 2 ? (
        <Modal title="最後確認" onClose={() => setStep(0)}>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={ack} onChange={(event) => setAck(event.target.checked)} />
            <span>現在解鎖</span>
          </label>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-line" onClick={() => setStep(0)}>取消</button>
            <button type="button" className="btn btn-ink" disabled={!ack} onClick={() => void unlock()}>解鎖</button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function DraftCard({ label, initial, onSave, person }: { label: string; initial: string; onSave: (body: string) => void; person?: PublicPerson }) {
  const [text, setText] = useState(initial);
  return (
    <label className="hub-card block p-4">
      <span className="label flex items-center gap-2">{person ? <Avatar person={person} size={28} /> : null}{label}</span>
      <textarea className="area" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} onBlur={() => { if (text.trim() !== initial.trim()) onSave(text); }} />
    </label>
  );
}

function WheelPanel({ hub, onHub }: { hub: HubState; onHub: (next: HubState) => void }) {
  const [topic, setTopic] = useState("");
  const [selected, setSelected] = useState<string[]>(hub.people.map((person) => person.nickname));
  const [phase, setPhase] = useState<"idle" | "shake" | "reveal">("idle");
  const [winner, setWinner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const people = hub.people.filter((person) => selected.includes(person.nickname));
  const winnerPerson = people.find((person) => person.nickname === winner) ?? hub.people.find((person) => person.nickname === winner) ?? null;

  function toggle(name: string) {
    setSelected((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  async function spin() {
    if (phase === "shake" || people.length < 2 || !topic.trim()) return;
    setError(null);
    setWinner(null);
    setPhase("shake");
    try {
      const result = await saveHub("/api/hub/wheel", { topic: topic.trim(), members: selected }) as unknown as { hub: HubState; winner: string };
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(() => {
        setWinner(result.winner);
        setPhase("reveal");
        onHub(result.hub);
      }, reduce ? 0 : 2800);
    } catch (caught) {
      setPhase("idle");
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    }
  }

  return (
    <section className="mt-4" data-testid="hub-wheel">
      <div className="hub-card p-4">
        <label className="label" htmlFor="wheel-topic">這次要抽什麼</label>
        <input id="wheel-topic" className="field" maxLength={24} placeholder="今晚誰洗碗" value={topic} onChange={(event) => setTopic(event.target.value)} />
        <p className="label mt-3">參加的人</p>
        <div className="people-picks">
          {hub.people.map((person) => (
            <button key={person.nickname} type="button" className={selected.includes(person.nickname) ? "person-pick is-on" : "person-pick"} aria-pressed={selected.includes(person.nickname)} onClick={() => toggle(person.nickname)}>
              <Avatar person={person} size={28} />
              {person.nickname}
            </button>
          ))}
        </div>
        {people.length < 2 ? <p className="mt-3 text-sm font-bold text-[#4b5b53]" data-testid="wheel-need-two">至少選 2 位團員才能開始抽</p> : null}
        <CapsuleDraw people={people} phase={phase} winner={winnerPerson} topic={topic} />
        {error ? <p className="mt-2 text-sm font-bold text-[#8e1515]">{error}</p> : null}
        <button type="button" className="btn btn-gold btn-block mt-4" disabled={phase === "shake" || people.length < 2 || !topic.trim()} onClick={() => void spin()}>{phase === "shake" ? "搖著" : "開始抽"}</button>
      </div>
      <h3 className="on-forest mt-5 font-serif text-xl">過往紀錄</h3>
      <ul className="mt-2 grid gap-2">
        {hub.draws.map((draw) => <DrawRow key={draw.id} draw={draw} />)}
      </ul>
    </section>
  );
}

function CapsuleDraw({ people, phase, winner, topic }: { people: PublicPerson[]; phase: "idle" | "shake" | "reveal"; winner: PublicPerson | null; topic: string }) {
  const flakes = [8, 18, 30, 44, 57, 68, 80, 91];
  return (
    <div className={`nordic-sky is-${phase}`} data-testid="capsule-draw" aria-live="polite" aria-label={people.length > 0 ? `${people.length} 人抽籤` : "抽籤"}>
      <span className="aurora-band is-a" aria-hidden="true" />
      <span className="aurora-band is-b" aria-hidden="true" />
      <span className="aurora-band is-c" aria-hidden="true" />
      {flakes.map((left, index) => (
        <i key={left} className="flake" style={{ left: `${left}%`, animationDelay: `${index * 0.35}s`, animationDuration: `${7 + (index % 3)}s` }} />
      ))}
      {phase === "reveal" && winner ? (
        <div className="gift-reveal" data-testid="wheel-winner">
          <span className="gift-burst" aria-hidden="true" />
          <Avatar person={winner} size={72} />
          <p>{topic}</p>
          <strong>{winner.nickname}</strong>
        </div>
      ) : (
        <div className="gift" aria-hidden="true">
          <span className="gift-lid" />
          <span className="gift-bow" />
          <span className="gift-body" />
        </div>
      )}
    </div>
  );
}

function DrawRow({ draw }: { draw: PublicDraw }) {
  const when = draw.createdAt.slice(5, 16).replace("T", " ");
  return (
    <li className="hub-card flex items-center gap-2 px-3 py-3">
      <Avatar person={draw.winner} size={36} />
      <div>
        <p className="m-0 font-bold text-[#13221c]">{draw.topic} · {draw.winner.nickname}</p>
        <p className="m-0 text-sm text-[#4b5b53]">{draw.members.map((person) => person.nickname).join("、")} · {when}</p>
      </div>
    </li>
  );
}

function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 18 }, (_, index) => <i key={index} style={{ left: `${(index * 17) % 100}%`, animationDelay: `${index * 0.04}s` }} />)}
    </div>
  );
}

function RecapView() {
  const [recap, setRecap] = useState<Recap | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    void fetch("/api/hub/recap")
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok) throw new Error("fail");
        if (!stop) setRecap(data as Recap);
      })
      .catch(() => {
        if (!stop) setError("請再試一次");
      });
    return () => {
      stop = true;
    };
  }, []);
  if (error) return <p className="mt-4 text-sm text-[#ffd0c8]">{error}</p>;
  if (!recap) return <p className="mt-6 text-sm text-[#e7c87e]">整理中</p>;
  if (!recap.open) return <p className="mt-4 text-sm text-[#e7c87e]">結案要到 1/4，或等主辦解鎖。</p>;
  return (
    <section className="mt-4" data-testid="hub-recap">
      <h2 className="on-forest m-0 font-serif text-2xl">北歐團旅程紀念</h2>
      <article className="hub-card mt-3 p-4">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">{recap.days} 天</p>
        <p className="mt-1 text-lg font-bold text-[#13221c]">{recap.places}</p>
        <p className="mt-3 font-serif text-3xl font-bold text-[#13221c]">{formatTwd(recap.spend.totalCents)}</p>
        {recap.spend.topExpense ? <p className="mt-2 text-sm font-semibold text-[#13221c]">最貴：{recap.spend.topExpense.title} {formatTwd(recap.spend.topExpense.cents)}</p> : null}
        {recap.spend.topCategory ? <p className="mt-1 text-sm font-semibold text-[#13221c]">花費最多：{recap.spend.topCategory.name}</p> : null}
      </article>
      <h3 className="on-forest mt-4 font-serif text-xl">經典回憶</h3>
      <ul className="mt-2 grid gap-2">
        {recap.memories.map((memory) => (
          <li key={memory.text} className="hub-card px-4 py-3">
            {memory.photos[0] ? <img className="mb-2 h-28 w-full rounded-xl object-cover" src={memory.photos[0]} alt="" /> : null}
            <p className="m-0 font-serif text-lg text-[#13221c]">{memory.text}</p>
            <p className="mt-1 text-sm text-[#4b5b53]">{memory.members.join("、")}{memory.place ? ` · ${memory.place}` : ""}</p>
          </li>
        ))}
      </ul>
      <h3 className="on-forest mt-4 font-serif text-xl">給整個團隊的話</h3>
      {(recap.groupLetters ?? []).map((note) => (
        <article key={note.from} className="hub-card mt-2 p-4">
          <p className="m-0 text-sm font-bold text-[#8e1515]">{note.from}</p>
          <p className="mt-2 text-[#13221c]">{note.body}</p>
        </article>
      ))}
      <h3 className="on-forest mt-4 font-serif text-xl">給你的話</h3>
      {(recap.notes ?? []).map((note) => (
        <article key={note.from} className="hub-card mt-2 p-4">
          <p className="m-0 text-sm font-bold text-[#8e1515]">{note.from}</p>
          <p className="mt-2 text-[#13221c]">{note.body}</p>
        </article>
      ))}
      <h3 className="on-forest mt-4 font-serif text-xl">交換禮物</h3>
      {!recap.gifts ? <p className="mt-2 text-sm text-[#e7c87e]">尚未揭曉</p> : null}
      <ul className="mt-2 grid gap-2">
        {recap.gifts?.map((pair) => (
          <li key={`${pair.giver}-${pair.receiver}`} className="pair-card">
            <p className="pair-names">{pair.giver} <span className="pair-arrow">→</span> {pair.receiver}</p>
            <p className="pair-zhuyin">{pair.zhuyin}</p>
            <p className="pair-line"><span className="pair-label">提示</span> {pair.hint}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
