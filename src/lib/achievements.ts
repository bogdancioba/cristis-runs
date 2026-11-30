import { dayDiffISO, monthKey, plural } from './format';
import type { Workout } from './types';
import { HALF_MARATHON_KM, MARATHON_KM, compareChrono, isIntervalSession } from './workout';

export type AchievementGroup = 'distance' | 'count' | 'race' | 'long' | 'interval' | 'time' | 'consistency';

export type AchievementIcon = 'route' | 'footprints' | 'flag' | 'medal' | 'trophy' | 'zap' | 'timer' | 'calendar' | 'flame' | 'mountain';

export interface AchievementDef {
  id: string;
  group: AchievementGroup;
  title: string;
  description: string;
  icon: AchievementIcon;
  /** Target for progress display (null = yes/no achievement). */
  target: number | null;
  unit?: 'km' | 'runs' | 'h' | 'days' | 'sessions';
}

export interface AchievementState extends AchievementDef {
  unlockedAt: string | null;
  /** Workout that unlocked it, when it is tied to one. */
  workoutId: string | null;
  progress: number;
}

/** Lifetime distance milestones (km). */
export const DISTANCE_MILESTONES = [10, 50, 100, 500, 1000, 2500, 5000, 10000];
const COUNT_MILESTONES = [1, 10, 50, 100, 250, 500, 1000];

const HALF_MIN = HALF_MARATHON_KM * 0.995;
const MARATHON_MIN = MARATHON_KM * 0.995;

function capitalizeFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmtThousands(n: number): string {
  return new Intl.NumberFormat('ro-RO').format(n);
}

export const ACHIEVEMENTS: AchievementDef[] = [
  ...DISTANCE_MILESTONES.map<AchievementDef>((km) => ({
    id: `dist-${km}`,
    group: 'distance',
    title: `Primii ${fmtThousands(km)} km`,
    description: `Ai strâns ${fmtThousands(km)} km în total.`,
    icon: 'route',
    target: km,
    unit: 'km',
  })),
  ...COUNT_MILESTONES.map<AchievementDef>((n) => ({
    id: `count-${n}`,
    group: 'count',
    title: n === 1 ? 'Prima alergare' : capitalizeFirst(plural(n, 'alergare', 'alergări')),
    description: n === 1 ? 'Ai notat prima alergare în jurnal.' : `Ai notat ${plural(n, 'alergare', 'alergări')}.`,
    icon: 'footprints',
    target: n,
    unit: 'runs',
  })),
  { id: 'race-first', group: 'race', title: 'Primul concurs oficial', description: 'Ai terminat primul concurs oficial.', icon: 'flag', target: null },
  { id: 'race-5k', group: 'race', title: 'Primul concurs de 5 km', description: 'Ai terminat un concurs oficial de 5 km.', icon: 'medal', target: null },
  { id: 'race-10k', group: 'race', title: 'Primul concurs de 10 km', description: 'Ai terminat un concurs oficial de 10 km.', icon: 'medal', target: null },
  { id: 'half', group: 'long', title: 'Primul semimaraton', description: 'Ai alergat cel puțin 21,1 km într-o singură ieșire.', icon: 'trophy', target: null },
  { id: 'marathon', group: 'long', title: 'Primul maraton', description: 'Ai alergat cel puțin 42,2 km într-o singură ieșire.', icon: 'trophy', target: null },
  { id: 'interval-1', group: 'interval', title: 'Primele intervale', description: 'Ai notat primul antrenament cu intervale.', icon: 'zap', target: 1, unit: 'sessions' },
  { id: 'interval-10', group: 'interval', title: '10 antrenamente cu intervale', description: 'Viteza se construiește cu răbdare.', icon: 'zap', target: 10, unit: 'sessions' },
  { id: 'interval-50', group: 'interval', title: '50 de antrenamente cu intervale', description: 'Un adevărat specialist al vitezei.', icon: 'zap', target: 50, unit: 'sessions' },
  { id: 'time-24', group: 'time', title: 'O zi întreagă', description: 'Ai adunat 24 de ore de alergare.', icon: 'timer', target: 24, unit: 'h' },
  { id: 'time-100', group: 'time', title: '100 de ore', description: 'Ai adunat 100 de ore de alergare.', icon: 'timer', target: 100, unit: 'h' },
  { id: 'streak-7', group: 'consistency', title: 'O săptămână fără pauză', description: 'Ai alergat 7 zile la rând.', icon: 'flame', target: 7, unit: 'days' },
  { id: 'streak-30', group: 'consistency', title: 'O lună fără pauză', description: 'Ai alergat 30 de zile la rând.', icon: 'flame', target: 30, unit: 'days' },
  { id: 'month-20days', group: 'consistency', title: '20 de zile într-o lună', description: 'Ai alergat în 20 de zile diferite ale aceleiași luni.', icon: 'calendar', target: 20, unit: 'days' },
  { id: 'month-200km', group: 'consistency', title: '200 km într-o lună', description: 'Ai strâns 200 km într-o singură lună.', icon: 'mountain', target: 200, unit: 'km' },
];

