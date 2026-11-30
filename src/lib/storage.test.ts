import { beforeEach, describe, expect, it } from 'vitest';
import { intervalWorkout, race, run } from '../test/fixtures';
import { backupFileName, parseBackup, segmentsToCsv, workoutsToCsv } from './backup';
import { closeDbForTests, DB_NAME, getAllWorkouts, getSettings, listSnapshots, putAttachment, getAllAttachments, saveSettings, purgeExpiredTrash } from './db';
import { draftToWorkout, emptyDraft, findPossibleDuplicates, validateDraft, workoutToDraft } from './drafts';
import { computeRecords } from './records';
import { exportBackup, importBackup, moveToTrash, recordBackupDone, restoreFromTrash, restoreSnapshot, saveWorkout } from './repo';
import { isBackupDue, isDataEntryRoute, markBackupDone, snoozeReminder } from './reminder';
import { activeWorkouts, computeTotals, inMonth } from './stats';
import { DEFAULT_SETTINGS } from './types';

async function freshDb() {
  await closeDbForTests();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

beforeEach(freshDb);

describe('database: interval workouts are one record', () => {
  it('stores an interval session as a single row and never as separate workouts', async () => {
    await saveWorkout(intervalWorkout('2026-11-10'));
    const all = await getAllWorkouts();
    expect(all).toHaveLength(1);
    expect(all[0].segments).toHaveLength(7);
    expect(computeTotals(activeWorkouts(all)).count).toBe(1);
  });

  it('editing the interval workout updates parent totals and statistics', async () => {
    const saved = await saveWorkout(intervalWorkout('2026-11-10'));
    const draft = workoutToDraft(saved);
    draft.segments = draft.segments.filter((s) => s.type !== 'cooldown'); // remove 1 km cool-down
    await saveWorkout(draftToWorkout(draft));
    const all = activeWorkouts(await getAllWorkouts());
    expect(all).toHaveLength(1);
    expect(all[0].distanceKm).toBe(4.5);
    expect(all[0].createdAt).toBe(saved.createdAt);
    expect(computeTotals(inMonth(all, '2026-11')).distanceKm).toBe(4.5);
  });

  it('deleting removes the workout from every statistic and record; restore brings it back', async () => {
    const a = await saveWorkout(run('2026-11-01', 5, 1500));
    const b = await saveWorkout(intervalWorkout('2026-11-02'));
    await moveToTrash(b.id);
    let act = activeWorkouts(await getAllWorkouts());
    expect(computeTotals(act).count).toBe(1);
    expect(computeTotals(act).distanceKm).toBe(5);
    expect(computeRecords(act).fastestInterval).toBeNull();
    await restoreFromTrash(b.id);
    act = activeWorkouts(await getAllWorkouts());
    expect(computeTotals(act).distanceKm).toBe(10.5);
    expect(computeRecords(act).fastestInterval).not.toBeNull();
    void a;
  });

  it('purges trash only after 30 days', async () => {
    const a = await saveWorkout(run('2026-10-01', 5, 1500));
    await moveToTrash(a.id, new Date('2026-10-02T10:00:00Z'));
    expect(await purgeExpiredTrash(new Date('2026-10-20T10:00:00Z'))).toBe(0);
    expect(await purgeExpiredTrash(new Date('2026-11-02T10:00:00Z'))).toBe(1);
    expect(await getAllWorkouts()).toHaveLength(0);
  });
});

describe('backup export / import', () => {
  it('round-trips everything through JSON (replace mode) with identical statistics', async () => {
    const ws = [run('2026-10-01', 8.5, 2700), intervalWorkout('2026-10-03'), race('2026-10-12', '10k', 10, 2950)];
    for (const w of ws) await saveWorkout(w);
    await putAttachment({ id: 'p1', workoutId: ws[2].id, name: 'diploma.jpg', mime: 'image/jpeg', blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }), createdAt: new Date().toISOString() });
    const before = computeTotals(activeWorkouts(await getAllWorkouts()));
    const json = JSON.stringify(await exportBackup(true));

    await freshDb();
    expect(await getAllWorkouts()).toHaveLength(0);
    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const res = await importBackup(parsed.backup, 'replace');
    expect(res.added).toBe(3);
    const after = computeTotals(activeWorkouts(await getAllWorkouts()));
    expect(after.count).toBe(before.count);
    expect(after.distanceKm).toBe(before.distanceKm);
    expect(after.durationSec).toBe(before.durationSec);
    const att = await getAllAttachments();
    expect(att).toHaveLength(1);
    expect([...new Uint8Array(await att[0].blob.arrayBuffer())]).toEqual([1, 2, 3, 250]);
    // Importing a backup counts as "backed up" for the reminder
    expect((await getSettings()).backupReminder.lastBackupAt).toBe(parsed.backup.exportedAt);
  });

  it('merge mode adds new workouts, updates newer copies, never duplicates', async () => {
    const a = await saveWorkout(run('2026-10-01', 5, 1500), new Date('2026-10-01T10:00:00Z'));
    const json = JSON.stringify(await exportBackup(false));
    await saveWorkout({ ...a, notes: 'editat după backup' }, new Date('2026-10-05T10:00:00Z'));
    await saveWorkout(run('2026-10-06', 7, 2100));
    const parsed = parseBackup(json);
    if (!parsed.ok) throw new Error(parsed.error);
    const res = await importBackup(parsed.backup, 'merge');
    expect(res.added).toBe(0);
    expect(res.updated).toBe(0);
    expect(res.unchanged).toBe(1);
    const all = await getAllWorkouts();
    expect(all).toHaveLength(2);
    expect(all.find((w) => w.id === a.id)!.notes).toBe('editat după backup');
  });

  it('import is undoable via the automatic safety snapshot', async () => {
    await saveWorkout(run('2026-10-01', 5, 1500));
    const other = parseBackup(JSON.stringify({ app: 'cristis-runs', format: 1, exportedAt: new Date().toISOString(), workouts: [], settings: DEFAULT_SETTINGS, attachments: [] }));
    if (!other.ok) throw new Error();
    const res = await importBackup(other.backup, 'replace');
    expect(await getAllWorkouts()).toHaveLength(0);
    expect((await listSnapshots()).length).toBeGreaterThan(0);
    await restoreSnapshot(res.snapshotId);
    expect(await getAllWorkouts()).toHaveLength(1);
  });

  it('rejects files that are not Cristis Runs backups and skips corrupt workouts', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'cristis-runs', format: 99, workouts: [] })).ok).toBe(false);
    const good = run('2026-10-01', 5, 1500);
    const r = parseBackup(JSON.stringify({ app: 'cristis-runs', format: 1, workouts: [good, { id: 'x', kind: 'run', date: '2026-13-45' }, { ...good }] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.backup.workouts).toHaveLength(1);
      expect(r.skipped).toBe(2); // invalid date + duplicate id
    }
  });

  it('import re-derives interval totals from segments (tampered totals cannot double count)', () => {
    const w = { ...intervalWorkout('2026-10-03'), distanceKm: 100, durationSec: 5 };
    const r = parseBackup(JSON.stringify({ app: 'cristis-runs', format: 1, workouts: [w] }));
    if (!r.ok) throw new Error();
    expect(r.backup.workouts[0].distanceKm).toBe(5.5);
    expect(r.backup.workouts[0].durationSec).toBe(1808);
  });

  it('CSV: one row per workout, one row per segment in the second file', () => {
    const ws = [run('2026-10-01', 8.5, 2700), intervalWorkout('2026-10-03')];
    const csv = workoutsToCsv(ws).trim().split('\r\n');
    expect(csv).toHaveLength(3);
    expect(csv[1]).toContain(';8,5;45:00;2700;5:18;145;');
    expect(segmentsToCsv(ws).trim().split('\r\n')).toHaveLength(8);
    expect(backupFileName(new Date(2026, 10, 30))).toBe('cristis-runs-backup-2026-11-30.json');
  });
});

