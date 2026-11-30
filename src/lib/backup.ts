import { normalizeSettings, type DataSet } from './db';
import { formatClock, formatPace, isValidISODate } from './format';
import type { Attachment, RaceInfo, RaceType, RunType, Segment, SegmentType, Settings, Workout, WorkoutKind } from './types';
import { KIND_LABEL, RACE_TYPE_LABEL, RUN_TYPE_LABEL, SEGMENT_TYPE_LABEL, newId, normalizeWorkout, segmentLabels } from './workout';

export const BACKUP_APP_ID = 'cristis-runs';
export const BACKUP_FORMAT = 1;

export interface BackupAttachment {
  id: string;
  workoutId: string;
  name: string;
  mime: string;
  createdAt: string;
  dataBase64: string;
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  format: number;
  exportedAt: string;
  counts: { workouts: number; deleted: number; attachments: number };
  workouts: Workout[];
  settings: Settings;
  attachments: BackupAttachment[];
}

/* ---------------- base64 helpers (work in browsers and in Node tests) ---------------- */

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/* ---------------- Export ---------------- */

export async function buildBackup(data: DataSet, opts: { includePhotos: boolean; now?: Date }): Promise<BackupFile> {
  const attachments: BackupAttachment[] = [];
  if (opts.includePhotos) {
    for (const a of data.attachments) {
      attachments.push({
        id: a.id,
        workoutId: a.workoutId,
        name: a.name,
        mime: a.mime,
        createdAt: a.createdAt,
        dataBase64: await blobToBase64(a.blob),
      });
    }
  }
  return {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT,
    exportedAt: (opts.now ?? new Date()).toISOString(),
    counts: {
      workouts: data.workouts.filter((w) => !w.deletedAt).length,
      deleted: data.workouts.filter((w) => w.deletedAt).length,
      attachments: attachments.length,
    },
    workouts: data.workouts,
    settings: data.settings,
    attachments,
  };
}

export function backupFileName(now: Date = new Date(), ext = 'json'): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `cristis-runs-backup-${d}.${ext}`;
}

/* ---------------- Import: validation ---------------- */

const KINDS: WorkoutKind[] = ['run', 'interval', 'race'];
const RUN_TYPES: RunType[] = ['easy', 'long', 'recovery', 'tempo', 'interval', 'race', 'other'];
const SEG_TYPES: SegmentType[] = ['warmup', 'fast', 'recovery', 'cooldown', 'custom'];
const RACE_TYPES: RaceType[] = ['5k', '10k', 'half', 'marathon', 'trail', 'ultra', 'other'];

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}
function isoTs(v: unknown, fallback: string): string {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : fallback;
}

function sanitizeSegment(raw: unknown): Segment | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const distanceKm = num(r.distanceKm);
  const durationSec = num(r.durationSec);
  if (distanceKm == null || distanceKm <= 0 || durationSec == null || durationSec <= 0) return null;
  const type = SEG_TYPES.includes(r.type as SegmentType) ? (r.type as SegmentType) : 'custom';
  return {
    id: str(r.id) || newId(),
    type,
    customLabel: str(r.customLabel),
    distanceKm,
    durationSec,
    avgHr: num(r.avgHr),
    inputUnit: r.inputUnit === 'km' ? 'km' : 'm',
  };
}