/**
 * Computes every achievement from the active workouts.
 * The unlock date is the date of the workout that crossed the threshold, so the
 * history stays correct after edits/deletes and after restoring a backup.
 */
export function computeAchievements(workouts: Workout[]): AchievementState[] {
  const chrono = [...workouts].sort(compareChrono);
  const unlocked = new Map<string, { date: string; workoutId: string | null }>();
  const progress = new Map<string, number>();
  const unlock = (id: string, date: string, workoutId: string | null) => {
    if (!unlocked.has(id)) unlocked.set(id, { date, workoutId });
  };

  let metres = 0;
  let count = 0;
  let intervals = 0;
  let seconds = 0;
  let maxDist = 0;
  const monthDays = new Map<string, Set<string>>();
  const monthKm = new Map<string, number>();
  let bestMonthDays = 0;
  let bestMonthKm = 0;

  for (const w of chrono) {
    metres += Math.round(w.distanceKm * 1000);
    count += 1;
    seconds += w.durationSec;
    maxDist = Math.max(maxDist, w.distanceKm);
    const km = metres / 1000;
    for (const m of DISTANCE_MILESTONES) if (km >= m) unlock(`dist-${m}`, w.date, w.id);
    for (const n of COUNT_MILESTONES) if (count >= n) unlock(`count-${n}`, w.date, w.id);
    if (isIntervalSession(w)) {
      intervals += 1;
      for (const n of [1, 10, 50]) if (intervals >= n) unlock(`interval-${n}`, w.date, w.id);
    }
    if (seconds >= 24 * 3600) unlock('time-24', w.date, w.id);
    if (seconds >= 100 * 3600) unlock('time-100', w.date, w.id);
    if (w.kind === 'race') {
      unlock('race-first', w.date, w.id);
      if (w.race?.raceType === '5k') unlock('race-5k', w.date, w.id);
      if (w.race?.raceType === '10k') unlock('race-10k', w.date, w.id);
    }
    const isHalfRace = w.kind === 'race' && (w.race?.raceType === 'half' || w.race?.raceType === 'marathon');
    const isMarathonRace = w.kind === 'race' && w.race?.raceType === 'marathon';
    if (w.distanceKm >= HALF_MIN || isHalfRace) unlock('half', w.date, w.id);
    if (w.distanceKm >= MARATHON_MIN || isMarathonRace) unlock('marathon', w.date, w.id);

    const mk = monthKey(w.date);
    const days = monthDays.get(mk) ?? new Set<string>();
    days.add(w.date);
    monthDays.set(mk, days);
    bestMonthDays = Math.max(bestMonthDays, days.size);
    if (days.size >= 20) unlock('month-20days', w.date, w.id);
    const mkm = (monthKm.get(mk) ?? 0) + w.distanceKm;
    monthKm.set(mk, mkm);
    bestMonthKm = Math.max(bestMonthKm, mkm);
    if (mkm >= 200 - 1e-9) unlock('month-200km', w.date, w.id);
  }

  // Streaks (calendar days)
  const days = [...new Set(chrono.map((w) => w.date))].sort();
  let run = 0;
  let bestStreak = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && dayDiffISO(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    if (run >= 7) unlock('streak-7', days[i], null);
    if (run >= 30) unlock('streak-30', days[i], null);
  }

  const km = metres / 1000;
  for (const m of DISTANCE_MILESTONES) progress.set(`dist-${m}`, km);
  for (const n of COUNT_MILESTONES) progress.set(`count-${n}`, count);
  for (const n of [1, 10, 50]) progress.set(`interval-${n}`, intervals);
  progress.set('time-24', seconds / 3600);
  progress.set('time-100', seconds / 3600);
  progress.set('streak-7', bestStreak);
  progress.set('streak-30', bestStreak);
  progress.set('month-20days', bestMonthDays);
  progress.set('month-200km', bestMonthKm);

  return ACHIEVEMENTS.map((def) => {
    const u = unlocked.get(def.id);
    return { ...def, unlockedAt: u?.date ?? null, workoutId: u?.workoutId ?? null, progress: progress.get(def.id) ?? (u ? 1 : 0) };
  });
}

/** Unlocked achievements, most recent first (the "achievements history"). */
export function achievementHistory(states: AchievementState[]): AchievementState[] {
  return states
    .filter((a) => a.unlockedAt)
    .sort((a, b) => (a.unlockedAt! < b.unlockedAt! ? 1 : a.unlockedAt! > b.unlockedAt! ? -1 : 0));
}

/** Next distance milestone not yet reached. */
export function nextDistanceMilestone(totalKm: number): number | null {
  return DISTANCE_MILESTONES.find((m) => totalKm < m) ?? null;
}
