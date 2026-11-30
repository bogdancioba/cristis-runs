import {
  attachmentsFromBackup,
  buildBackup,
  planMerge,
  settingsAfterImport,
  type BackupFile,
} from './backup';
import {
  createSnapshot,
  getAllAttachments,
  getAllWorkouts,
  getSettings,
  getSnapshot,
  getWorkout,
  putWorkout,
  readEverything,
  replaceEverything,
  saveSettings,
  upsertMany,
} from './db';
import { markBackupDone } from './reminder';
import type { Workout } from './types';
import { newId, normalizeWorkout } from './workout';

/** Saves a new or edited workout. Invariants are enforced here, so the UI cannot store a broken record. */
export async function saveWorkout(input: Workout, now: Date = new Date()): Promise<Workout> {
  const existing = input.id ? await getWorkout(input.id) : undefined;
  const ts = now.toISOString();
  const w = normalizeWorkout({
    ...input,
    id: input.id || newId(),
    createdAt: existing?.createdAt || input.createdAt || ts,
    updatedAt: ts,
    deletedAt: null,
  });
  await putWorkout(w);
  return w;
}

/** Moves a workout to the trash. It disappears from every statistic immediately and can be restored. */
export async function moveToTrash(id: string, now: Date = new Date()): Promise<Workout | null> {
  const w = await getWorkout(id);
  if (!w) return null;
  const ts = now.toISOString();
  const updated = { ...w, deletedAt: ts, updatedAt: ts };
  await putWorkout(updated);
  return updated;
}

export async function restoreFromTrash(id: string, now: Date = new Date()): Promise<Workout | null> {
  const w = await getWorkout(id);
  if (!w) return null;
  const updated = { ...w, deletedAt: null, updatedAt: now.toISOString() };
  await putWorkout(updated);
  return updated;
}

export async function exportBackup(includePhotos: boolean, now: Date = new Date()): Promise<BackupFile> {
  return buildBackup(await readEverything(), { includePhotos, now });
}

/** Called after the runner exported a backup — records the time for the monthly reminder. */
export async function recordBackupDone(now: Date = new Date()): Promise<void> {
  const s = await getSettings();
  await saveSettings({ ...s, backupReminder: markBackupDone(s.backupReminder, now) });
}

export interface ImportResult {
  mode: 'merge' | 'replace';
  added: number;
  updated: number;
  unchanged: number;
  total: number;
  snapshotId: string;
}

/**
 * Imports a validated backup. A safety snapshot of the current data is always taken first,
 * so an import can be undone from Settings.
 */
export async function importBackup(backup: BackupFile, mode: 'merge' | 'replace', now: Date = new Date()): Promise<ImportResult> {
  const snapshotId = newId();
  await createSnapshot(mode === 'replace' ? 'Înainte de înlocuirea datelor cu un backup' : 'Înainte de importul unui backup', snapshotId, now);
  const currentSettings = await getSettings();
  const settings = settingsAfterImport(currentSettings, backup, mode);
  const attachments = attachmentsFromBackup(backup);

  if (mode === 'replace') {
    await replaceEverything({ workouts: backup.workouts, attachments, settings });
    return { mode, added: backup.workouts.length, updated: 0, unchanged: 0, total: backup.workouts.length, snapshotId };
  }

  const current = await getAllWorkouts();
  const plan = planMerge(current, backup.workouts);
  const existingAtt = new Set((await getAllAttachments()).map((a) => a.id));
  await upsertMany(plan.toWrite, attachments.filter((a) => !existingAtt.has(a.id)), settings);
  return {
    mode,
    added: plan.added,
    updated: plan.updated,
    unchanged: plan.unchanged,
    total: backup.workouts.length,
    snapshotId,
  };
}

/** Restores an automatic safety snapshot (the current state is snapshotted first, so this is reversible too). */
export async function restoreSnapshot(id: string, now: Date = new Date()): Promise<boolean> {
  const snap = await getSnapshot(id);
  if (!snap) return false;
  await createSnapshot('Înainte de restaurarea unei copii automate', newId(), now);
  await replaceEverything({ workouts: snap.workouts, attachments: snap.attachments, settings: snap.settings });
  return true;
}
