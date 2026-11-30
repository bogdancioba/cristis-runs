/**
 * Form drafts (what the runner types) ↔ Workout records, plus validation with Romanian messages.
 * Kept pure so it can be unit-tested.
 */
import { isValidISODate, parseDecimal, parseIntStrict, todayISO } from './format';
import type { RaceType, RunType, Segment, SegmentType, Workout, WorkoutKind } from './types';
import { calcPace, newId, normalizeWorkout, RACE_TYPE_DISTANCE } from './workout';

export interface DurationDraft {
  h: string;
  m: string;
  s: string;
}

export interface SegmentDraft {
  id: string;
  type: SegmentType;
  customLabel: string;
  distance: string;
  unit: 'm' | 'km';
  min: string;
  sec: string;
  hr: string;
}

export interface WorkoutDraft {
  id: string | null;
  kind: WorkoutKind;
  date: string;
  location: string;
  distance: string;
  duration: DurationDraft;
  paceManual: boolean;
  paceMin: string;
  paceSec: string;
  hr: string;
  noHr: boolean;
  runType: RunType;
  elevation: string;
  notes: string;
  segments: SegmentDraft[];
  // race
  eventName: string;
  raceType: RaceType;
  position: string;
  participants: string;
  category: string;
  categoryPosition: string;
  photoIds: string[];
  createdAt: string | null;
  /** Old entry with no recorded time: the time may stay empty when editing. */
  timeUnknown?: boolean;
}

export function emptyDraft(kind: WorkoutKind, defaults: { location?: string; runType?: RunType; date?: string } = {}): WorkoutDraft {
  return {
    id: null,
    kind,
    date: defaults.date ?? todayISO(),
    location: defaults.location ?? '',
    distance: '',
    duration: { h: '', m: '', s: '' },
    paceManual: false,
    paceMin: '',
    paceSec: '',
    hr: '',
    noHr: false,
    runType: kind === 'race' ? 'race' : kind === 'interval' ? 'interval' : (defaults.runType ?? 'easy'),
    elevation: '',
    notes: '',
    segments: kind === 'interval' ? defaultSegments() : [],
    eventName: '',
    raceType: '10k',
    position: '',
    participants: '',
    category: '',
    categoryPosition: '',
    photoIds: [],
    createdAt: null,
  };
}

export function newSegmentDraft(type: SegmentType, distance = '', unit: 'm' | 'km' = type === 'warmup' || type === 'cooldown' ? 'km' : 'm'): SegmentDraft {
  return { id: newId(), type, customLabel: '', distance, unit, min: '', sec: '', hr: '' };
}

function defaultSegments(): SegmentDraft[] {
  return [newSegmentDraft('warmup', '2', 'km')];
}

/** "3 × 500 m rapid + 500 m recuperare" generator. */
export function repeatSegments(repeats: number, fastDist: string, fastUnit: 'm' | 'km', recDist: string, recUnit: 'm' | 'km', includeLastRecovery: boolean): SegmentDraft[] {
  const out: SegmentDraft[] = [];
  for (let i = 0; i < repeats; i++) {
    out.push(newSegmentDraft('fast', fastDist, fastUnit));
    if (recDist && (i < repeats - 1 || includeLastRecovery)) out.push(newSegmentDraft('recovery', recDist, recUnit));
  }
  return out;
}

export function durationToSec(d: DurationDraft): number | null {
  const parts = [d.h, d.m, d.s].map((x) => (x.trim() === '' ? 0 : parseIntStrict(x)));
  if (parts.some((p) => p == null)) return null;
  const [h, m, s] = parts as number[];
  return h * 3600 + m * 60 + s;
}

export function secToDuration(sec: number): DurationDraft {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return { h: h ? String(h) : '', m: String(m).padStart(h ? 2 : 1, '0'), s: String(s % 60).padStart(2, '0') };
}

export function segmentDistanceKm(sd: SegmentDraft): number | null {
  const v = parseDecimal(sd.distance);
  if (v == null) return null;
  return sd.unit === 'm' ? v / 1000 : v;
}

export function segmentDurationSec(sd: SegmentDraft): number | null {
  const m = sd.min.trim() === '' ? 0 : parseIntStrict(sd.min);
  const s = sd.sec.trim() === '' ? 0 : parseIntStrict(sd.sec);
  if (m == null || s == null) return null;
  return m * 60 + s;
}

/** Live auto-calculated pace for the run form. */
export function draftAutoPace(d: WorkoutDraft): number | null {
  const km = parseDecimal(d.distance);
  const sec = durationToSec(d.duration);
  if (km == null || sec == null) return null;
  return calcPace(sec, km);
}

export interface ValidationResult {
  errors: Record<string, string>;
  warnings: string[];
}

const MIN_PACE = 150; // 2:30 /km — faster than this is almost certainly a typo
const MAX_PACE = 20 * 60; // 20:00 /km

