import { addMonths, dayDiffISO, monthKey, todayISO, yearOf } from './format';
import type { Workout } from './types';
import { compareChrono, displayPace, isActive, isIntervalSession, truePace } from './workout';

/** Runs shorter than this are ignored for "fastest average pace" (avoids a 300 m jog winning). */
export const FASTEST_PACE_MIN_KM = 1;

export interface Totals {
  count: number;
  distanceKm: number;
  durationSec: number;
  /** Total time / total distance of timed runs — never an average of paces. */
  avgPace: number | null;
  /** Time-weighted average of workouts that HAVE heart-rate data. Missing HR is never treated as 0. */
  avgHr: number | null;
  hrCount: number;
  avgDistanceKm: number | null;
  longest: Workout | null;
  fastest: Workout | null;
  intervalSessions: number;
  races: number;
  activeDays: number;
  elevationGainM: number;
}

export function activeWorkouts(all: Workout[]): Workout[] {
  return all.filter(isActive);
}

/**
 * Totals for a list of workouts. Each workout counts once; interval segments
 * are never iterated here, so they cannot be double-counted.
 */
export function computeTotals(workouts: Workout[]): Totals {
  let distanceMetres = 0;
  let timedMetres = 0;
  let durationSec = 0;
  let timedLongest: Workout | null = null;
  let hrWeighted = 0;
  let hrDuration = 0;
  let hrCount = 0;
  let longest: Workout | null = null;
  let fastest: Workout | null = null;
  let fastestPace = Infinity;
  let intervalSessions = 0;
  let races = 0;
  let elevation = 0;
  const days = new Set<string>();

  const sorted = [...workouts].sort(compareChrono);
  for (const w of sorted) {
    distanceMetres += Math.round(w.distanceKm * 1000);
    durationSec += w.durationSec;
    if (w.durationSec > 0) {
      timedMetres += Math.round(w.distanceKm * 1000);
      if (!timedLongest || w.distanceKm > timedLongest.distanceKm) timedLongest = w;
    }
    if (w.avgHr != null && w.avgHr > 0 && w.durationSec > 0) {
      hrWeighted += w.avgHr * w.durationSec;
      hrDuration += w.durationSec;
      hrCount += 1;
    }
    if (!longest || w.distanceKm > longest.distanceKm) longest = w;
    const p = displayPace(w);
    if (w.distanceKm >= FASTEST_PACE_MIN_KM && p != null && p < fastestPace) {
      fastestPace = p;
      fastest = w;
    }
    if (isIntervalSession(w)) intervalSessions += 1;
    if (w.kind === 'race') races += 1;
    if (w.elevationGainM != null) elevation += w.elevationGainM;
    days.add(w.date);
  }
  const distanceKm = distanceMetres / 1000;
  return {
    count: sorted.length,
    distanceKm,
    durationSec,
    // Pace only from runs that have a time (old untimed entries never distort it).
    avgPace: timedMetres > 0 && durationSec > 0 ? durationSec / (timedMetres / 1000) : null,
    avgHr: hrDuration > 0 ? hrWeighted / hrDuration : null,
    hrCount,
    avgDistanceKm: sorted.length > 0 ? distanceKm / sorted.length : null,
    // Untimed entries can be several runs noted together, so they never count as "longest".
    longest: timedLongest ?? longest,
    fastest,
    intervalSessions,
    races,
    activeDays: days.size,
    elevationGainM: elevation,
  };
}

export function inMonth(workouts: Workout[], key: string): Workout[] {
  return workouts.filter((w) => monthKey(w.date) === key);
}

export function inYear(workouts: Workout[], year: number): Workout[] {
  return workouts.filter((w) => yearOf(w.date) === year);
}

export function inRange(workouts: Workout[], fromISO: string, toISO: string): Workout[] {
  return workouts.filter((w) => w.date >= fromISO && w.date <= toISO);
}

export interface PeriodPoint {
  key: string;
  totals: Totals;
}

