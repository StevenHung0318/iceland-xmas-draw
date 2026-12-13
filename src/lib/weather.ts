export type HourSlot = {
  label: string;
  tempC: number | null;
  code: number | null;
  pop: number | null;
};

export type PlaceForecast = {
  id: string;
  tempC: number | null;
  code: number | null;
  condition: string;
  highC: number | null;
  lowC: number | null;
  feelsC: number | null;
  wind: number | null;
  precipMm: number | null;
  sunrise: string | null;
  sunset: string | null;
  hours: HourSlot[];
};

export type MeteoSlice = {
  utc_offset_seconds?: number;
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    precipitation?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    weather_code?: Array<number | null>;
    precipitation_probability?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    sunrise?: Array<string | null>;
    sunset?: Array<string | null>;
  };
};

export type SkyKind = "clear" | "part" | "cloud" | "fog" | "rain" | "snow" | "storm" | "unknown";

export function emptyForecast(id: string): PlaceForecast {
  return {
    id,
    tempC: null,
    code: null,
    condition: "尚無",
    highC: null,
    lowC: null,
    feelsC: null,
    wind: null,
    precipMm: null,
    sunrise: null,
    sunset: null,
    hours: [],
  };
}

export function skyKind(code: number | null): SkyKind {
  if (code === null || !Number.isFinite(code)) return "unknown";
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "part";
  if (code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if (code >= 95) return "storm";
  if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  return "unknown";
}

export function conditionLabel(code: number | null): string {
  const kind = skyKind(code);
  if (kind === "clear") return "晴";
  if (kind === "part") return "多雲時晴";
  if (kind === "cloud") return "陰";
  if (kind === "fog") return "霧";
  if (kind === "snow") return "雪";
  if (kind === "storm") return "雷雨";
  if (kind === "rain") return "雨";
  return "尚無";
}

/** Local clock as `YYYY-MM-DDTHH`, treating `offsetSeconds` as the place's UTC offset. */
export function localHourStamp(nowMs: number, offsetSeconds: number): string {
  return new Date(nowMs + offsetSeconds * 1000).toISOString().slice(0, 13);
}

function round(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

export function upcomingHours(
  times: string[],
  temps: Array<number | null | undefined>,
  codes: Array<number | null | undefined>,
  pops: Array<number | null | undefined>,
  fromStamp: string,
  count = 12,
): HourSlot[] {
  const slots: HourSlot[] = [];
  for (let index = 0; index < times.length && slots.length < count; index += 1) {
    const time = times[index];
    if (!time || time.slice(0, 13) < fromStamp) continue;
    const temp = temps[index];
    const code = codes[index];
    const pop = pops[index];
    slots.push({
      label: slots.length === 0 ? "現在" : time.slice(11, 13),
      tempC: round(temp),
      code: typeof code === "number" && Number.isFinite(code) ? code : null,
      pop: round(pop),
    });
  }
  return slots;
}

export function clockLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match?.[1] ?? null;
}

export function forecastFromMeteo(id: string, block: MeteoSlice | undefined, now: number): PlaceForecast {
  if (!block) return emptyForecast(id);
  const offset = typeof block.utc_offset_seconds === "number" ? block.utc_offset_seconds : 0;
  const stamp = localHourStamp(now, offset);
  const day = stamp.slice(0, 10);
  const days = block.daily?.time ?? [];
  const dayIndex = days.indexOf(day);
  const at = dayIndex >= 0 ? dayIndex : 0;
  const current = block.current;
  const code = round(current?.weather_code);
  return {
    id,
    tempC: round(current?.temperature_2m),
    code,
    condition: conditionLabel(code),
    highC: round(block.daily?.temperature_2m_max?.[at]),
    lowC: round(block.daily?.temperature_2m_min?.[at]),
    feelsC: round(current?.apparent_temperature),
    wind: round(current?.wind_speed_10m),
    precipMm: typeof current?.precipitation === "number" && Number.isFinite(current.precipitation) ? Math.round(current.precipitation * 10) / 10 : null,
    sunrise: clockLabel(block.daily?.sunrise?.[at]),
    sunset: clockLabel(block.daily?.sunset?.[at]),
    hours: upcomingHours(
      block.hourly?.time ?? [],
      block.hourly?.temperature_2m ?? [],
      block.hourly?.weather_code ?? [],
      block.hourly?.precipitation_probability ?? [],
      stamp,
    ),
  };
}
