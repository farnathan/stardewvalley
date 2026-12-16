/** 900 -> "9h", 610 -> "6h10", 2600 -> "2h" (madrugada). */
export function formatTime(t: number): string {
  const h = Math.floor(t / 100) % 24;
  const m = t % 100;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export function formatTimeRange(t: { start: number; end: number }): string {
  return `${formatTime(t.start)} às ${formatTime(t.end)}`;
}
