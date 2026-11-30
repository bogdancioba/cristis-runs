/** Romanian formatting and parsing helpers. All numbers use ro-RO conventions (8,5 km). */

const LOCALE = 'ro-RO';

const nf = new Map<string, Intl.NumberFormat>();
function numberFormat(min: number, max: number): Intl.NumberFormat {
  const key = `${min}-${max}`;
  let f = nf.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max });
    nf.set(key, f);
  }
  return f;
}

export function formatNumber(n: number, maxDecimals = 0, minDecimals = 0): string {
  return numberFormat(minDecimals, maxDecimals).format(n);
}

/** Distance: 0–2 decimals, trailing zeros dropped ("8,5", "10", "21,1"). Large totals get 1 decimal max. */
export function formatKm(km: number, opts: { decimals?: number } = {}): string {
  const decimals = opts.decimals ?? (Math.abs(km) >= 1000 ? 0 : Math.abs(km) >= 100 ? 1 : 2);
  return formatNumber(roundTo(km, decimals), decimals);
}

export function roundTo(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Duration as clock: "45:00", "1:02:30". */
export function formatClock(totalSec: number): string {
  const s = Math.round(totalSec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** Duration in words for totals: "48 h 12 min", "45 min", "1 h". */
export function formatHoursMinutes(totalSec: number): string {
  const totalMin = Math.round(totalSec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${formatNumber(h)} h`;
  return `${formatNumber(h)} h ${m} min`;
}

/** Pace "5:18" (minutes:seconds per km). */
export function formatPace(secPerKm: number | null | undefined): string {
  if (secPerKm == null || !Number.isFinite(secPerKm) || secPerKm <= 0) return '-:--';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Difference of paces/times in seconds: "7 s", "1:05 min". */
export function formatSecondsDiff(sec: number): string {
  const s = Math.round(Math.abs(sec));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
}

export function formatHr(hr: number | null | undefined): string {
  if (hr == null || !Number.isFinite(hr)) return '–';
  return String(Math.round(hr));
}

/** Parse "8,5" or "8.5" → 8.5. Returns null for empty/invalid. */
export function parseDecimal(input: string): number | null {
  const t = input.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function parseIntStrict(input: string): number | null {
  const t = input.trim();
  if (t === '') return null;
  if (!/^\d+$/.test(t)) return null;
  return Number(t);
}

/* ---------------- Dates ---------------- */

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Parse YYYY-MM-DD as a LOCAL date (noon, so DST never shifts the day). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = parseISODate(iso);
  return toISODate(d) === iso;
}

export function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, 4));
}

export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const idx = y * 12 + (m - 1) + delta;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function daysBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / 86_400_000;
}

export function dayDiffISO(a: string, b: string): number {
  return Math.round(daysBetween(parseISODate(a), parseISODate(b)));
}

export function addDaysISO(iso: string, delta: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

const MONTHS = [
  'ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
  'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie',
];
const MONTHS_SHORT = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'];
const MONTHS_TINY = ['I', 'F', 'M', 'A', 'M', 'I', 'I', 'A', 'S', 'O', 'N', 'D'];
const WEEKDAYS = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function monthName(m: number): string {
  return MONTHS[m - 1];
}

export function monthShort(m: number): string {
  return MONTHS_SHORT[m - 1];
}

export function monthTiny(m: number): string {
  return MONTHS_TINY[m - 1];
}

/** "Noiembrie 2026" */
export function formatMonthKey(key: string, opts: { capital?: boolean; year?: boolean } = {}): string {
  const [y, m] = key.split('-').map(Number);
  const name = opts.capital === false ? MONTHS[m - 1] : capitalize(MONTHS[m - 1]);
  return opts.year === false ? name : `${name} ${y}`;
}

/** "nov. 2026" */
export function formatMonthKeyShort(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]} ${y}`;
}

/** "30 noiembrie 2026" */
export function formatDateLong(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "luni, 30 noiembrie 2026" */
export function formatDateWithWeekday(iso: string): string {
  const d = parseISODate(iso);
  return `${WEEKDAYS[d.getDay()]}, ${formatDateLong(iso)}`;
}

/** "30 nov. 2026" */
export function formatDateShort(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function weekdayShort(iso: string): string {
  return WEEKDAYS[parseISODate(iso).getDay()].slice(0, 3);
}

export function formatDateTime(isoTs: string): string {
  const d = new Date(isoTs);
  return `${formatDateLong(toISODate(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Relative day label: "azi", "ieri", or short date. */
export function relativeDay(iso: string, today: string = todayISO()): string {
  const diff = dayDiffISO(iso, today);
  if (diff === 0) return 'azi';
  if (diff === 1) return 'ieri';
  if (diff > 1 && diff < 7) return `acum ${diff} zile`;
  return formatDateShort(iso);
}

/* ---------------- Romanian plurals ---------------- */

/**
 * Romanian counting: 1 alergare · 2 alergări · 20 de alergări · 101 alergări · 120 de alergări.
 * Numbers whose last two digits are 00 or 20–99 take "de" (except 0).
 */
export function plural(n: number, one: string, many: string, opts: { showNumber?: boolean } = {}): string {
  const show = opts.showNumber !== false;
  const num = formatNumber(n);
  if (!Number.isInteger(n)) return show ? `${formatNumber(n, 1)} ${many}` : many;
  if (n === 1) return show ? `${num} ${one}` : one;
  const rest = Math.abs(n) % 100;
  const needsDe = n !== 0 && (rest === 0 || rest >= 20);
  const word = needsDe ? `de ${many}` : many;
  return show ? `${num} ${word}` : word;
}
