import type { RaceType, Segment, SegmentType, Workout } from '../lib/types';
import { newId, normalizeWorkout } from '../lib/workout';

let seq = 0;
function ts(): string {
  seq += 1;
  return new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString();
}

export function run(date: string, km: number, sec: number, extra: Partial<Workout> = {}): Workout {
  const t = ts();
  return normalizeWorkout({
    id: newId(),
    kind: 'run',
    date,
    location: 'Sibiu',
    distanceKm: km,
    durationSec: sec,
    paceSecPerKm: 0,
    paceIsManual: false,
    avgHr: 145,
    runType: 'easy',
    elevationGainM: null,
    notes: '',
    segments: [],
    race: null,
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
    ...extra,
  });
}

export function seg(type: SegmentType, km: number, sec: number, hr: number | null = null): Segment {
  return { id: newId(), type, customLabel: '', distanceKm: km, durationSec: sec, avgHr: hr, inputUnit: km < 1 ? 'm' : 'km' };
}

/** The example workout from the brief. */
export function exampleIntervalSegments(): Segment[] {
  return [
    seg('warmup', 2, 12 * 60),
    seg('fast', 0.5, 115),
    seg('recovery', 0.5, 180),
    seg('fast', 0.5, 110),
    seg('recovery', 0.5, 185),
    seg('fast', 0.5, 108),
    seg('cooldown', 1, 390),
  ];
}

export function intervalWorkout(date: string, segments: Segment[] = exampleIntervalSegments(), extra: Partial<Workout> = {}): Workout {
  const t = ts();
  return normalizeWorkout({
    id: newId(),
    kind: 'interval',
    date,
    location: 'Sibiu',
    // Deliberately wrong totals — normalizeWorkout must replace them with the segment sums.
    distanceKm: 999,
    durationSec: 1,
    paceSecPerKm: 0,
    paceIsManual: false,
    avgHr: null,
    runType: 'interval',
    elevationGainM: null,
    notes: '',
    segments,
    race: null,
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
    ...extra,
  });
}

export function race(date: string, raceType: RaceType, km: number, sec: number, name = 'Crosul Sibiului', extra: Partial<Workout> = {}): Workout {
  const t = ts();
  return normalizeWorkout({
    id: newId(),
    kind: 'race',
    date,
    location: 'Sibiu',
    distanceKm: km,
    durationSec: sec,
    paceSecPerKm: 0,
    paceIsManual: false,
    avgHr: null,
    runType: 'race',
    elevationGainM: null,
    notes: '',
    segments: [],
    race: { eventName: name, raceType, position: null, totalParticipants: null, category: '', categoryPosition: null, photoIds: [] },
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
    ...extra,
  });
}
