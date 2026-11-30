import type { RaceType, RunType, Segment, SegmentType, Workout, WorkoutKind } from './types';

export const HALF_MARATHON_KM = 21.0975;
export const MARATHON_KM = 42.195;

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Fallback for non-secure contexts (e.g. testing over plain http on a LAN).
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Distances are stored with metre precision. */
export function roundKm(km: number): number {
  return Math.round(km * 1000) / 1000;
}

/** Pace = total time / distance (seconds per km). */
export function calcPace(durationSec: number, distanceKm: number): number | null {
  if (!(distanceKm > 0) || !(durationSec > 0)) return null;
  return durationSec / distanceKm;
}

/** Sum segment distances in whole metres to avoid floating-point drift (0.1 + 0.2 …). */
export function sumSegmentDistanceKm(segments: Segment[]): number {
  const metres = segments.reduce((acc, s) => acc + Math.round(s.distanceKm * 1000), 0);
  return metres / 1000;
}

export function sumSegmentDurationSec(segments: Segment[]): number {
  return segments.reduce((acc, s) => acc + Math.round(s.durationSec), 0);
}

/** Duration-weighted average HR across segments, only if every segment has HR. */
export function segmentsAvgHr(segments: Segment[]): number | null {
  if (segments.length === 0 || segments.some((s) => s.avgHr == null)) return null;
  const dur = sumSegmentDurationSec(segments);
  if (dur <= 0) return null;
  return Math.round(segments.reduce((acc, s) => acc + (s.avgHr as number) * s.durationSec, 0) / dur);
}

/**
 * Enforces the data-model invariants. Called on every save and on every import.
 *  - interval: distance & duration = sum of segments, pace always calculated
 *  - run / race: no segments
 *  - race: runType = 'race'; non-race: race = null
 */
export function normalizeWorkout(w: Workout): Workout {
  const out: Workout = { ...w, segments: w.segments ?? [], race: w.race ?? null };
  out.distanceKm = roundKm(out.distanceKm);
  out.durationSec = Math.round(out.durationSec);

  if (out.kind === 'interval') {
    out.segments = out.segments.map((s) => ({
      ...s,
      distanceKm: roundKm(s.distanceKm),
      durationSec: Math.round(s.durationSec),
      customLabel: s.customLabel ?? '',
      avgHr: s.avgHr ?? null,
    }));
    out.distanceKm = sumSegmentDistanceKm(out.segments);
    out.durationSec = sumSegmentDurationSec(out.segments);
    out.paceIsManual = false;
    out.runType = 'interval';
    out.race = null;
  } else {
    out.segments = [];
  }

  if (out.kind === 'race') {
    out.runType = 'race';
  } else {
    out.race = null;
  }

  if (!out.paceIsManual || !(out.paceSecPerKm > 0)) {
    out.paceIsManual = false;
    out.paceSecPerKm = calcPace(out.durationSec, out.distanceKm) ?? 0;
  }
  return out;
}

/** True pace from time / distance (ignores a manual override). Used for every aggregate. */
export function truePace(w: Workout): number | null {
  return calcPace(w.durationSec, w.distanceKm);
}

/** Pace shown for a single workout (manual override if the runner set one). */
export function displayPace(w: Workout): number | null {
  return w.paceSecPerKm > 0 ? w.paceSecPerKm : truePace(w);
}

export function isIntervalSession(w: Workout): boolean {
  return w.kind === 'interval' || w.runType === 'interval';
}

export function isActive(w: Workout): boolean {
  return w.deletedAt == null;
}

/** Chronological order: date, then creation time — stable for record progressions. */
export function compareChrono(a: Workout, b: Workout): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/* ---------------- Labels (Romanian) ---------------- */

export const KIND_LABEL: Record<WorkoutKind, string> = {
  run: 'Alergare',
  interval: 'Intervale',
  race: 'Concurs oficial',
};

export const RUN_TYPE_LABEL: Record<RunType, string> = {
  easy: 'Ușoară',
  long: 'Lungă',
  recovery: 'Recuperare',
  tempo: 'Tempo',
  interval: 'Intervale',
  race: 'Concurs',
  other: 'Altă',
};