/** n consecutive months ending at endKey (inclusive), oldest first. */
export function monthlySeries(workouts: Workout[], endKey: string, n = 12): PeriodPoint[] {
  const byMonth = groupBy(workouts, (w) => monthKey(w.date));
  const out: PeriodPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addMonths(endKey, -i);
    out.push({ key, totals: computeTotals(byMonth.get(key) ?? []) });
  }
  return out;
}

export function yearMonthsSeries(workouts: Workout[], year: number): PeriodPoint[] {
  return monthlySeries(inYear(workouts, year), `${year}-12`, 12);
}

export function yearlySeries(workouts: Workout[]): PeriodPoint[] {
  const years = yearsWithData(workouts);
  if (years.length === 0) return [];
  const first = years[years.length - 1];
  const last = years[0];
  const byYear = groupBy(workouts, (w) => String(yearOf(w.date)));
  const out: PeriodPoint[] = [];
  for (let y = first; y <= last; y++) out.push({ key: String(y), totals: computeTotals(byYear.get(String(y)) ?? []) });
  return out;
}

/** Years that contain at least one workout, newest first. */
export function yearsWithData(workouts: Workout[]): number[] {
  return [...new Set(workouts.map((w) => yearOf(w.date)))].sort((a, b) => b - a);
}

export function monthsWithData(workouts: Workout[]): string[] {
  return [...new Set(workouts.map((w) => monthKey(w.date)))].sort().reverse();
}

export function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it);
    else m.set(k, [it]);
  }
  return m;
}

/** Month with the most kilometres (ties → earlier month). */
export function bestMonthByDistance(workouts: Workout[]): PeriodPoint | null {
  let best: PeriodPoint | null = null;
  for (const [key, ws] of [...groupBy(workouts, (w) => monthKey(w.date))].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const t = computeTotals(ws);
    if (!best || t.distanceKm > best.totals.distanceKm) best = { key, totals: t };
  }
  return best;
}

/** Month with the most workouts (ties → more km, then earlier). */
export function mostActiveMonth(workouts: Workout[]): PeriodPoint | null {
  let best: PeriodPoint | null = null;
  for (const [key, ws] of [...groupBy(workouts, (w) => monthKey(w.date))].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const t = computeTotals(ws);
    if (
      !best ||
      t.count > best.totals.count ||
      (t.count === best.totals.count && t.distanceKm > best.totals.distanceKm)
    )
      best = { key, totals: t };
  }
  return best;
}

/** Year with the most workouts (ties → more km). */
export function mostActiveYear(workouts: Workout[]): PeriodPoint | null {
  let best: PeriodPoint | null = null;
  for (const [key, ws] of [...groupBy(workouts, (w) => String(yearOf(w.date)))].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const t = computeTotals(ws);
    if (
      !best ||
      t.count > best.totals.count ||
      (t.count === best.totals.count && t.distanceKm > best.totals.distanceKm)
    )
      best = { key, totals: t };
  }
  return best;
}

export function firstWorkout(workouts: Workout[]): Workout | null {
  if (workouts.length === 0) return null;
  return [...workouts].sort(compareChrono)[0];
}

export function recentWorkouts(workouts: Workout[], n: number): Workout[] {
  return [...workouts].sort((a, b) => -compareChrono(a, b)).slice(0, n);
}

/* ---------------- Comparisons ---------------- */

export interface YearComparison {
  year: number;
  prevYear: number;
  /** 'full' = whole years; 'to-date' = same period (1 Jan → same day) for the current year. */
  mode: 'full' | 'to-date';
  throughDate: string | null;
  distanceKm: number;
  prevDistanceKm: number;
  diffKm: number;
  count: number;
  prevCount: number;
  /** Records only start part-way through the previous year → comparison is partial. */
  partial: boolean;
  firstRecordDate: string;
}

/**
 * Year-over-year comparison. Only returned when the previous year actually has data.
 * For the current year the comparison is "to date" (same calendar span), so a half-finished
 * year is never compared with a complete one.
 */
