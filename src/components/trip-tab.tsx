"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/client";
import { formatCelsius } from "@/lib/format";
import type { HubState } from "@/lib/hub-types";
import { auroraDetail, type LiveReport } from "@/lib/live";
import { daySectionTitle, FLIGHT_GROUPS, formatDay, HINGE_DATE, sleepsOvernight, STOP_CATEGORIES, uniqueTripDates, type FlightLeg, type StopCategory } from "@/lib/trip-data";
import { flightCountdown, flightDeck, initialTripDate, tripFocus, type FlightTab, type TripFocus } from "@/lib/trip-phase";
import { skyKind, type PlaceForecast } from "@/lib/weather";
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
  const clock = now ?? Date.parse("2026-12-13T04:00:00.000Z");
  const deck = flightDeck(clock);
  if (focus.kind === "home" && deck.mode === "done") {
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
      <FlightDeck now={clock} />
      <DaySwitcher hub={hub} onHub={onHub} now={now} />
      <LiveBand focus={focus} />
    </>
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

function LiveBand({ focus }: { focus: TripFocus }) {
  const report = useLive();
  return (
    <>
      <h2 className="band-label">天氣與極光</h2>
      <WeatherCard focus={focus} report={report} />
      <AuroraCard focus={focus} report={report} />
      <h2 className="band-label is-quiet">路況</h2>
      <RoadFocus focus={focus} report={report} />
    </>
  );
}

function WeatherCard({ focus, report }: { focus: TripFocus; report: LiveReport | null }) {
  const [open, setOpen] = useState(false);
  const forecast = report?.forecasts.find((item) => item.id === focus.placeId);
  if (!report) return <p className="text-sm text-[#e7c87e]">天氣讀取中</p>;
  if (!forecast || forecast.tempC === null) {
    return <section className="hub-card p-4 text-sm font-bold text-[#4b5b53]">天氣暫時沒有</section>;
  }
  return (
    <section className="hub-card p-4" data-testid="live-weather">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">{focus.auroraLabel.replace(" · 今晚極光", "")}</p>
      <div className="wx-now">
        <p className="wx-temp">{formatCelsius(forecast.tempC)}</p>
        <div>
          <SkyIcon code={forecast.code} />
          <p>{forecast.condition}</p>
        </div>
      </div>
      <p className="wx-range">
        {forecast.highC === null ? "" : `最高 ${formatCelsius(forecast.highC)}`}
        {forecast.highC !== null && forecast.lowC !== null ? " · " : ""}
        {forecast.lowC === null ? "" : `最低 ${formatCelsius(forecast.lowC)}`}
      </p>
      {forecast.hours.length > 0 ? (
        <div className="hour-strip" aria-label="逐時天氣">
          {forecast.hours.map((hour, index) => (
            <div key={`${hour.label}-${index}`} className="hour-cell">
              <span>{hour.label}</span>
              <SkyIcon code={hour.code} />
              <strong>{hour.tempC === null ? "—" : formatCelsius(hour.tempC)}</strong>
              {hour.pop !== null && hour.pop >= 15 ? <em>{hour.pop}%</em> : <em />}
            </div>
          ))}
        </div>
      ) : null}
      <button type="button" className="wx-more" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "收合" : "詳細"}
      </button>
      {open ? <WeatherDetail forecast={forecast} /> : null}
    </section>
  );
}