function sanitizeRace(raw: unknown): RaceInfo {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    eventName: str(r.eventName),
    raceType: RACE_TYPES.includes(r.raceType as RaceType) ? (r.raceType as RaceType) : 'other',
    position: num(r.position),
    totalParticipants: num(r.totalParticipants),
    category: str(r.category),
    categoryPosition: num(r.categoryPosition),
    photoIds: Array.isArray(r.photoIds) ? r.photoIds.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Validates one workout from a backup file. Returns null if it cannot be trusted. */
export function sanitizeWorkout(raw: unknown, nowIso: string): Workout | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const kind = r.kind as WorkoutKind;
  const date = str(r.date);
  if (!id || !KINDS.includes(kind) || !isValidISODate(date)) return null;
  const segments = kind === 'interval' && Array.isArray(r.segments) ? r.segments.map(sanitizeSegment) : [];
  if (segments.some((s) => s == null)) return null;
  if (kind === 'interval' && segments.length === 0) return null;
  const distanceKm = num(r.distanceKm) ?? 0;
  const durationSec = num(r.durationSec) ?? 0;
  if (kind !== 'interval' && distanceKm <= 0) return null;
  // Old notes sometimes have no time ("necronometrat"): allowed for normal runs only.
  if (kind === 'race' && durationSec <= 0) return null;
  if (durationSec < 0) return null;
  const w: Workout = {
    id,
    kind,
    date,
    location: str(r.location),
    distanceKm,
    durationSec,
    paceSecPerKm: num(r.paceSecPerKm) ?? 0,
    paceIsManual: r.paceIsManual === true,
    avgHr: num(r.avgHr),
    runType: RUN_TYPES.includes(r.runType as RunType) ? (r.runType as RunType) : 'other',
    elevationGainM: num(r.elevationGainM),
    notes: str(r.notes),
    segments: segments as Segment[],
    race: kind === 'race' ? sanitizeRace(r.race) : null,
    createdAt: isoTs(r.createdAt, nowIso),
    updatedAt: isoTs(r.updatedAt, nowIso),
    deletedAt: typeof r.deletedAt === 'string' ? isoTs(r.deletedAt, nowIso) : null,
  };
  return normalizeWorkout(w);
}

export type ParseResult =
  | { ok: true; backup: BackupFile; skipped: number }
  | { ok: false; error: string };

export function parseBackup(text: string, now: Date = new Date()): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Fișierul nu este un fișier JSON valid.' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Fișierul nu conține date.' };
  const r = raw as Record<string, unknown>;
  if (r.app !== BACKUP_APP_ID) return { ok: false, error: 'Acesta nu este un fișier de backup Cristis Runs.' };
  if (typeof r.format !== 'number' || r.format > BACKUP_FORMAT)
    return { ok: false, error: 'Backup-ul a fost făcut cu o versiune mai nouă a aplicației. Actualizează aplicația și încearcă din nou.' };
  if (!Array.isArray(r.workouts)) return { ok: false, error: 'Backup-ul nu conține lista de alergări.' };
  const nowIso = now.toISOString();
  const workouts: Workout[] = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const item of r.workouts) {
    const w = sanitizeWorkout(item, nowIso);
    if (!w || seen.has(w.id)) {
      skipped += 1;
      continue;
    }
    seen.add(w.id);
    workouts.push(w);
  }
  const attachments: BackupAttachment[] = Array.isArray(r.attachments)
    ? (r.attachments as unknown[]).filter((a): a is BackupAttachment => {
        if (!a || typeof a !== 'object') return false;
        const x = a as Record<string, unknown>;
        return typeof x.id === 'string' && typeof x.workoutId === 'string' && typeof x.dataBase64 === 'string';
      })
    : [];
  return {
    ok: true,
    skipped,
    backup: {
      app: BACKUP_APP_ID,
      format: r.format as number,
      exportedAt: isoTs(r.exportedAt, nowIso),
      counts: {
        workouts: workouts.filter((w) => !w.deletedAt).length,
        deleted: workouts.filter((w) => w.deletedAt).length,
        attachments: attachments.length,
      },
      workouts,
      settings: normalizeSettings(r.settings as Partial<Settings>),
      attachments,
    },
  };
}

export function attachmentsFromBackup(b: BackupFile): Attachment[] {
  return b.attachments.map((a) => ({
    id: a.id,
    workoutId: a.workoutId,
    name: str(a.name, 'foto.jpg'),
    mime: str(a.mime, 'image/jpeg'),
    createdAt: isoTs(a.createdAt, b.exportedAt),
    blob: base64ToBlob(a.dataBase64, str(a.mime, 'image/jpeg')),
  }));
}

/* ---------------- Import: merge / replace planning (pure) ---------------- */

export interface MergePlan {
  toWrite: Workout[];
  added: number;
  updated: number;
  unchanged: number;
}