export function validateDraft(d: WorkoutDraft, today: string = todayISO()): ValidationResult {
  const errors: Record<string, string> = {};
  const warnings: string[] = [];

  if (!isValidISODate(d.date)) errors.date = 'Alege data alergării.';
  else if (d.date > today) errors.date = 'Data nu poate fi în viitor.';
  if (d.location.trim() === '') errors.location = 'Scrie unde ai alergat.';
  if (d.kind === 'race' && d.eventName.trim() === '') errors.eventName = 'Scrie numele concursului.';

  if (d.kind !== 'interval') {
    const km = parseDecimal(d.distance);
    if (km == null) errors.distance = 'Scrie distanța în kilometri, de exemplu 8,5.';
    else if (km <= 0) errors.distance = 'Distanța trebuie să fie mai mare decât 0.';
    else if (km > 300) errors.distance = 'Distanța pare prea mare. Verifică (în kilometri).';

    const sec = durationToSec(d.duration);
    const noTimeAllowed = d.timeUnknown === true && d.kind === 'run' && sec === 0;
    const m = parseIntStrict(d.duration.m || '0');
    const s = parseIntStrict(d.duration.s || '0');
    if (sec == null) errors.duration = 'Timpul conține caractere invalide.';
    else if (sec <= 0 && !noTimeAllowed) errors.duration = 'Scrie timpul total.';
    else if ((m ?? 0) > 59 && d.duration.h.trim() !== '') errors.duration = 'Minutele trebuie să fie între 0 și 59.';
    else if ((s ?? 0) > 59) errors.duration = 'Secundele trebuie să fie între 0 și 59.';

    if (d.paceManual) {
      const pm = parseIntStrict(d.paceMin);
      const ps = parseIntStrict(d.paceSec || '0');
      if (pm == null || ps == null || ps > 59 || pm * 60 + ps <= 0) errors.pace = 'Scrie ritmul ca minute și secunde pe km, de exemplu 5:18.';
    }

    if (!errors.distance && !errors.duration && km && sec) {
      const pace = sec / km;
      if (pace < MIN_PACE) errors.duration = 'Ritmul rezultat este sub 2:30 /km. Verifică distanța și timpul.';
      else if (pace > MAX_PACE) warnings.push('Ritmul rezultat este peste 20:00 /km. Verifică distanța și timpul.');
    }
  } else {
    if (d.segments.length === 0) errors.segments = 'Adaugă cel puțin un segment.';
    d.segments.forEach((sd, i) => {
      const km = segmentDistanceKm(sd);
      const sec = segmentDurationSec(sd);
      const sec2 = parseIntStrict(sd.sec || '0');
      if (km == null || km <= 0) errors[`seg-${sd.id}-distance`] = 'Distanța lipsește.';
      else if (km > 100) errors[`seg-${sd.id}-distance`] = 'Distanța pare prea mare.';
      if (sec == null || sec <= 0) errors[`seg-${sd.id}-time`] = 'Timpul lipsește.';
      else if ((sec2 ?? 0) > 59) errors[`seg-${sd.id}-time`] = 'Secunde între 0 și 59.';
      if (km && sec && sec / km < 120) errors[`seg-${sd.id}-time`] = 'Ritm sub 2:00 /km — verifică.';
      if (sd.hr.trim() !== '') {
        const hr = parseIntStrict(sd.hr);
        if (hr == null || hr < 30 || hr > 230) errors[`seg-${sd.id}-hr`] = 'Puls între 30 și 230.';
      }
      if (sd.type === 'custom' && sd.customLabel.trim() === '') errors[`seg-${sd.id}-label`] = 'Dă un nume segmentului.';
      void i;
    });
    if (Object.keys(errors).some((k) => k.startsWith('seg-'))) errors.segments = 'Completează distanța și timpul la fiecare segment.';
  }

  const hrRequired = d.kind === 'run' && !d.noHr;
  if (d.hr.trim() === '') {
    if (hrRequired) errors.hr = 'Scrie pulsul mediu sau bifează „Fără date de puls”.';
  } else {
    const hr = parseIntStrict(d.hr);
    if (hr == null || hr < 30 || hr > 230) errors.hr = 'Pulsul mediu trebuie să fie între 30 și 230 bpm.';
  }

  if (d.elevation.trim() !== '') {
    const el = parseIntStrict(d.elevation);
    if (el == null || el > 10000) errors.elevation = 'Urcarea se scrie în metri, între 0 și 10.000.';
  }
  for (const [key, label] of [
    ['position', 'Locul'],
    ['participants', 'Numărul de participanți'],
    ['categoryPosition', 'Locul la categorie'],
  ] as const) {
    const v = d[key];
    if (d.kind === 'race' && v.trim() !== '' && (parseIntStrict(v) == null || parseIntStrict(v) === 0)) errors[key] = `${label} trebuie să fie un număr întreg.`;
  }
  if (d.kind === 'race' && !errors.position && !errors.participants) {
    const p = parseIntStrict(d.position);
    const t = parseIntStrict(d.participants);
    if (p != null && t != null && p > t) errors.position = 'Locul nu poate fi mai mare decât numărul de participanți.';
  }
  return { errors, warnings };
}

