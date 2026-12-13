/** Always Celsius, with the unit visible. Open-Meteo is also requested in Celsius. */
export function formatCelsius(value: number): string {
  return `${Math.round(value)}°C`;
}

export function formatTaiwanDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export function exchangeReminder(date: string | null, budget: string | null): string | null {
  const parts: string[] = [];
  if (date) parts.push(formatTaiwanDate(date));
  if (budget) parts.push(`預算 ${budget}`);
  if (parts.length === 0) return null;
  return `交換提醒：${parts.join(" · ")}`;
}
