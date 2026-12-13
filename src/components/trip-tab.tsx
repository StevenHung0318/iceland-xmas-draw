"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/client";
import { formatCelsius } from "@/lib/format";
import type { HubState } from "@/lib/hub-types";
import { auroraDetail, type LiveReport } from "@/lib/live";
import { daySectionTitle, FLIGHT_GROUPS, formatDay, HINGE_DATE, STOP_CATEGORIES, uniqueTripDates, type FlightLeg, type StopCategory } from "@/lib/trip-data";
import { initialTripDate, tripFocus, tripPhase, type TripFocus } from "@/lib/trip-phase";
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
      <DaySwitcher hub={hub} onHub={onHub} now={now} />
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
  const [open, setOpen] = useState(false);
  const place = report?.places.find((item) => item.id === focus.placeId);
  const detail = auroraDetail(report?.kp ?? null, place?.cloud ?? null);
  const percent = place?.percent === null || place?.percent === undefined ? "—" : `${place.percent}%`;
  return (
    <section className="hub-card mt-3 p-4" data-testid="live-aurora">
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">{focus.auroraLabel}</p>
        <button type="button" className="info-btn" aria-expanded={open} aria-label="極光計算" onClick={() => setOpen((value) => !value)}>i</button>
      </div>
      <p className="chance">{percent}</p>
      <p className="m-0 text-sm font-bold text-[#13221c]">看到極光機率</p>
      {open ? (
        <div className="info-pop" role="note">
          <p>{detail.kp}</p>
          <p>{detail.cloud}</p>
          <p>{detail.note}</p>
        </div>
      ) : null}
    </section>
  );
}

function RoadFocus({ focus }: { focus: TripFocus }) {
  const report = useLive();
  const roads = report?.roads ?? [];
  const primary = roads.find((road) => road.id === focus.placeId) ?? roads[0];
  return (
    <section className="mt-3" data-testid="live-roads">
      {primary ? <RoadCard road={primary} /> : <p className="text-sm text-[#e7c87e]">路況讀取中</p>}
    </section>
  );
}

function RoadCard({ road }: { road: NonNullable<LiveReport["roads"][number]> }) {
  const title = road.level === "green" ? "路況順暢" : road.level === "amber" ? "注意強風／路面結冰" : "天氣惡劣／能見度低";
  const temp = road.tempC === null ? "" : ` · ${formatCelsius(road.tempC)}`;
  const gust = road.gust === null ? "" : ` · 陣風 ${road.gust} m/s`;
  return (
    <article className={`road-card is-${road.level}`}>
      <p className="m-0 font-bold">{road.name}</p>
      <p className="m-0 text-sm font-bold">{title}</p>
      <p className="m-0 text-sm">{road.detail}{temp}{gust}</p>
    </article>
  );
}

function FlightLegCard({ leg }: { leg: FlightLeg }) {
  return (
    <article className="flight-leg">
      <div className="flight-ends">
        <div className="flight-end">
          <strong>{leg.depart.code}</strong>
          <span>{leg.depart.place}</span>
          <time>{leg.depart.when}</time>
        </div>
        <span className="flight-arrow" aria-hidden="true">→</span>
        <div className="flight-end is-arrive">
          <strong>{leg.arrive.code}</strong>
          <span>{leg.arrive.place}</span>
          <time>{leg.arrive.when}</time>
        </div>
      </div>
      {leg.carrier ? <p className="flight-line">{leg.carrier}</p> : null}
      {leg.pills.length > 0 ? (
        <div className="flight-pills">
          {leg.pills.map((pill) => (
            <span key={pill.text} className={pill.tone === "warn" ? "flight-pill is-warn" : "flight-pill"}>{pill.text}</span>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function FlightBoard({ groups }: { groups: typeof FLIGHT_GROUPS }) {
  return (
    <div className="flight-board">
      {groups.map((group) => (
        <section key={group.title} className="flight-group">
          <h3>{group.title}</h3>
          {group.legs.map((leg) => <FlightLegCard key={leg.route} leg={leg} />)}
        </section>
      ))}
    </div>
  );
}

function FlightSpotlight({ mode }: { mode: "mid" | "return" }) {
  const group = FLIGHT_GROUPS.find((item) => (mode === "mid" ? item.title.startsWith("中段") : item.title.startsWith("回程")));
  if (!group) return null;
  return (
    <section className="hub-card mt-3 p-4">
      <FlightBoard groups={[group]} />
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
      {open ? <div className="mt-3"><FlightBoard groups={FLIGHT_GROUPS} /></div> : null}
    </section>
  );
}

function DaySwitcher({ hub, onHub, now }: { hub: HubState | null; onHub: (next: HubState) => void; now: number | null }) {
  const dates = uniqueTripDates();
  const fallback = now === null ? dates[0] : initialTripDate(now);
  const [picked, setPicked] = useState<string | null>(null);
  const current = picked && dates.includes(picked) ? picked : fallback;
  const index = Math.max(0, dates.indexOf(current));
  const startX = useRef(0);

  useEffect(() => {
    document.getElementById(`day-pill-${current}`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);

  function go(next: number) {
    const date = dates[next];
    if (date) setPicked(date);
  }

  return (
    <section className="mt-5" data-testid="day-switcher">
      <div className="day-head">
        <button type="button" className="day-nav" aria-label="前一天" disabled={index <= 0} onClick={() => go(index - 1)}>‹</button>
        <h2 className="m-0 font-serif text-xl">{daySectionTitle(current)}</h2>
        <button type="button" className="day-nav" aria-label="後一天" disabled={index >= dates.length - 1} onClick={() => go(index + 1)}>›</button>
      </div>
      <div className="day-rail" role="tablist" aria-label="行程日期">
        {dates.map((date) => {
          const label = formatDay(date).split(" ")[0];
          return (
            <button
              key={date}
              id={`day-pill-${date}`}
              type="button"
              role="tab"
              aria-selected={date === current}
              className={date === current ? "day-pill is-on" : "day-pill"}
              onClick={() => setPicked(date)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div
        className="mt-3"
        onTouchStart={(event) => { startX.current = event.changedTouches[0]?.clientX ?? 0; }}
        onTouchEnd={(event) => {
          const dx = (event.changedTouches[0]?.clientX ?? 0) - startX.current;
          if (dx > 48) go(index - 1);
          if (dx < -48) go(index + 1);
        }}
      >
        <DayCard date={current} hub={hub} onHub={onHub} today={current === fallback} />
      </div>
    </section>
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
      {stops.length === 0 ? <p className="mt-1 text-sm text-[#4b5b53]">尚未安排</p> : null}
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
