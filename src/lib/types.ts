/**
 * Cristis Runs — data model.
 *
 * Design rules (enforced by normalizeWorkout + tests):
 *  - Every logged activity is ONE `Workout` record (one row in IndexedDB).
 *  - Interval segments live INSIDE their parent workout (`segments`), never as
 *    separate records, so they can never be counted as extra workouts.
 *  - For interval workouts, distance and duration are always derived from the
 *    segments (sum), so totals are counted exactly once.
 *  - Official races are workouts with kind === 'race' — they count in overall
 *    statistics exactly once and can be filtered separately.
 *  - Every record carries id / createdAt / updatedAt / deletedAt (tombstone),
 *    which is what a future sync or cloud backup needs.
 */

export type WorkoutKind = 'run' | 'interval' | 'race';

export type RunType = 'easy' | 'long' | 'recovery' | 'tempo' | 'interval' | 'race' | 'other';

export type SegmentType = 'warmup' | 'fast' | 'recovery' | 'cooldown' | 'custom';

export type RaceType = '5k' | '10k' | 'half' | 'marathon' | 'trail' | 'ultra' | 'other';

export interface Segment {
  id: string;
  type: SegmentType;
  /** Only used when type === 'custom'. */
  customLabel: string;
  distanceKm: number;
  durationSec: number;
  avgHr: number | null;
  /** Unit the runner typed the distance in — only affects display. */
  inputUnit: 'm' | 'km';
}

export interface RaceInfo {
  eventName: string;
  raceType: RaceType;
  position: number | null;
  totalParticipants: number | null;
  category: string;
  categoryPosition: number | null;
  photoIds: string[];
}

export interface Workout {
  id: string;
  kind: WorkoutKind;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  location: string;
  distanceKm: number;
  durationSec: number;
  /** Pace shown for this workout (seconds per km). Auto-calculated unless paceIsManual. */
  paceSecPerKm: number;
  paceIsManual: boolean;
  avgHr: number | null;
  runType: RunType;
  elevationGainM: number | null;
  notes: string;
  /** Only for kind === 'interval'. Empty array otherwise. */
  segments: Segment[];
  /** Only for kind === 'race'. Null otherwise. */
  race: RaceInfo | null;
  createdAt: string;
  updatedAt: string;
  /** Soft-delete tombstone. Deleted workouts sit in the trash and are excluded from every statistic. */
  deletedAt: string | null;
}

export interface Attachment {
  id: string;
  workoutId: string;
  name: string;
  mime: string;
  blob: Blob;
  createdAt: string;
}

export type ThemeSetting = 'auto' | 'dark' | 'light';

export interface BackupReminderState {
  enabled: boolean;
  lastBackupAt: string | null;
  snoozedUntil: string | null;
}

export interface Settings {
  runnerName: string;
  homeCityId: string;
  monthlyGoalKm: number | null;
  theme: ThemeSetting;
  backupReminder: BackupReminderState;
  /** Achievements the runner has already been told about. null = not initialised yet. */
  seenAchievementIds: string[] | null;
}

export const DEFAULT_SETTINGS: Settings = {
  runnerName: 'Cristi',
  homeCityId: 'targu-mures',
  monthlyGoalKm: null,
  theme: 'auto',
  backupReminder: { enabled: true, lastBackupAt: null, snoozedUntil: null },
  seenAchievementIds: null,
};
