import { monthKey, yearOf } from './format';
import { computeTotals, groupBy } from './stats';
import type { RaceType, Workout } from './types';
import { HALF_MARATHON_KM, MARATHON_KM, calcPace, compareChrono, segmentLabels } from './workout';

/**
 * Personal records.
 *
 * A distance record (1 km, 5 km …) only uses a REAL measurement of that distance:
 *  - an official race of that distance (by race type), or
 *  - a training run / fast interval segment whose recorded distance is within
 *    −0.5 % … +2.5 % of the target.
 * A longer run is NEVER split into an estimated 5 km time from its average pace.
 */
export const DISTANCE_TOLERANCE_UNDER = 0.005;
export const DISTANCE_TOLERANCE_OVER = 0.025;
/** Shortest segment considered for "fastest interval" (by pace). */
export const FASTEST_INTERVAL_MIN_KM = 0.2;

export type PerfSource = 'race' | 'training' | 'interval';

export interface Performance {
  workoutId: string;
  date: string;
  location: string;
  /** e.g. race name or "Interval 2". */
  label: string;
  source: PerfSource;
  distanceKm: number;
  timeSec: number;
  pace: number;
  /** Ordering key inside the same day. */
  order: string;
}

export interface Progression<T> {
  current: T;
  previous: T | null;
  /** All record-breaking entries in chronological order (oldest first). */
  history: T[];
}

export function matchesDistance(km: number, target: number): boolean {
  return km >= target * (1 - DISTANCE_TOLERANCE_UNDER) && km <= target * (1 + DISTANCE_TOLERANCE_OVER);
}

export interface DistanceTarget {
  id: '1k' | '5k' | '10k' | 'half' | 'marathon';
  km: number;
  label: string;
  raceType: RaceType | null;
}

export const DISTANCE_TARGETS: DistanceTarget[] = [
  { id: '1k', km: 1, label: '1 km', raceType: null },
  { id: '5k', km: 5, label: '5 km', raceType: '5k' },
  { id: '10k', km: 10, label: '10 km', raceType: '10k' },
  { id: 'half', km: HALF_MARATHON_KM, label: 'Semimaraton', raceType: 'half' },
  { id: 'marathon', km: MARATHON_KM, label: 'Maraton', raceType: 'marathon' },
];

/** Progression of strictly-better values (lower is better when `lowerIsBetter`). */
export function progression<T>(items: T[], value: (t: T) => number, lowerIsBetter: boolean): Progression<T> | null {
  const history: T[] = [];
  let best: number | null = null;
  for (const it of items) {
    const v = value(it);
    if (!Number.isFinite(v)) continue;
    if (best == null || (lowerIsBetter ? v < best : v > best)) {
      best = v;
      history.push(it);
    }
  }
  if (history.length === 0) return null;
  return { current: history[history.length - 1], previous: history.length > 1 ? history[history.length - 2] : null, history };
}

/** All real performances at a given target distance, oldest first. */
export function performancesAt(workouts: Workout[], target: DistanceTarget): { race: Performance[]; training: Performance[] } {
  const race: Performance[] = [];
  const training: Performance[] = [];
  for (const w of [...workouts].sort(compareChrono)) {
    if (w.kind === 'race' && w.race) {
      const rt = w.race.raceType;
      const qualifies =
        (target.raceType != null && rt === target.raceType) || (rt === 'other' && matchesDistance(w.distanceKm, target.km));
      if (qualifies && w.durationSec > 0) {
        race.push({
          workoutId: w.id,
          date: w.date,
          location: w.location,
          label: w.race.eventName || w.location,
          source: 'race',
          distanceKm: w.distanceKm,
          timeSec: w.durationSec,
          pace: w.durationSec / w.distanceKm,
          order: `${w.createdAt}`,
        });
      }
    } else if (w.kind === 'run') {
      if (matchesDistance(w.distanceKm, target.km) && w.durationSec > 0) {
        training.push({
          workoutId: w.id,
          date: w.date,
          location: w.location,
          label: w.location,
          source: 'training',
          distanceKm: w.distanceKm,
          timeSec: w.durationSec,
          pace: w.durationSec / w.distanceKm,
          order: `${w.createdAt}`,
        });
      }
    } else if (w.kind === 'interval') {
      const labels = segmentLabels(w.segments);
      w.segments.forEach((s, i) => {
        if ((s.type === 'fast' || s.type === 'custom') && matchesDistance(s.distanceKm, target.km) && s.durationSec > 0) {
          training.push({
            workoutId: w.id,
            date: w.date,
            location: w.location,
            label: labels[i],
            source: 'interval',
            distanceKm: s.distanceKm,
            timeSec: s.durationSec,
            pace: s.durationSec / s.distanceKm,
            order: `${w.createdAt}-${String(i).padStart(3, '0')}`,
          });
        }
      });
    }
  }
  return { race, training };
}

