/** Dates are plain YYYY-MM-DD strings in Indian time, so "today" means the ASHA's today. */

const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

export const todayIST = (now: Date = new Date()): string => IST.format(now);

const toUTC = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number => Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86400000);

/** Month of pregnancy (1–9) counted from the last menstrual period. */
export function monthOfPregnancy(lmpDate: string, on: string = todayIST()): number {
  return Math.min(9, Math.max(1, Math.floor(daysBetween(lmpDate, on) / 30.4) + 1));
}

const HINDI_MONTHS = ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

/** "27 नवंबर" */
export function hindiDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${HINDI_MONTHS[m - 1]}`;
}