/** Merge = add workouts that are new, update ones whose backup copy is newer, keep everything else. */
export function planMerge(current: Workout[], incoming: Workout[]): MergePlan {
  const byId = new Map(current.map((w) => [w.id, w]));
  const toWrite: Workout[] = [];
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  for (const w of incoming) {
    const existing = byId.get(w.id);
    if (!existing) {
      toWrite.push(w);
      added += 1;
    } else if (w.updatedAt > existing.updatedAt) {
      toWrite.push(w);
      updated += 1;
    } else unchanged += 1;
  }
  return { toWrite, added, updated, unchanged };
}

/** Settings after an import: the newest known backup time wins so reminders stay accurate. */
export function settingsAfterImport(current: Settings, backup: BackupFile, mode: 'merge' | 'replace'): Settings {
  const base = mode === 'replace' ? { ...backup.settings } : { ...current };
  const times = [current.backupReminder.lastBackupAt, backup.settings.backupReminder.lastBackupAt, backup.exportedAt].filter(
    (x): x is string => !!x,
  );
  const latest = times.sort().at(-1) ?? null;
  return {
    ...base,
    backupReminder: { ...base.backupReminder, lastBackupAt: latest, snoozedUntil: null },
    // Don't re-announce achievements already earned on the old phone.
    seenAchievementIds: null,
  };
}

/* ---------------- CSV ---------------- */

const SEP = ';';

function csvCell(v: string | number | null | undefined): string {
  if (v == null) return '';
  const s = typeof v === 'number' ? String(v).replace('.', ',') : v;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvRow(cells: (string | number | null | undefined)[]): string {
  return cells.map(csvCell).join(SEP);
}

/** One row per workout (interval sessions = one row). Semicolon separated, comma decimals — opens cleanly in Romanian Excel. */
export function workoutsToCsv(workouts: Workout[]): string {
  const header = [
    'id', 'data', 'inregistrare', 'tip_alergare', 'locatie', 'distanta_km', 'timp_total', 'timp_total_sec',
    'ritm_min_km', 'puls_mediu_bpm', 'urcare_m', 'nume_eveniment', 'tip_concurs', 'loc_clasament', 'participanti',
    'categorie', 'loc_categorie', 'nr_segmente', 'note', 'creat', 'modificat',
  ];
  const rows = [...workouts]
    .filter((w) => !w.deletedAt)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1))
    .map((w) =>
      csvRow([
        w.id, w.date, KIND_LABEL[w.kind], RUN_TYPE_LABEL[w.runType], w.location, w.distanceKm, w.durationSec ? formatClock(w.durationSec) : '',
        w.durationSec || null, w.durationSec ? formatPace(w.paceSecPerKm) : '', w.avgHr, w.elevationGainM, w.race?.eventName ?? '',
        w.race ? RACE_TYPE_LABEL[w.race.raceType] : '', w.race?.position ?? null, w.race?.totalParticipants ?? null,
        w.race?.category ?? '', w.race?.categoryPosition ?? null, w.segments.length || null, w.notes, w.createdAt, w.updatedAt,
      ]),
    );
  return '﻿' + [csvRow(header), ...rows].join('\r\n') + '\r\n';
}

/** One row per interval segment, linked to its parent workout by id. */
export function segmentsToCsv(workouts: Workout[]): string {
  const header = ['id_antrenament', 'data', 'locatie', 'nr', 'segment', 'tip', 'distanta_m', 'timp', 'timp_sec', 'ritm_min_km', 'puls_mediu_bpm'];
  const rows: string[] = [];
  for (const w of [...workouts].filter((x) => !x.deletedAt && x.kind === 'interval').sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const labels = segmentLabels(w.segments);
    w.segments.forEach((s, i) =>
      rows.push(
        csvRow([
          w.id, w.date, w.location, i + 1, labels[i], SEGMENT_TYPE_LABEL[s.type], Math.round(s.distanceKm * 1000),
          formatClock(s.durationSec), s.durationSec, formatPace(s.durationSec / s.distanceKm), s.avgHr,
        ]),
      ),
    );
  }
  return '﻿' + [csvRow(header), ...rows].join('\r\n') + '\r\n';
}