export interface DistanceRecord {
  target: DistanceTarget;
  race: Progression<Performance> | null;
  training: Progression<Performance> | null;
  /** Best of race and training. */
  best: Performance | null;
}

export function distanceRecords(workouts: Workout[]): DistanceRecord[] {
  return DISTANCE_TARGETS.map((target) => {
    const { race, training } = performancesAt(workouts, target);
    const r = progression(race, (p) => p.timeSec, true);
    const t = progression(training, (p) => p.timeSec, true);
    let best: Performance | null = null;
    for (const p of [r?.current, t?.current]) if (p && (!best || p.timeSec < best.timeSec)) best = p;
    return { target, race: r, training: t, best };
  });
}

/** Fast/custom interval segments, oldest first. */
export function intervalPerformances(workouts: Workout[]): Performance[] {
  const out: Performance[] = [];
  for (const w of [...workouts].sort(compareChrono)) {
    if (w.kind !== 'interval') continue;
    const labels = segmentLabels(w.segments);
    w.segments.forEach((s, i) => {
      if (s.type !== 'fast' && s.type !== 'custom') return;
      const pace = calcPace(s.durationSec, s.distanceKm);
      if (pace == null) return;
      out.push({
        workoutId: w.id,
        date: w.date,
        location: w.location,
        label: labels[i],
        source: 'interval',
        distanceKm: s.distanceKm,
        timeSec: s.durationSec,
        pace,
        order: `${w.createdAt}-${String(i).padStart(3, '0')}`,
      });
    });
  }
  return out;
}

export interface PeriodRecordEntry {
  key: string;
  value: number;
}

export interface AllRecords {
  distances: DistanceRecord[];
  longestRun: Progression<Workout> | null;
  fastestInterval: Progression<Performance> | null;
  fastest500Interval: Progression<Performance> | null;
  fastest1kInterval: Progression<Performance> | null;
  highestMonthlyDistance: Progression<PeriodRecordEntry> | null;
  highestYearlyDistance: Progression<PeriodRecordEntry> | null;
  mostRunsInMonth: Progression<PeriodRecordEntry> | null;
}

/** Everything is derived from the active workouts — editing or deleting a workout updates records automatically. */
export function computeRecords(workouts: Workout[]): AllRecords {
  const chrono = [...workouts].sort(compareChrono);
  const intervals = intervalPerformances(chrono);

  const months = [...groupBy(chrono, (w) => monthKey(w.date))].sort(([a], [b]) => (a < b ? -1 : 1));
  const years = [...groupBy(chrono, (w) => String(yearOf(w.date)))].sort(([a], [b]) => (a < b ? -1 : 1));
  const monthDist = months.map(([key, ws]) => ({ key, value: computeTotals(ws).distanceKm }));
  const monthCount = months.map(([key, ws]) => ({ key, value: ws.length }));
  const yearDist = years.map(([key, ws]) => ({ key, value: computeTotals(ws).distanceKm }));

  return {
    distances: distanceRecords(chrono),
    longestRun: progression(chrono.filter((w) => w.durationSec > 0), (w) => w.distanceKm, false),
    fastestInterval: progression(
      intervals.filter((p) => p.distanceKm >= FASTEST_INTERVAL_MIN_KM),
      (p) => p.pace,
      true,
    ),
    fastest500Interval: progression(
      intervals.filter((p) => matchesDistance(p.distanceKm, 0.5)),
      (p) => p.timeSec,
      true,
    ),
    fastest1kInterval: progression(
      intervals.filter((p) => matchesDistance(p.distanceKm, 1)),
      (p) => p.timeSec,
      true,
    ),
    highestMonthlyDistance: progression(monthDist, (e) => e.value, false),
    highestYearlyDistance: progression(yearDist, (e) => e.value, false),
    mostRunsInMonth: progression(monthCount, (e) => e.value, false),
  };
}

/** Which records a given workout currently holds (for badges on the detail screen). */
export function recordsHeldBy(records: AllRecords, workoutId: string): string[] {
  const out: string[] = [];
  for (const d of records.distances) {
    if (d.race?.current.workoutId === workoutId) out.push(`Record ${d.target.label} (concurs)`);
    if (d.training?.current.workoutId === workoutId) out.push(`Record ${d.target.label} (antrenament)`);
  }
  if (records.longestRun?.current.id === workoutId) out.push('Cea mai lungă alergare');
  if (records.fastestInterval?.current.workoutId === workoutId) out.push('Cel mai rapid interval');
  if (records.fastest500Interval?.current.workoutId === workoutId) out.push('Cel mai rapid interval de 500 m');
  if (records.fastest1kInterval?.current.workoutId === workoutId) out.push('Cel mai rapid interval de 1 km');
  return out;
}