function WeatherDetail({ forecast }: { forecast: PlaceForecast }) {
  const rows = [
    ["體感", forecast.feelsC === null ? "—" : formatCelsius(forecast.feelsC)],
    ["風速", forecast.wind === null ? "—" : `${forecast.wind} m/s`],
    ["降水", forecast.precipMm === null ? "—" : `${forecast.precipMm} mm`],
    ["日出", forecast.sunrise ?? "—"],
    ["日落", forecast.sunset ?? "—"],
  ];
  return (
    <dl className="wx-detail">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SkyIcon({ code }: { code: number | null }) {
  const kind = skyKind(code);
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  if (kind === "clear") {
    return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" /></svg>;
  }
  if (kind === "rain" || kind === "storm") {
    return <svg {...common}><path d="M7 15a5 5 0 1 1 1-9 6 6 0 0 1 11 2 4 4 0 0 1 0 8H8" /><path d="M8 19v2M12 19v2M16 19v2" /></svg>;
  }
  if (kind === "snow") {
    return <svg {...common}><path d="M12 3v18M5 7l14 10M19 7 5 17" /></svg>;
  }
  if (kind === "fog") {
    return <svg {...common}><path d="M4 9h16M4 13h16M6 17h12" /></svg>;
  }
  return <svg {...common}><path d="M7 16a5 5 0 1 1 1-9 6 6 0 0 1 11 2 4 4 0 0 1-1 8H8" /></svg>;
}

function AuroraCard({ focus, report }: { focus: TripFocus; report: LiveReport | null }) {
  const [open, setOpen] = useState(false);
  const place = report?.places.find((item) => item.id === focus.placeId);
  const detail = auroraDetail(report?.kp ?? null, place?.cloud ?? null);
  const percent = place?.percent === null || place?.percent === undefined ? "—" : `${place.percent}%`;
  const kpValue = report?.kp === null || report?.kp === undefined ? "尚無" : report.kp.toFixed(1);
  const cloudValue = place?.cloud === null || place?.cloud === undefined ? "尚無" : `${Math.round(place.cloud)}%`;
  return (
    <section className="hub-card mt-3 p-4" data-testid="live-aurora">
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">{focus.auroraLabel}</p>
        <button type="button" className="info-btn" aria-expanded={open} aria-label="極光計算" onClick={() => setOpen(true)}>i</button>
      </div>
      <p className="chance">{percent}</p>
      <p className="m-0 text-sm font-bold text-[#13221c]">看到極光機率</p>
      {open ? (
        <>
          <button type="button" className="aurora-scrim" aria-label="關閉" onClick={() => setOpen(false)} />
          <div className="aurora-pop" role="dialog" aria-modal="true" aria-labelledby="aurora-title">
            <header>
              <h3 id="aurora-title">今晚極光</h3>
              <button type="button" aria-label="關閉說明" onClick={() => setOpen(false)}>✕</button>
            </header>
            <dl>
              <div className="aurora-row">
                <dt>NOAA Kp</dt>
                <dd>{kpValue}</dd>
              </div>
              <div className="aurora-row">
                <dt>雲量</dt>
                <dd>{cloudValue}</dd>
              </div>
            </dl>
            <p className="aurora-note">{detail.note}</p>
          </div>
        </>
      ) : null}
    </section>
  );
}

function RoadFocus({ focus, report }: { focus: TripFocus; report: LiveReport | null }) {
  const roads = report?.roads ?? [];
  const primary = roads.find((road) => road.id === focus.placeId) ?? roads[0];
  return (
    <section data-testid="live-roads">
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

function FlightDeck({ now }: { now: number }) {
  const auto = flightDeck(now);
  const [pin, setPin] = useState<{ mode: typeof auto.mode; open: boolean } | null>(null);
  const [tab, setTab] = useState<FlightTab | null>(null);
  const [mid, setMid] = useState(false);
  const pinned = pin?.mode === auto.mode ? pin : null;
  const open = pinned ? pinned.open : auto.mode === "outbound" || auto.mode === "return";
  const active = pinned || pin === null ? (tab ?? auto.tab) : auto.tab;
  if (auto.mode === "done") return null;
  const outbound = FLIGHT_GROUPS.find((group) => group.title.startsWith("去程"));
  const hop = FLIGHT_GROUPS.find((group) => group.title.startsWith("中段"));
  const inbound = FLIGHT_GROUPS.find((group) => group.title.startsWith("回程"));
  const shown = active === "back" ? inbound : outbound;
  if (!open) {
    return (
      <button type="button" className="flight-bar mt-4" data-testid="flight-deck" aria-expanded={false} onClick={() => setPin({ mode: auto.mode, open: true })}>
        <span>航班</span>
        <span>展開</span>
      </button>
    );
  }
  return (
    <section className="hub-card mt-4 p-4" data-testid="flight-deck">
      <CountdownBlock now={now} />
      <div className="mini-tabs mt-3" role="tablist" aria-label="航班">
        {([["out", "去程"], ["back", "回程"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={active === id} className={active === id ? "is-on" : undefined} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {shown ? <div className="mt-3"><FlightBoard groups={[shown]} /></div> : null}
      {hop ? (
        <div className="mt-3">
          <button type="button" className="wx-more" aria-expanded={mid} onClick={() => setMid((value) => !value)}>
            {mid ? "收合中段" : "中段 12/26 赫爾辛基 → 雷克雅維克"}
          </button>
          {mid ? <div className="mt-2"><FlightBoard groups={[hop]} /></div> : null}
        </div>
      ) : null}
      <button type="button" className="wx-more" onClick={() => setPin({ mode: auto.mode, open: false })}>收合</button>
    </section>
  );
}

function CountdownBlock({ now }: { now: number }) {
  const countdown = flightCountdown(now);
  if (!countdown) return null;
  const seconds = Math.max(0, Math.floor((countdown.target - now) / 1000));
  const parts = [
    ["天", Math.floor(seconds / 86_400)],
    ["時", Math.floor((seconds % 86_400) / 3600)],
    ["分", Math.floor((seconds % 3600) / 60)],
    ["秒", seconds % 60],
  ];
  return (
    <div data-testid="countdown">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">{countdown.label}</p>
      <div className="count-row mt-3">
        {parts.map(([label, value]) => (
          <div key={label} className="count-card">
            <strong>{String(value).padStart(2, "0")}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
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
  const lodging = stops.filter((stop) => stop.category === "住宿");
  const plans = stops.filter((stop) => stop.category !== "住宿");
  const overnight = sleepsOvernight(date);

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
      {overnight ? (
        <div className="stay-block" data-testid="stay-block">
          <p className="stay-kicker">住宿</p>
          {lodging.length === 0 ? <p className="stay-name">尚未填寫住宿</p> : lodging.map((stop) => (
            <div key={stop.id} className="stay-row">
              <p className="stay-name">{stop.title}{stop.note ? ` · ${stop.note}` : ""}</p>
              <button type="button" className="text-btn is-gold" onClick={() => void saveHub("/api/hub/stops", { id: stop.id }, "DELETE").then(onHub)}>刪除</button>
            </div>
          ))}
        </div>
      ) : null}
      {plans.length === 0 && !overnight ? <p className="mt-1 text-sm text-[#4b5b53]">尚未安排</p> : null}
      <ul className="mt-2 grid gap-2">
        {plans.map((stop) => (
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
