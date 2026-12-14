"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/client";
import { formatCelsius, noteLink } from "@/lib/format";
import type { HubState } from "@/lib/hub-types";
import { auroraDetail, type DayLive } from "@/lib/live";
import { DUPLICATE_TIME_MESSAGE, UNSET_TIME, displayTime, hasTimeClash, isChosenTime } from "@/lib/itinerary-import";
import { daySectionTitle, FLIGHT_GROUPS, formatDay, HINGE_DATE, PLAN_CATEGORIES, sleepsOvernight, stayMapsQuery, TIME_SLOTS, uniqueTripDates, type FlightLeg } from "@/lib/trip-data";
import { flightCountdown, flightDeck, flightDetailsOpen, initialTripDate, placeOnDate, taipeiDate, tripFocus, type FlightTab } from "@/lib/trip-phase";
import { skyKind, type PlaceForecast } from "@/lib/weather";
import { GearPanel } from "./gear-panel";
import { ItineraryImport } from "./itinerary-import";
import { ModeSwitch } from "./mode-switch";
import { saveHub, useHub } from "./use-hub";

export function TripTab() {
  const { hub, setHub, error } = useHub();
  const [mode, setMode] = useState<"plan" | "gear">("plan");
  return (
    <main className="hub-main" data-testid="hub-trip">
      <div className="mt-4">
        <ModeSwitch
          label="旅程內容"
          value={mode}
          onChange={(id) => setMode(id === "gear" ? "gear" : "plan")}
          options={[
            { id: "plan", label: "行程" },
            { id: "gear", label: "行李", testId: "mode-gear" },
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
  const [fresh, setFresh] = useState<string[]>([]);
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
  const hints = (hub?.stops ?? []).map((stop) => ({ date: stop.date, text: `${stop.title} ${stop.note ?? ""}` }));
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? initialTripDate(clock);
  useEffect(() => {
    if (!fresh.length) return;
    const id = window.setTimeout(() => setFresh([]), 6000);
    return () => window.clearTimeout(id);
  }, [fresh]);
  return (
    <>
      {focus.kind === "home" && deck.mode === "done" ? null : <FlightDeck now={clock} />}
      {focus.kind === "home" && deck.mode === "done" ? (
        <section className="hub-card mt-4 p-4">
          <h2 className="m-0 font-serif text-2xl text-[#13221c]">回來了</h2>
          <p className="mt-2 text-sm font-semibold text-[#4b5b53]">北歐之旅圓滿完成。留言和結案在互動裡。</p>
          <button type="button" className="btn btn-ink btn-block mt-3" onClick={() => window.dispatchEvent(new CustomEvent("hub-tab", { detail: "fun" }))}>
            看留言與結案
          </button>
        </section>
      ) : (
        <>
          <DaySwitcher hub={hub} onHub={onHub} date={selected} today={initialTripDate(clock)} fresh={fresh} onDate={setPicked} onFresh={(dates) => { setFresh(dates); if (dates[0]) setPicked(dates[0]); }} />
          <LiveBand date={selected} hints={hints} now={clock} />
        </>
      )}
    </>
  );
}

function useDayLive(date: string, placeId: string) {
  const [report, setReport] = useState<DayLive | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => {
      void fetch(`/api/live?date=${date}&place=${placeId}`)
        .then((response) => response.json())
        .then((data: DayLive) => {
          if (!stop) setReport(data);
        })
        .catch(() => {
          if (!stop) setReport(null);
        });
    };
    load();
    const id = window.setInterval(load, 60 * 60 * 1000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [date, placeId]);
  return report;
}

function LiveBand({ date, hints, now }: { date: string; hints: { date: string; text: string }[]; now: number }) {
  const place = placeOnDate(date, hints);
  const report = useDayLive(date, place.id);
  const label = `${place.name} · ${formatDay(date).split(" ")[0]}`;
  const roadLabel = taipeiDate(now) === date ? "路況" : "此刻路況";
  return (
    <>
      <h2 className="band-label">天氣與極光</h2>
      <WeatherCard label={label} report={report} />
      <AuroraCard label={label} aurora={place.aurora} report={report} />
      {report?.road ? (
        <>
          <h2 className="band-label is-quiet">{roadLabel}</h2>
          <RoadCard road={report.road} />
        </>
      ) : null}
    </>
  );
}

function WeatherCard({ label, report }: { label: string; report: DayLive | null }) {
  const [open, setOpen] = useState(false);
  const forecast = report?.forecast;
  if (!report) return <p className="text-sm text-[#e7c87e]">天氣讀取中</p>;
  if (!forecast || forecast.tempC === null) {
    return <section className="hub-card p-4 text-sm font-bold text-[#4b5b53]">天氣暫時沒有</section>;
  }
  return (
    <section className={`hub-card wx-card is-${skyKind(forecast.code)} p-4`} data-testid="live-weather">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">{label}</p>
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
      {report.limited ? <p className="wx-note">這天超出預報，先顯示最近一天</p> : null}
      {forecast.hours.length > 0 ? (
        <div className="hour-strip" aria-label="逐時天氣">
          {forecast.hours.map((hour, index) => (
            <div key={`${hour.label}-${index}`} className="hour-cell">
              <span>{hour.label}</span>
              <SkyIcon code={hour.code} />
              <strong>{hour.tempC === null ? "—" : formatCelsius(hour.tempC)}</strong>
              {hour.pop !== null && hour.pop > 0 ? <em>{hour.pop}%</em> : <em />}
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
  if (kind === "clear") {
    return (
      <svg className="sky is-sun" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" fill="#e7a317" />
        <g stroke="#e7a317" strokeWidth="1.7" strokeLinecap="round">
          <path d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6" />
        </g>
      </svg>
    );
  }
  if (kind === "snow") {
    return (
      <svg className="sky is-snow" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 16a4.5 4.5 0 0 1 .6-8.6 5.2 5.2 0 0 1 9.8 1.6A3.4 3.4 0 0 1 17 16H8a3 3 0 0 1-1-0" fill="#d5e4ee" stroke="#8aa4b8" strokeWidth="1.2" />
        <path d="M8 19.2 9.2 21M12 18.4v2.6M15.2 19.2 16.4 21M9.2 20.2h2.2M12.6 20.2h2.2" stroke="#7ec8ff" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "rain" || kind === "storm") {
    return (
      <svg className="sky is-rain" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 15a4.5 4.5 0 0 1 .6-8.6 5.2 5.2 0 0 1 9.8 1.6A3.4 3.4 0 0 1 17 15Z" fill="#d5e4ee" stroke="#8aa4b8" strokeWidth="1.2" />
        <path d="M8 17.5 7 21M12 17.2 11 21M16 17.5 15 21" stroke="#3aa0d8" strokeWidth="1.6" strokeLinecap="round" />
        {kind === "storm" ? <path d="M12 10.5 10.2 14h2.1L11 17.2 14.4 12.6H12.2Z" fill="#e7c87e" /> : null}
      </svg>
    );
  }
  if (kind === "part") {
    return (
      <svg className="sky is-sun" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="8" cy="8" r="3" fill="#e7a317" />
        <path d="M8 15.5a4.2 4.2 0 0 1 .4-8 4.6 4.6 0 0 1 8.4 1.8 3 3 0 0 1-.4 6Z" fill="#eef3f6" stroke="#8aa4b8" strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg className="sky is-cloud" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 17a4.6 4.6 0 0 1 .5-9 5.4 5.4 0 0 1 10.2 1.7A3.6 3.6 0 0 1 17 17Z" fill="#dbe6ee" stroke="#8aa4b8" strokeWidth="1.2" />
    </svg>
  );
}

function AuroraCard({ label, aurora, report }: { label: string; aurora: boolean; report: DayLive | null }) {
  const [open, setOpen] = useState(false);
  const detail = auroraDetail(report?.kp ?? null, report?.cloud ?? null);
  const percent = report?.percent === null || report?.percent === undefined ? "—" : `${report.percent}%`;
  const kpValue = report?.kp === null || report?.kp === undefined ? "尚無" : report.kp.toFixed(1);
  const cloudValue = report?.cloud === null || report?.cloud === undefined ? "尚無" : `${Math.round(report.cloud)}%`;
  if (!aurora) {
    return (
      <section className="hub-card mt-3 p-4" data-testid="live-aurora">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">{label}</p>
        <p className="m-0 mt-2 font-serif text-2xl text-[#13221c]">這天不在極光帶</p>
      </section>
    );
  }
  return (
    <section className="hub-card mt-3 p-4" data-testid="live-aurora">
      <div className="flex items-start justify-between gap-3">
        <p className="m-0 text-sm font-bold text-[#4b5b53]">{label}</p>
        <button type="button" className="info-btn" aria-expanded={open} aria-label="極光計算" onClick={() => setOpen(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="7.4" r="1.1" fill="currentColor" />
            <path d="M12 11.2v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {report?.percent === null || report?.percent === undefined ? (
        <>
          <p className="m-0 mt-2 font-serif text-2xl leading-snug text-[#13221c]">{report?.kp === null || report?.kp === undefined ? "這天還沒有極光指數" : "雲量還沒進預報"}</p>
          <p className="mt-1 text-sm font-bold text-[#4b5b53]">
            {report?.kp === null || report?.kp === undefined
              ? "NOAA 大約只預報 3 天，所以不拿今晚的指數來估這一晚。"
              : "有這一晚的 Kp，但雲量還沒有，先不估看到機率。"}
            {report?.cloud === null || report?.cloud === undefined ? "" : ` 雲量 ${Math.round(report.cloud)}%。`}
          </p>
        </>
      ) : (
        <>
          <p className="chance">{percent}</p>
          <p className="m-0 text-sm font-bold text-[#13221c]">看到極光機率</p>
        </>
      )}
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

function RoadCard({ road }: { road: NonNullable<DayLive["road"]> }) {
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
        {leg.via ? (
          <div className="flight-via">
            <span className="flight-via-line" aria-hidden="true" />
            <span className="flight-via-stop">{leg.via}</span>
            <span className="flight-via-line is-to" aria-hidden="true" />
          </div>
        ) : (
          <span className="flight-arrow" aria-hidden="true">→</span>
        )}
        <div className="flight-end is-arrive">
          <strong>{leg.arrive.code}</strong>
          <span>{leg.arrive.place}</span>
          <time>{leg.arrive.when}</time>
        </div>
      </div>
      {leg.carrier ? <p className="flight-line">{leg.carrier}</p> : null}
      {leg.warn ? <p className="flight-note">{leg.warn}</p> : null}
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
        <section key={group.title} className={group.title.startsWith("中段") ? "flight-group is-hop" : "flight-group"}>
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
  const pinned = pin?.mode === auto.mode ? pin : null;
  const open = pinned ? pinned.open : flightDetailsOpen(auto.mode);
  const active = pinned || pin === null ? (tab ?? auto.tab) : auto.tab;
  if (auto.mode === "done") return null;
  const outbound = FLIGHT_GROUPS.find((group) => group.title.startsWith("去程"));
  const hop = FLIGHT_GROUPS.find((group) => group.title.startsWith("中段"));
  const inbound = FLIGHT_GROUPS.find((group) => group.title.startsWith("回程"));
  const shown = (active === "back" ? [inbound] : [outbound, hop]).filter((group): group is NonNullable<typeof group> => Boolean(group));
  return (
    <>
      <CountdownBlock now={now} />
      <section className={open ? "hub-card flight-card mt-3" : "hub-card flight-card is-shut mt-3"} data-testid="flight-deck">
        <button type="button" className="flight-toggle" aria-expanded={open} onClick={() => setPin({ mode: auto.mode, open: !open })}>
          <span>航班資訊</span>
          <svg className={open ? "flight-chevron is-open" : "flight-chevron"} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {open ? (
          <div className="flight-body">
            <div className="mini-tabs" role="tablist" aria-label="航班">
              {([["out", "去程"], ["back", "回程"]] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={active === id} className={active === id ? "is-on" : undefined} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            <div className="mt-3"><FlightBoard groups={shown} /></div>
          </div>
        ) : null}
      </section>
    </>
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
    <section className="hub-card mt-4 p-4" data-testid="countdown">
      <p className="m-0 text-sm font-bold text-[#4b5b53]">{countdown.label}</p>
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

function DaySwitcher({ hub, onHub, date, today, fresh, onDate, onFresh }: { hub: HubState | null; onHub: (next: HubState) => void; date: string; today: string; fresh: string[]; onDate: (date: string) => void; onFresh: (dates: string[]) => void }) {
  const dates = uniqueTripDates();
  const current = dates.includes(date) ? date : (dates[0] ?? date);
  const index = Math.max(0, dates.indexOf(current));
  const startX = useRef(0);

  useEffect(() => {
    document.getElementById(`day-pill-${current}`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);

  function go(next: number) {
    const nextDate = dates[next];
    if (nextDate) onDate(nextDate);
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
              className={["day-pill", date === current ? "is-on" : "", fresh.includes(date) ? "is-fresh" : ""].filter(Boolean).join(" ")}
              onClick={() => onDate(date)}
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
        <DayCard date={current} hub={hub} onHub={onHub} today={current === today} fresh={fresh.includes(current)} onFresh={onFresh} />
      </div>
    </section>
  );
}

function DayCard({ date, hub, onHub, today = false, fresh = false, onFresh }: { date: string; hub: HubState | null; onHub: (next: HubState) => void; today?: boolean; fresh?: boolean; onFresh: (dates: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<(typeof PLAN_CATEGORIES)[number] | "住宿" | "自訂">("景點");
  const [customCategory, setCustomCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const stops = hub?.stops.filter((stop) => stop.date === date) ?? [];
  const lodging = stops.filter((stop) => stop.category === "住宿");
  const plans = stops.filter((stop) => stop.category !== "住宿");
  const overnight = sleepsOvernight(date);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setTime("");
    setNote("");
    setAddress("");
    setCategory("景點");
    setCustomCategory("");
    setError(null);
  }

  function openFresh(nextCategory: typeof category = "景點") {
    resetForm();
    setCategory(nextCategory);
    setOpen(true);
  }

  function openExisting(stop: { id: string; title: string; time: string | null; note: string | null; category: string; address?: string | null }) {
    setEditingId(stop.id);
    setTitle(stop.title);
    setTime(stop.time === UNSET_TIME || (stop.time && isChosenTime(stop.time)) ? stop.time : "");
    setNote(stop.note ?? "");
    setAddress(stop.address ?? "");
    if (stop.category === "景點" || stop.category === "吃飯" || stop.category === "交通" || stop.category === "住宿") {
      setCategory(stop.category);
      setCustomCategory("");
    } else {
      setCategory("自訂");
      setCustomCategory(stop.category);
    }
    setError(null);
    setOpen(true);
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const label = category === "自訂" ? customCategory.trim() : category;
      if (!label) {
        setError("請填分類");
        setPending(false);
        return;
      }
      const stay = category === "住宿";
      if (!stay && !isChosenTime(time)) {
        setError("請選時間");
        setPending(false);
        return;
      }
      const sentTime = stay && time !== UNSET_TIME && isChosenTime(time) ? time : stay ? null : time;
      if (hasTimeClash(stops.filter((item) => item.id !== editingId), { id: editingId ?? undefined, date, category: label, time: sentTime })) {
        setError(DUPLICATE_TIME_MESSAGE);
        setPending(false);
        return;
      }
      const body = { date, title, time: sentTime, note, address, category: label };
      onHub(await saveHub("/api/hub/stops", editingId ? { ...body, id: editingId } : body, editingId ? "PATCH" : "POST"));
      resetForm();
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "請再試一次");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className={["hub-card px-4 py-4", today ? "ring-2 ring-[#e7c87e]" : "", fresh ? "is-fresh" : ""].filter(Boolean).join(" ")} data-fresh={fresh ? "true" : undefined}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-lg font-bold text-[#13221c]">
          {formatDay(date)}
          {date === HINGE_DATE ? <span className="ml-2 text-xs font-bold text-[#8e1515]">轉場</span> : null}
        </h3>
        <div className="flex items-center gap-2">
        <ItineraryImport
          onHub={onHub}
          onFresh={onFresh}
          open={open}
          editing={Boolean(editingId)}
          onClose={() => setOpen(false)}
          manual={(
            <form onSubmit={(event) => void add(event)}>
              <label className="label" htmlFor={`stop-${date}`}>行程</label>
              <input id={`stop-${date}`} className="field" maxLength={60} value={title} onChange={(event) => setTitle(event.target.value)} required />
              {category === "住宿" ? (
                time && time !== UNSET_TIME && isChosenTime(time) ? <p className="field-hint">入住時間 {time}</p> : null
              ) : (
                <>
                  <label className="label mt-2" htmlFor={`time-${date}`}>時間</label>
                  <select id={`time-${date}`} className="field" value={time} onChange={(event) => setTime(event.target.value)} required>
                    <option value="">請選時間</option>
                    <option value={UNSET_TIME}>未定</option>
                    {time && time !== UNSET_TIME && !(TIME_SLOTS as readonly string[]).includes(time) ? <option value={time}>{time}</option> : null}
                    {TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                  </select>
                </>
              )}
              <p className="label mt-2">分類</p>
              <div className="choice-row">
                {PLAN_CATEGORIES.map((item) => (
                  <button key={item} type="button" className={category === item ? "choice is-on" : "choice"} onClick={() => setCategory(item)}>{item}</button>
                ))}
                <button type="button" className={category === "住宿" ? "choice is-on" : "choice"} onClick={() => setCategory("住宿")}>住宿</button>
                <button type="button" className={category === "自訂" ? "choice is-on" : "choice"} onClick={() => setCategory("自訂")}>自訂</button>
              </div>
              {category === "自訂" ? (
                <input className="field mt-2" maxLength={6} aria-label="自訂分類" placeholder="例如極光" value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} required />
              ) : null}
              <label className="label mt-2" htmlFor={`place-${date}`}>地點或地址</label>
              <input id={`place-${date}`} className="field" maxLength={80} value={address} onChange={(event) => setAddress(event.target.value)} />
              <label className="label mt-2" htmlFor={`note-${date}`}>備註或連結</label>
              <input id={`note-${date}`} className="field" maxLength={80} value={note} onChange={(event) => setNote(event.target.value)} />
              {error ? <p className="field-error" role="alert">{error}</p> : null}
              <button className="btn btn-ink btn-block mt-4" type="submit" disabled={pending}>{pending ? "…" : editingId ? "儲存" : "加入這天"}</button>
            </form>
          )}
        />
        <button type="button" className="chip-btn" onClick={() => openFresh()}>＋ 行程</button>
        </div>
      </div>
      {plans.length === 0 && lodging.length === 0 ? <p className="mt-2 text-sm font-bold text-[#4b5b53]">尚未安排</p> : null}
      <ul className="mt-3 grid gap-2">
        {plans.map((stop) => {
          const linked = noteLink(stop.note);
          return (
            <li key={stop.id} className="stop-row">
              <div className="min-w-0 flex-1">
                <p className="m-0 font-bold text-[#13221c]">
                  <span className={`stop-tag is-${stop.category}`}>{stop.category}</span>
                  {displayTime(stop.time)} {stop.title}
                </p>
                {stop.address ? <p className="mt-1 text-sm font-semibold text-[#4b5b53]">{stop.address}</p> : null}
                {linked.text ? <p className="mt-1 text-sm text-[#4b5b53]">{linked.text}</p> : null}
              </div>
              <div className="stop-actions">
                {linked.href ? (
                  <a className="icon-btn" href={linked.href} target="_blank" rel="noopener noreferrer" aria-label="開啟連結">
                    <LinkIcon />
                  </a>
                ) : null}
                <a className="icon-btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(linked.text || stop.title)}`} target="_blank" rel="noopener noreferrer" aria-label="導航">
                  <PinIcon />
                </a>
                <StopMenu onEdit={() => openExisting(stop)} onDelete={async () => onHub(await saveHub("/api/hub/stops", { id: stop.id }, "DELETE"))} />
              </div>
            </li>
          );
        })}
      </ul>
      {overnight || lodging.length > 0 ? <StayBlock lodging={lodging} onHub={onHub} onEdit={openExisting} onAdd={() => openFresh("住宿")} /> : null}
    </article>
  );
}

function StayBlock({
  lodging,
  onHub,
  onEdit,
  onAdd,
}: {
  lodging: { id: string; title: string; time: string | null; note: string | null; category: string; address?: string | null }[];
  onHub: (next: HubState) => void;
  onEdit: (stop: { id: string; title: string; time: string | null; note: string | null; category: string; address?: string | null }) => void;
  onAdd: () => void;
}) {
  return (
    <div className="stay-block" data-testid="stay-block">
      <div className="stay-row">
        <p className="stay-kicker">住宿</p>
        <button type="button" className="chip-btn is-gold" onClick={onAdd}>＋ 住宿</button>
      </div>
      {lodging.length === 0 ? <p className="stay-name">尚未填寫住宿</p> : null}
      {lodging.map((stop) => {
        const linked = noteLink(stop.note);
        return (
          <div key={stop.id} className="stay-row mt-2">
            <div className="min-w-0 flex-1">
              <p className="stay-name">{stop.time && stop.time !== UNSET_TIME && isChosenTime(stop.time) ? `${stop.time} ` : ""}{stop.title}</p>
              {stop.address ? <p className="stay-note">{stop.address}</p> : null}
              {linked.text ? <p className="stay-note">{linked.text}</p> : null}
            </div>
            <div className="stop-actions">
              {linked.href ? <a className="icon-btn is-gold" href={linked.href} target="_blank" rel="noopener noreferrer" aria-label="開啟連結"><LinkIcon /></a> : null}
              <a className="icon-btn is-gold" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address?.trim() || stayMapsQuery(stop.id, stop.title))}`} target="_blank" rel="noopener noreferrer" aria-label="地圖"><PinIcon /></a>
              <StopMenu onEdit={() => onEdit(stop)} onDelete={async () => onHub(await saveHub("/api/hub/stops", { id: stop.id }, "DELETE"))} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StopMenu({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="gear-menu-wrap" ref={ref}>
      <button type="button" className="icon-btn" aria-label="更多" data-testid="stop-menu" onClick={() => { setConfirm(false); setOpen((value) => !value); }}>⋯</button>
      {open ? (
        <div className="gear-menu" role="menu">
          {confirm ? (
            <div className="gear-menu-confirm">
              <p>確定刪除？</p>
              <button type="button" className="gear-menu-item" onClick={() => setConfirm(false)}>取消</button>
              <button type="button" className="gear-menu-item is-danger" onClick={() => { setOpen(false); void onDelete(); }}>刪除</button>
            </div>
          ) : (
            <>
              <button type="button" role="menuitem" className="gear-menu-item" onClick={() => { setOpen(false); onEdit(); }}>編輯</button>
              <button type="button" role="menuitem" className="gear-menu-item is-danger" onClick={() => setConfirm(true)}>刪除</button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M14 5h5v5M19 5l-9 9" />
      <path d="M12 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 7h16M9 7V5h6v2M8 7l1 13h6l1-13" />
    </svg>
  );
}