describe('backup reminder', () => {
  const base = { enabled: true, lastBackupAt: null, snoozedUntil: null };
  const now = new Date('2026-11-30T10:00:00Z');

  it('is due ~monthly, counted from the last backup or the first record', () => {
    expect(isBackupDue({ state: base, workoutCount: 0, oldestRecordCreatedAt: null, now })).toBe(false);
    expect(isBackupDue({ state: base, workoutCount: 3, oldestRecordCreatedAt: '2026-11-20T10:00:00Z', now })).toBe(false);
    expect(isBackupDue({ state: base, workoutCount: 3, oldestRecordCreatedAt: '2026-10-20T10:00:00Z', now })).toBe(true);
    const done = markBackupDone(base, new Date('2026-11-15T10:00:00Z'));
    expect(isBackupDue({ state: done, workoutCount: 3, oldestRecordCreatedAt: '2026-01-01T10:00:00Z', now })).toBe(false);
    expect(isBackupDue({ state: done, workoutCount: 3, oldestRecordCreatedAt: '2026-01-01T10:00:00Z', now: new Date('2026-12-16T10:00:00Z') })).toBe(true);
  });

  it('can be postponed and disabled', () => {
    const snoozed = snoozeReminder(base, now);
    const args = { workoutCount: 3, oldestRecordCreatedAt: '2026-01-01T10:00:00Z' };
    expect(isBackupDue({ ...args, state: snoozed, now })).toBe(false);
    expect(isBackupDue({ ...args, state: snoozed, now: new Date('2026-12-08T10:00:00Z') })).toBe(true);
    expect(isBackupDue({ ...args, state: { ...base, enabled: false }, now })).toBe(false);
  });

  it('never shows on data-entry screens', () => {
    expect(isDataEntryRoute('/adauga')).toBe(true);
    expect(isDataEntryRoute('/editeaza/abc')).toBe(true);
    expect(isDataEntryRoute('/')).toBe(false);
  });

  it('exporting records the backup time', async () => {
    await saveSettings(DEFAULT_SETTINGS);
    await recordBackupDone(now);
    expect((await getSettings()).backupReminder.lastBackupAt).toBe(now.toISOString());
  });
});

