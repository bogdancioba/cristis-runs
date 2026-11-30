import type { BackupReminderState } from './types';

/** Roughly once a month. */
export const BACKUP_INTERVAL_DAYS = 30;
export const SNOOZE_DAYS = 7;

/** Screens where the reminder must never appear (the runner is entering data). */
export function isDataEntryRoute(path: string): boolean {
  return path.startsWith('/adauga') || path.startsWith('/editeaza');
}

export interface ReminderInput {
  state: BackupReminderState;
  workoutCount: number;
  /** createdAt of the oldest workout record on this phone (ISO timestamp). */
  oldestRecordCreatedAt: string | null;
  now: Date;
}

/**
 * Pure decision: is a backup reminder due?
 * Checked when the app opens / returns to Home. No push notifications, no network.
 */
export function isBackupDue({ state, workoutCount, oldestRecordCreatedAt, now }: ReminderInput): boolean {
  if (!state.enabled) return false;
  if (workoutCount === 0) return false;
  if (state.snoozedUntil && now.getTime() < new Date(state.snoozedUntil).getTime()) return false;
  const base = state.lastBackupAt ?? oldestRecordCreatedAt;
  if (!base) return false;
  const days = (now.getTime() - new Date(base).getTime()) / 86_400_000;
  return days >= BACKUP_INTERVAL_DAYS;
}

export function markBackupDone(state: BackupReminderState, now: Date): BackupReminderState {
  return { ...state, lastBackupAt: now.toISOString(), snoozedUntil: null };
}

export function snoozeReminder(state: BackupReminderState, now: Date, days = SNOOZE_DAYS): BackupReminderState {
  return { ...state, snoozedUntil: new Date(now.getTime() + days * 86_400_000).toISOString() };
}

export function setReminderEnabled(state: BackupReminderState, enabled: boolean): BackupReminderState {
  return { ...state, enabled, snoozedUntil: null };
}

/** Days since the last backup (null = never). */
export function daysSinceBackup(state: BackupReminderState, now: Date): number | null {
  if (!state.lastBackupAt) return null;
  return Math.floor((now.getTime() - new Date(state.lastBackupAt).getTime()) / 86_400_000);
}