/** Converts a valid draft to a normalized workout record (timestamps are set by the repository). */
export function draftToWorkout(d: WorkoutDraft): Workout {
  const hr = d.hr.trim() === '' || (d.kind === 'run' && d.noHr) ? null : parseIntStrict(d.hr);
  let segments: Segment[] = [];
  let distanceKm = parseDecimal(d.distance) ?? 0;
  let durationSec = durationToSec(d.duration) ?? 0;
  if (d.kind === 'interval') {
    segments = d.segments.map((sd) => ({
      id: sd.id,
      type: sd.type,
      customLabel: sd.type === 'custom' ? sd.customLabel.trim() : '',
      distanceKm: segmentDistanceKm(sd) ?? 0,
      durationSec: segmentDurationSec(sd) ?? 0,
      avgHr: sd.hr.trim() === '' ? null : parseIntStrict(sd.hr),
      inputUnit: sd.unit,
    }));
    distanceKm = 0;
    durationSec = 0;
  }
  const manualPace = d.kind !== 'interval' && d.paceManual ? (parseIntStrict(d.paceMin) ?? 0) * 60 + (parseIntStrict(d.paceSec || '0') ?? 0) : 0;
  const optInt = (v: string) => (v.trim() === '' ? null : parseIntStrict(v));
  return normalizeWorkout({
    id: d.id ?? newId(),
    kind: d.kind,
    date: d.date,
    location: d.location.trim(),
    distanceKm,
    durationSec,
    paceSecPerKm: manualPace,
    paceIsManual: manualPace > 0,
    avgHr: hr,
    runType: d.runType,
    elevationGainM: optInt(d.elevation),
    notes: d.notes.trim(),
    segments,
    race:
      d.kind === 'race'
        ? {
            eventName: d.eventName.trim(),
            raceType: d.raceType,
            position: optInt(d.position),
            totalParticipants: optInt(d.participants),
            category: d.category.trim(),
            categoryPosition: optInt(d.categoryPosition),
            photoIds: d.photoIds,
          }
        : null,
    createdAt: d.createdAt ?? '',
    updatedAt: '',
    deletedAt: null,
  });
}

export function workoutToDraft(w: Workout): WorkoutDraft {
  const pace = w.paceIsManual ? Math.round(w.paceSecPerKm) : null;
  return {
    id: w.id,
    kind: w.kind,
    date: w.date,
    location: w.location,
    distance: w.kind === 'interval' ? '' : String(w.distanceKm).replace('.', ','),
    duration: w.durationSec > 0 ? secToDuration(w.durationSec) : { h: '', m: '', s: '' },
    timeUnknown: w.durationSec === 0,
    paceManual: w.paceIsManual,
    paceMin: pace != null ? String(Math.floor(pace / 60)) : '',
    paceSec: pace != null ? String(pace % 60).padStart(2, '0') : '',
    hr: w.avgHr != null ? String(w.avgHr) : '',
    noHr: w.kind === 'run' && w.avgHr == null,
    runType: w.runType,
    elevation: w.elevationGainM != null ? String(w.elevationGainM) : '',
    notes: w.notes,
    segments: w.segments.map((s) => {
      const unit = s.inputUnit;
      const dist = unit === 'm' ? String(Math.round(s.distanceKm * 1000)) : String(s.distanceKm).replace('.', ',');
      return {
        id: s.id,
        type: s.type,
        customLabel: s.customLabel,
        distance: dist,
        unit,
        min: String(Math.floor(s.durationSec / 60)),
        sec: String(s.durationSec % 60).padStart(2, '0'),
        hr: s.avgHr != null ? String(s.avgHr) : '',
      };
    }),
    eventName: w.race?.eventName ?? '',
    raceType: w.race?.raceType ?? '10k',
    position: w.race?.position != null ? String(w.race.position) : '',
    participants: w.race?.totalParticipants != null ? String(w.race.totalParticipants) : '',
    category: w.race?.category ?? '',
    categoryPosition: w.race?.categoryPosition != null ? String(w.race.categoryPosition) : '',
    photoIds: w.race?.photoIds ?? [],
    createdAt: w.createdAt,
  };
}

/** Suggested distance when the runner picks a standard race type. */
export function raceTypeDefaultDistance(rt: RaceType): string {
  const km = RACE_TYPE_DISTANCE[rt];
  return km != null ? String(km).replace('.', ',') : '';
}

/** Possible duplicate: an official race and a normal run on the same day with a similar distance. */
export function findPossibleDuplicates(candidate: Workout, all: Workout[]): Workout[] {
  return all.filter(
    (w) =>
      w.id !== candidate.id &&
      !w.deletedAt &&
      w.date === candidate.date &&
      w.kind !== candidate.kind &&
      (w.kind === 'race' || candidate.kind === 'race') &&
      Math.abs(w.distanceKm - candidate.distanceKm) <= Math.max(0.5, candidate.distanceKm * 0.1),
  );
}
