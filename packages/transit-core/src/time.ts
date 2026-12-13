/** 時刻と日付の扱い。時刻は「運行日の 0 時からの秒」。24:00 を超える値（25:10 など）もそのまま。 */

/** "HH:MM" か "HH:MM:SS"（H は 24 以上も可）を秒に。空なら null。形が変なら例外。 */
export function parseTime(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  const m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (!m) throw new Error(`時刻の形が読めません: "${s}"`);
  const h = Number(m[1]);
  const mi = Number(m[2]);
  const se = m[3] ? Number(m[3]) : 0;
  if (mi > 59 || se > 59) throw new Error(`時刻の形が読めません: "${s}"`);
  return h * 3600 + mi * 60 + se;
}

/** 秒を "HH:MM:SS" に（24 時を超えても 25:10:00 のように出す）。 */
export function formatTime(sec: number): string {
  const sign = sec < 0 ? "-" : "";
  const a = Math.abs(sec);
  const h = Math.floor(a / 3600);
  const m = Math.floor((a % 3600) / 60);
  const s = a % 60;
  return `${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 時刻の入力（"07:30"・"25:10"・秒の数）を秒に。 */
export function toSeconds(t: string | number): number {
  if (typeof t === "number") {
    if (!Number.isFinite(t)) throw new Error(`時刻が数ではありません: ${t}`);
    return Math.round(t);
  }
  const v = parseTime(t);
  if (v === null) throw new Error("時刻が空です");
  return v;
}

/** "2026-11-09" か "20261109" を "20261109" に。実在しない日は例外。 */
export function normalizeDate(d: string): string {
  const t = d.trim();
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(t);
  if (!m) throw new Error(`日付の形が読めません: "${d}"`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, da));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da) {
    throw new Error(`実在しない日付です: "${d}"`);
  }
  return `${m[1]}${m[2]}${m[3]}`;
}

/** "20261109" を "2026-11-09" に。 */
export function isoDate(yyyymmdd: string): string {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** "20261109" の曜日（時差の影響なし）。 */
export function weekdayOf(yyyymmdd: string): Weekday {
  const y = Number(yyyymmdd.slice(0, 4));
  const mo = Number(yyyymmdd.slice(4, 6));
  const da = Number(yyyymmdd.slice(6, 8));
  return WEEKDAYS[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()]!;
}