describe('form drafts', () => {
  it('accepts comma decimals and calculates pace; HR required unless "no HR" is ticked', () => {
    const d = emptyDraft('run', { date: '2026-11-30' });
    d.location = 'Sibiu';
    d.distance = '8,5';
    d.duration = { h: '', m: '45', s: '00' };
    let v = validateDraft(d, '2026-11-30');
    expect(v.errors.hr).toBeDefined();
    d.hr = '145';
    v = validateDraft(d, '2026-11-30');
    expect(v.errors).toEqual({});
    const w = draftToWorkout(d);
    expect(w.distanceKm).toBe(8.5);
    expect(formatPaceTest(w.paceSecPerKm)).toBe('5:18');
    d.hr = '';
    d.noHr = true;
    expect(validateDraft(d, '2026-11-30').errors).toEqual({});
    expect(draftToWorkout(d).avgHr).toBeNull();
  });

  it('manual pace override is kept for the workout but aggregates use time/distance', () => {
    const d = emptyDraft('run', { date: '2026-11-30' });
    Object.assign(d, { location: 'Sibiu', distance: '10', hr: '140', paceManual: true, paceMin: '4', paceSec: '55' });
    d.duration = { h: '', m: '50', s: '00' };
    const w = draftToWorkout(d);
    expect(w.paceSecPerKm).toBe(295);
    expect(computeTotals([w]).avgPace).toBe(300);
  });

  it('rejects future dates, missing fields and impossible paces', () => {
    const d = emptyDraft('run', { date: '2026-12-05' });
    d.distance = '10';
    d.duration = { h: '', m: '10', s: '' };
    const v = validateDraft(d, '2026-11-30');
    expect(v.errors.date).toBeDefined();
    expect(v.errors.location).toBeDefined();
    expect(v.errors.duration).toMatch(/2:30/);
  });

  it('interval segments in metres are converted to km', () => {
    const d = emptyDraft('interval', { date: '2026-11-30' });
    d.location = 'Stadion';
    d.segments[0].min = '12';
    d.segments.push({ ...d.segments[0], id: 'x', type: 'fast', distance: '500', unit: 'm', min: '1', sec: '55' });
    expect(validateDraft(d, '2026-11-30').errors).toEqual({});
    const w = draftToWorkout(d);
    expect(w.segments[1].distanceKm).toBe(0.5);
    expect(w.distanceKm).toBe(2.5);
    expect(w.durationSec).toBe(720 + 115);
  });

  it('detects a race that is also logged as a normal run', () => {
    const r = run('2026-10-12', 10.1, 3000);
    const rc = race('2026-10-12', '10k', 10, 2950);
    expect(findPossibleDuplicates(rc, [r])).toHaveLength(1);
    expect(findPossibleDuplicates(rc, [run('2026-10-12', 3, 900)])).toHaveLength(0);
  });
});

function formatPaceTest(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

describe('importing old notes', () => {
  it('accepts normal runs without a time but never races without one', () => {
    const untimed = { ...run('2019-01-14', 5, 1), durationSec: 0, paceSecPerKm: 0 };
    const badRace = { ...race('2019-05-12', '10k', 10, 1), durationSec: 0 };
    const r = parseBackup(JSON.stringify({ app: 'cristis-runs', format: 1, workouts: [untimed, badRace] }));
    if (!r.ok) throw new Error();
    expect(r.backup.workouts).toHaveLength(1);
    expect(r.backup.workouts[0].durationSec).toBe(0);
    expect(r.backup.workouts[0].paceSecPerKm).toBe(0);
  });

  it('an untimed old run can be edited without inventing a time', () => {
    const w = { ...run('2019-01-14', 5, 1), durationSec: 0, paceSecPerKm: 0 };
    const d = workoutToDraft(w);
    d.notes = 'prin Unirii';
    expect(validateDraft(d, '2026-11-30').errors).toEqual({});
    expect(draftToWorkout(d).durationSec).toBe(0);
  });
});