export function compareWithPreviousYear(workouts: Workout[], year: number, today: string = todayISO()): YearComparison | null {
  const prevYear = year - 1;
  const prevAll = inYear(workouts, prevYear);
  if (prevAll.length === 0) return null;
  const first = firstWorkout(workouts);
  if (!first) return null;
  const currentYear = yearOf(today);
  let cur: Workout[];
  let prev: Workout[];
  let mode: YearComparison['mode'] = 'full';
  let throughDate: string | null = null;
  if (year === currentYear) {
    mode = 'to-date';
    const md = today.slice(5);
    // 29 Feb → 28 Feb in a non-leap previous year
    const prevEnd = `${prevYear}-${md === '02-29' ? '02-28' : md}`;
    cur = inRange(workouts, `${year}-01-01`, today);
    prev = inRange(workouts, `${prevYear}-01-01`, prevEnd);
    throughDate = today;
  } else if (year > currentYear) {
    return null;
  } else {
    cur = inYear(workouts, year);
    prev = prevAll;
  }
  const c = computeTotals(cur);
  const p = computeTotals(prev);
  return {
    year,
    prevYear,
    mode,
    throughDate,
    distanceKm: c.distanceKm,
    prevDistanceKm: p.distanceKm,
    diffKm: c.distanceKm - p.distanceKm,
    count: c.count,
    prevCount: p.count,
    partial: first.date > `${prevYear}-01-31`,
    firstRecordDate: first.date,
  };
}

export interface MonthComparison {
  key: string;
  prevKey: string;
  distanceKm: number;
  prevDistanceKm: number;
  /** Percentage change; null when the previous month had 0 km. */
  pct: number | null;
  /** For the month in progress: compared with the same days of the previous month. */
  throughDay: number | null;
}

export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * Month vs previous month — only when records already existed in the previous month.
 * A month still in progress is compared with the same days of the previous month (1 → today),
 * so an unfinished month never looks like a drop.
 */
export function compareWithPreviousMonth(workouts: Workout[], key: string, today: string = todayISO()): MonthComparison | null {
  const prevKey = addMonths(key, -1);
  const first = firstWorkout(workouts);
  if (!first || monthKey(first.date) > prevKey) return null;
  let cur = inMonth(workouts, key);
  let prev = inMonth(workouts, prevKey);
  let throughDay: number | null = null;
  if (key === monthKey(today)) {
    const day = Number(today.slice(8, 10));
    if (day < daysInMonth(key)) {
      throughDay = day;
      cur = cur.filter((w) => Number(w.date.slice(8, 10)) <= day);
      prev = prev.filter((w) => Number(w.date.slice(8, 10)) <= day);
    }
  }
  const c = computeTotals(cur);
  const p = computeTotals(prev);
  return {
    key,
    prevKey,
    distanceKm: c.distanceKm,
    prevDistanceKm: p.distanceKm,
    pct: p.distanceKm > 0 ? ((c.distanceKm - p.distanceKm) / p.distanceKm) * 100 : null,
    throughDay,
  };
}

/* ---------------- Streaks ---------------- */

/** Current streak of consecutive days with at least one workout (today or yesterday counts as "alive"). */
export function currentStreak(workouts: Workout[], today: string = todayISO()): number {
  const days = [...new Set(workouts.map((w) => w.date))].filter((d) => d <= today).sort().reverse();
  if (days.length === 0) return 0;
  if (dayDiffISO(days[0], today) > 1) return 0;
  let streak = 1;
  for (let i = 1; i < days.length; i++) {
    if (dayDiffISO(days[i], days[i - 1]) === 1) streak += 1;
    else break;
  }
  return streak;
}

export function longestStreak(workouts: Workout[]): { length: number; endDate: string | null } {
  const days = [...new Set(workouts.map((w) => w.date))].sort();
  let best = 0;
  let bestEnd: string | null = null;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && dayDiffISO(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    if (run > best) {
      best = run;
      bestEnd = days[i];
    }
  }
  return { length: best, endDate: bestEnd };
}

/** Pace for a list of workouts using true time/distance (never averaging paces). */
export function aggregatePace(workouts: Workout[]): number | null {
  const t = computeTotals(workouts);
  return t.avgPace;
}

export { truePace };
