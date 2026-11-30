import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, type Attachment, type Settings, type Workout } from './types';

export const DB_NAME = 'cristis-runs';
export const DB_VERSION = 1;
/** Deleted workouts stay restorable in the trash for this long. */
export const TRASH_RETENTION_DAYS = 30;
const MAX_SNAPSHOTS = 3;

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: string;
  workouts: Workout[];
  settings: Settings;
  attachments: Attachment[];
}

interface RunsDB extends DBSchema {
  workouts: { key: string; value: Workout; indexes: { date: string; updatedAt: string } };
  attachments: { key: string; value: Attachment; indexes: { workoutId: string } };
  meta: { key: string; value: { key: string; value: unknown } };
  snapshots: { key: string; value: Snapshot };
}

let dbPromise: Promise<IDBPDatabase<RunsDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<RunsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RunsDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // Versioned migrations — add `if (oldVersion < 2) {...}` blocks for future schema changes.
        if (oldVersion < 1) {
          const w = db.createObjectStore('workouts', { keyPath: 'id' });
          w.createIndex('date', 'date');
          w.createIndex('updatedAt', 'updatedAt');
          const a = db.createObjectStore('attachments', { keyPath: 'id' });
          a.createIndex('workoutId', 'workoutId');
          db.createObjectStore('meta', { keyPath: 'key' });
          db.createObjectStore('snapshots', { keyPath: 'id' });
        }
      },
      blocked() {
        console.warn('Cristis Runs: database upgrade blocked by another open tab');
      },
    });
  }
  return dbPromise;
}

/** Tests only: forget the cached connection. */
export async function closeDbForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

/* ---------------- Workouts ---------------- */

export async function getAllWorkouts(): Promise<Workout[]> {
  return (await getDb()).getAll('workouts');
}

export async function getWorkout(id: string): Promise<Workout | undefined> {
  return (await getDb()).get('workouts', id);
}

export async function putWorkout(w: Workout): Promise<void> {
  await (await getDb()).put('workouts', w);
}

/** Permanently removes a workout and its photos. */
export async function purgeWorkout(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['workouts', 'attachments'], 'readwrite');
  await tx.objectStore('workouts').delete(id);
  const keys = await tx.objectStore('attachments').index('workoutId').getAllKeys(id);
  await Promise.all(keys.map((k) => tx.objectStore('attachments').delete(k)));
  await tx.done;
}

/** Removes trashed workouts older than the retention window. Returns how many were purged. */
export async function purgeExpiredTrash(now: Date = new Date()): Promise<number> {
  const all = await getAllWorkouts();
  const limit = now.getTime() - TRASH_RETENTION_DAYS * 86_400_000;
  const expired = all.filter((w) => w.deletedAt && new Date(w.deletedAt).getTime() < limit);
  for (const w of expired) await purgeWorkout(w.id);
  return expired.length;
}

/* ---------------- Settings ---------------- */

export function normalizeSettings(raw: Partial<Settings> | undefined | null): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  s.backupReminder = { ...DEFAULT_SETTINGS.backupReminder, ...(raw?.backupReminder ?? {}) };
  return s;
}

export async function getSettings(): Promise<Settings> {
  const row = await (await getDb()).get('meta', 'settings');
  return normalizeSettings(row?.value as Partial<Settings> | undefined);
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await getDb()).put('meta', { key: 'settings', value: s });
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await (await getDb()).get('meta', key);
  return row?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await (await getDb()).put('meta', { key, value });
}

/* ---------------- Attachments (race photos / certificates) ---------------- */

export async function putAttachment(a: Attachment): Promise<void> {
  await (await getDb()).put('attachments', a);
}

export async function getAttachment(id: string): Promise<Attachment | undefined> {
  return (await getDb()).get('attachments', id);
}

export async function deleteAttachment(id: string): Promise<void> {
  await (await getDb()).delete('attachments', id);
}

export async function getAllAttachments(): Promise<Attachment[]> {
  return (await getDb()).getAll('attachments');
}

/* ---------------- Bulk operations (import / restore) ---------------- */

export interface DataSet {
  workouts: Workout[];
  settings: Settings;
  attachments: Attachment[];
}

export async function readEverything(): Promise<DataSet> {
  const db = await getDb();
  const [workouts, attachments, settings] = await Promise.all([
    db.getAll('workouts'),
    db.getAll('attachments'),
    getSettings(),
  ]);
  return { workouts, attachments, settings };
}

/** Atomically replaces all data (one transaction: either everything is written or nothing). */
export async function replaceEverything(data: DataSet): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['workouts', 'attachments', 'meta'], 'readwrite');
  await tx.objectStore('workouts').clear();
  await tx.objectStore('attachments').clear();
  for (const w of data.workouts) await tx.objectStore('workouts').put(w);
  for (const a of data.attachments) await tx.objectStore('attachments').put(a);
  await tx.objectStore('meta').put({ key: 'settings', value: data.settings });
  await tx.done;
}

/** Atomically upserts workouts + attachments (used by "merge" import). */
export async function upsertMany(workouts: Workout[], attachments: Attachment[], settings?: Settings): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['workouts', 'attachments', 'meta'], 'readwrite');
  for (const w of workouts) await tx.objectStore('workouts').put(w);
  for (const a of attachments) await tx.objectStore('attachments').put(a);
  if (settings) await tx.objectStore('meta').put({ key: 'settings', value: settings });
  await tx.done;
}

/* ---------------- Safety snapshots (automatic, before import/restore) ---------------- */

export async function createSnapshot(reason: string, id: string, now: Date = new Date()): Promise<Snapshot> {
  const data = await readEverything();
  const snap: Snapshot = { id, createdAt: now.toISOString(), reason, ...data };
  const db = await getDb();
  await db.put('snapshots', snap);
  const all = (await db.getAll('snapshots')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  for (const old of all.slice(MAX_SNAPSHOTS)) await db.delete('snapshots', old.id);
  return snap;
}

export async function listSnapshots(): Promise<Omit<Snapshot, 'attachments'>[]> {
  const all = await (await getDb()).getAll('snapshots');
  return all
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map(({ attachments: _a, ...rest }) => rest);
}

export async function getSnapshot(id: string): Promise<Snapshot | undefined> {
  return (await getDb()).get('snapshots', id);
}
