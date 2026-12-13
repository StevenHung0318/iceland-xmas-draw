"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/lib/client";
import type { HubState } from "@/lib/hub-types";
import type { LiveReport } from "@/lib/live";
import { FLIGHT_GROUPS, formatDay, HINGE_DATE, ITINERARY, STOP_CATEGORIES, type StopCategory } from "@/lib/trip-data";
import { tripFocus, tripPhase, type TripFocus } from "@/lib/trip-phase";
import { ProfileButton } from "./profile-button";

import { GearPanel } from "./gear-panel";
import { ModeSwitch } from "./mode-switch";
import { saveHub, useHub } from "./use-hub";

export function TripTab() {
  const { hub, setHub, error } = useHub();
  const [mode, setMode] = useState<"plan" | "gear">("plan");
  return (
    <main className="hub-main" data-testid="hub-trip">
      <header className="page-head">
        <div>
          <p className="eyebrow">芬蘭 · 冰島</p>
          <h1 className="font-serif text-[1.7rem] leading-tight">旅程</h1>
        </div>
        <ProfileButton />
      </header>
      <div className="mt-4">
        <ModeSwitch
          label="旅程內容"
          value={mode}
          onChange={(id) => setMode(id === "gear" ? "gear" : "plan")}
          options={[
            { id: "plan", label: "行程" },
            { id: "gear", label: "裝備", testId: "mode-gear" },
          ]}
        />
      </div>
      {error ? <p className="mt-3 text-sm text-[#ffd0c8]" role="alert">{error}</p> : null}
      {!hub && mode === "gear" ? <p className="mt-6 text-sm text-[#e7c87e]">載入中</p> : null}
      {mode === "gear" && hub ? <GearPanel hub={hub} onHub={setHub} /> : null}
      {mode === "plan" ? <Plan hub={hub} onHub={setHub} /> : null}
    </main>
  );
}

function Plan({ hub, onHub }: { hub: HubState | null; onHub: (next: HubState) => void }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  const focus = tripFocus(now ?? Date.parse("2026-12-13T04:00:00.000Z"), (hub?.stops ?? []).map((stop) => ({
    date: stop.date,
    text: `${stop.title} ${stop.note ?? ""}`,
  })));
  if (focus.kind === "home") {
    return (
      <section className="hub-card mt-4 p-4">
        <h2 className="m-0 font-serif text-2xl text-[#13221c]">回來了</h2>
        <p className="mt-2 text-sm font-semibold text-[#4b5b53]">北歐之旅圓滿完成。留言和結案在互動裡。</p>
        <button type="button" className="btn btn-ink btn-block mt-3" onClick={() => window.dispatchEvent(new CustomEvent("hub-tab", { detail: "fun" }))}>
          看留言與結案
        </button>
      </section>
    );
  }
  return (
    <>
      {focus.kind === "pretrip" || focus.kind === "enroute" ? <Countdown /> : null}
      {focus.flight === "mid" || focus.flight === "return" ? <FlightSpotlight mode={focus.flight} /> : null}
      {focus.kind !== "return" ? <AuroraCard focus={focus} /> : null}
      <RoadFocus focus={focus} />
      {focus.flight === "summary" || focus.flight === "quiet" ? <Flights quiet={focus.flight === "quiet"} /> : null}
      {focus.highlightDate ? (
        <section className="mt-4">
          <h2 className="m-0 font-serif text-xl">今天</h2>
          <div className="mt-2"><DayCard date={focus.highlightDate} hub={hub} onHub={onHub} today /></div>
        </section>
      ) : null}
      <Itinerary hub={hub} onHub={onHub} skip={focus.highlightDate} />
    </>
  );
}

function Countdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  const phase = now === null ? null : tripPhase(now);
  if (phase?.kind === "traveling") {
    return <section className="hub-card mt-4 p-4"><h2 className="m-0 font-serif text-2xl text-[#13221c]">旅程第 {phase.day} 天</h2></section>;
  }
  if (phase?.kind === "done") {
    return <section className="hub-card mt-4 p-4"><h2 className="m-0 font-serif text-2xl text-[#13221c]">北歐之旅圓滿完成</h2></section>;
  }
  const parts = phase?.kind === "countdown"
    ? [["天", phase.days], ["時", phase.hours], ["分", phase.minutes], ["秒", phase.seconds]]
    : [["天", 0], ["時", 0], ["分", 0], ["秒", 0]];
  return (
    <section className="hub-card mt-4 p-4" data-testid="countdown">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">距離桃園起飛 → 羅瓦涅米</p>
      <div className="count-row mt-3">
        {parts.map(([label, value]) => (
          <div key={label} className="count-card">
            <strong>{String(value).padStart(2, "0")}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function useLive() {
  const [report, setReport] = useState<LiveReport | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => {
      void fetch("/api/live")
        .then((response) => response.json())
        .then((data: LiveReport) => {
          if (!stop) setReport(data);
        })
        .catch(() => {
          if (!stop) setReport(null);
        });
    };
    load();
    const id = window.setInterval(load, 15 * 60 * 1000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);
  return report;
}

function AuroraCard({ focus }: { focus: TripFocus }) {
  const report = useLive();
  const place = report?.places.find((item) => item.id === focus.placeId);
  return (
    <section className="hub-card mt-3 p-4" data-testid="live-aurora">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">{focus.auroraLabel}</p>
      <p className="chance">{place?.percent === null || place?.percent === undefined ? "—" : `${place.percent}%`}</p>
      <p className="m-0 text-sm font-bold text-[#13221c]">看到極光機率</p>
      <p className="mt-2 text-sm font-semibold text-[#13221c]">{place?.advice ?? "整理中"}</p>
      <p className="mt-1 text-sm text-[#4b5b53]">{place?.sky ?? "雲量整理中"}</p>
    </section>
  );
}

function RoadFocus({ focus }: { focus: TripFocus }) {
  const report = useLive();
  const [open, setOpen] = useState(false);
  const roads = report?.roads ?? [];
  const primary = roads.find((road) => road.id === focus.placeId) ?? roads[0];
  const others = roads.filter((road) => road.id !== primary?.id);
  return (
    <section className="mt-3" data-testid="live-roads">
      {primary ? <RoadCard road={primary} /> : <p className="text-sm text-[#e7c87e]">路況讀取中</p>}
      {others.length > 0 ? (
        <>
          <button type="button" className="quiet-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? "收合其他路段" : `查看其他 ${others.length} 條路段`}
          </button>
          {open ? (
            <div className="mt-2 grid gap-2">
              {others.map((road) => <RoadCard key={road.id} road={road} />)}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function RoadCard({ road }: { road: NonNullable<LiveReport["roads"][number]> }) {
  const title = road.level === "green" ? "路況順暢" : road.level === "amber" ? "注意強風／路面結冰" : "天氣惡劣／能見度低";
  return (
    <article className={`road-card is-${road.level}`}>
      <p className="m-0 font-bold">{road.name}</p>
      <p className="m-0 text-sm font-bold">{title}</p>
      <p className="m-0 text-sm">{road.detail}{road.tempC === null ? "" : ` · ${road.tempC}°`}{road.gust === null ? "" : ` · 陣風 ${road.gust} m/s`}</p>
    </article>
  );
}

function FlightSpotlight({ mode }: { mode: "mid" | "return" }) {
  const group = FLIGHT_GROUPS.find((item) => (mode === "mid" ? item.title.startsWith("中段") : item.title.startsWith("回程")));
  if (!group) return null;
  return (
    <section className="hub-card mt-3 p-4">
      <h2 className="m-0 font-serif text-xl text-[#13221c]">{group.title}</h2>
      <ul className="mt-2 grid gap-2">
        {group.legs.map((leg) => (
          <li key={leg.route}>
            <p className="m-0 text-sm font-bold text-[#13221c]">{leg.from} → {leg.to}</p>
            <p className="mt-1 text-sm text-[#13221c]">{leg.route}</p>
            {leg.warn ? <p className="mt-2 text-sm font-bold text-[#8e1515]">注意 · {leg.warn}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Flights({ quiet }: { quiet: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="hub-card mt-3 px-4 py-3">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="text-sm font-bold text-[#13221c]">{quiet ? "航班" : "12/20 23:00 桃園出發"}</span>
        <span className="text-sm font-bold text-[#4b5b53]">{open ? "收合" : "展開"}</span>
      </button>
      {open ? (
        <div className="mt-3 grid gap-4">
          {FLIGHT_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="m-0 text-sm font-bold text-[#4b5b53]">{group.title}</h3>
              <ul className="mt-2 grid gap-2">
                {group.legs.map((leg) => (
                  <li key={leg.route}>
                    <p className="m-0 text-sm font-bold text-[#13221c]">{leg.from} → {leg.to}</p>
                    <p className="mt-1 text-sm text-[#13221c]">{leg.route}</p>
                    {leg.meta ? <p className="mt-1 text-sm text-[#4b5b53]">{leg.meta}</p> : null}
                    {leg.warn ? <p className="mt-2 text-sm font-bold text-[#8e1515]">注意 · {leg.warn}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Itinerary({ hub, onHub, skip }: { hub: HubState | null; onHub: (next: HubState) => void; skip: string | null }) {
  return (
    <div className="mt-5">
      {ITINERARY.map((section) => {
        const dates = section.dates.filter((date) => date !== skip);
        if (dates.length === 0) return null;
        return (
          <section key={section.id} className="mt-4">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 font-serif text-xl">{section.title}</h2>
              <p className="m-0 text-sm font-semibold text-[#e7c87e]">{section.hint}</p>
            </div>
            <div className="mt-2 grid gap-2">
              {dates.map((date) => (
                <DayCard key={`${section.id}-${date}`} date={date} hub={hub} onHub={onHub} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DayCard({ date, hub, onHub, today = false }: { date: string; hub: HubState | null; onHub: (next: HubState) => void; today?: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<StopCategory>("景點");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const stops = hub?.stops.filter((stop) => stop.date === date) ?? [];

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      onHub(await saveHub("/api/hub/stops", { date, title, time, note, category }));
      setTitle("");
      setTime("");
      setNote("");
      setCategory("景點");
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className={today ? "hub-card px-4 py-3 ring-2 ring-[#e7c87e]" : "hub-card px-4 py-3"}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-base font-bold text-[#13221c]">
          {formatDay(date)}
          {date === HINGE_DATE ? <span className="ml-2 text-xs font-bold text-[#8e1515]">轉場</span> : null}
        </h3>
        <button type="button" className="text-btn" onClick={() => setOpen((value) => !value)}>{open ? "取消" : "新增"}</button>
      </div>
      {stops.length === 0 ? <p className="mt-1 text-sm text-[#4b5b53]">行程待確認，可隨時新增景點與住宿</p> : null}
      <ul className="mt-2 grid gap-2">
        {stops.map((stop) => (
          <li key={stop.id} className="rounded-xl bg-[#fffaf0] px-3 py-2 ring-1 ring-[#eadfcd]">
            <p className="m-0 font-bold text-[#13221c]">
              <span className={`stop-tag is-${stop.category}`}>{stop.category}</span>
              {stop.time ? `${stop.time} ` : ""}{stop.title}
            </p>
            {stop.note ? <p className="mt-1 text-sm text-[#4b5b53]">{stop.note}</p> : null}
            <div className="mt-1 flex gap-3">
              <a className="text-btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.note || stop.title)}`} target="_blank" rel="noreferrer">導航</a>
              <button
                type="button"
                className="text-btn"
                onClick={() => void saveHub("/api/hub/stops", { id: stop.id }, "DELETE").then(onHub)}
              >
                刪除
              </button>
            </div>
          </li>
        ))}
      </ul>
      {open ? (
        <form className="mt-3" onSubmit={(event) => void add(event)}>
          <label className="label" htmlFor={`stop-${date}`}>景點或住宿</label>
          <input id={`stop-${date}`} className="field" maxLength={40} value={title} onChange={(event) => setTitle(event.target.value)} required />
          <label className="label mt-2" htmlFor={`time-${date}`}>時間（可空白）</label>
          <input id={`time-${date}`} className="field" placeholder="09:30" value={time} onChange={(event) => setTime(event.target.value)} />
          <p className="label mt-2">分類</p>
          <div className="choice-row">
            {STOP_CATEGORIES.map((item) => (
              <button key={item} type="button" className={category === item ? "choice is-on" : "choice"} onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>
          <label className="label mt-2" htmlFor={`note-${date}`}>地址或備註</label>
          <input id={`note-${date}`} className="field" maxLength={80} value={note} onChange={(event) => setNote(event.target.value)} />
          {error ? <p className="mt-2 text-sm text-[#8e1515]">{error}</p> : null}
          <button className="btn btn-ink btn-block mt-3" type="submit" disabled={pending}>{pending ? "…" : "加入這天"}</button>
        </form>
      ) : null}
    </article>
  );
}