export const RUN_TYPES_FOR_FORM: RunType[] = ['easy', 'long', 'recovery', 'tempo', 'interval', 'race', 'other'];

export const SEGMENT_TYPE_LABEL: Record<SegmentType, string> = {
  warmup: 'Încălzire',
  fast: 'Rapid',
  recovery: 'Recuperare',
  cooldown: 'Revenire',
  custom: 'Personalizat',
};

export const RACE_TYPE_LABEL: Record<RaceType, string> = {
  '5k': '5 km',
  '10k': '10 km',
  half: 'Semimaraton',
  marathon: 'Maraton',
  trail: 'Trail / montan',
  ultra: 'Ultramaraton',
  other: 'Altă distanță',
};

export const RACE_TYPE_DISTANCE: Partial<Record<RaceType, number>> = {
  '5k': 5,
  '10k': 10,
  half: HALF_MARATHON_KM,
  marathon: MARATHON_KM,
};

/** Display labels for segments: "Încălzire", "Interval 1", "Recuperare 1", "Revenire" — renumbered after reordering. */
export function segmentLabels(segments: Segment[]): string[] {
  let fast = 0;
  let rec = 0;
  const warmups = segments.filter((s) => s.type === 'warmup').length;
  const cooldowns = segments.filter((s) => s.type === 'cooldown').length;
  let wu = 0;
  let cd = 0;
  return segments.map((s) => {
    switch (s.type) {
      case 'fast':
        fast += 1;
        return `Interval ${fast}`;
      case 'recovery':
        rec += 1;
        return `Recuperare ${rec}`;
      case 'warmup':
        wu += 1;
        return warmups > 1 ? `Încălzire ${wu}` : 'Încălzire';
      case 'cooldown':
        cd += 1;
        return cooldowns > 1 ? `Revenire ${cd}` : 'Revenire';
      case 'custom':
        return s.customLabel.trim() || 'Segment';
    }
  });
}

export function workoutTitle(w: Workout): string {
  if (w.kind === 'race' && w.race?.eventName) return w.race.eventName;
  return w.location;
}

/** Summary of an interval session (all derived from segments). */
export interface IntervalSummary {
  totalDistanceKm: number;
  totalDurationSec: number;
  avgPace: number | null;
  fastCount: number;
  fastDistanceKm: number;
  fastDurationSec: number;
  fastAvgPace: number | null;
  recoveryDistanceKm: number;
  recoveryDurationSec: number;
  recoveryAvgPace: number | null;
  fastestIndex: number | null;
  fastestPace: number | null;
  segmentPaces: (number | null)[];
}

export function summarizeSegments(segments: Segment[]): IntervalSummary {
  const totalDistanceKm = sumSegmentDistanceKm(segments);
  const totalDurationSec = sumSegmentDurationSec(segments);
  const fast = segments.filter((s) => s.type === 'fast');
  const rec = segments.filter((s) => s.type === 'recovery');
  const fastDistanceKm = sumSegmentDistanceKm(fast);
  const fastDurationSec = sumSegmentDurationSec(fast);
  const recoveryDistanceKm = sumSegmentDistanceKm(rec);
  const recoveryDurationSec = sumSegmentDurationSec(rec);
  const segmentPaces = segments.map((s) => calcPace(s.durationSec, s.distanceKm));
  let fastestIndex: number | null = null;
  let fastestPace: number | null = null;
  segments.forEach((s, i) => {
    if (s.type !== 'fast' && s.type !== 'custom') return;
    const p = segmentPaces[i];
    if (p != null && (fastestPace == null || p < fastestPace)) {
      fastestPace = p;
      fastestIndex = i;
    }
  });
  return {
    totalDistanceKm,
    totalDurationSec,
    avgPace: calcPace(totalDurationSec, totalDistanceKm),
    fastCount: fast.length,
    fastDistanceKm,
    fastDurationSec,
    fastAvgPace: calcPace(fastDurationSec, fastDistanceKm),
    recoveryDistanceKm,
    recoveryDurationSec,
    recoveryAvgPace: calcPace(recoveryDurationSec, recoveryDistanceKm),
    fastestIndex,
    fastestPace,
    segmentPaces,
  };
}
