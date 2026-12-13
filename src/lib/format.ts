/** Always Celsius, with the unit visible. Open-Meteo is also requested in Celsius. */
export function formatCelsius(value: number): string {
  return `${Math.round(value)}°C`;
}

export function formatTaiwanDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return `${year}年${Number(month)}月${Number(day)}日`;
}

const NOTE_URL = /https?:\/\/[^\s<>"']+/i;

/** Pull the first web link out of a note so the row can show an icon instead of raw URL text. */
export function noteLink(note: string | null): { text: string; href: string | null } {
  if (!note) return { text: "", href: null };
  const match = note.match(NOTE_URL);
  if (!match?.[0]) return { text: note, href: null };
  const href = match[0].replace(/[),.;，。]+$/, "");
  const text = note.replace(match[0], "").replace(/\s+/g, " ").trim();
  return { text, href };
}

export function exchangeReminder(date: string | null, budget: string | null): string | null {
  const parts: string[] = [];
  if (date) parts.push(formatTaiwanDate(date));
  if (budget) parts.push(`預算 ${budget}`);
  if (parts.length === 0) return null;
  return `交換提醒：${parts.join(" · ")}`;
}
