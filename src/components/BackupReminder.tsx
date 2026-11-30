import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { NATIVE_SAVE_FOLDER, canShareFiles, runJsonBackup } from '../backupActions';
import { getSettings } from '../lib/db';
import { isBackupDue, markBackupDone, setReminderEnabled, snoozeReminder, SNOOZE_DAYS } from '../lib/reminder';
import { compareChrono } from '../lib/workout';
import { useApp } from '../store';
import { Button } from './ui';

/** In-app monthly backup reminder. Only rendered on Home — never while entering a run. */
export function BackupReminder() {
  const { settings, all, workouts, updateSettings, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const oldest = [...all].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))[0]?.createdAt ?? null;
  const due = isBackupDue({ state: settings.backupReminder, workoutCount: workouts.length, oldestRecordCreatedAt: oldest, now: new Date() });
  if (!due) return null;
  const share = canShareFiles();
  const years = workouts.length ? new Set([...workouts].sort(compareChrono).map((w) => w.date.slice(0, 4))).size : 0;

  const backup = async (method: 'share' | 'download') => {
    setBusy(true);
    try {
      const res = await runJsonBackup(method, true);
      if (res === 'shared' || res === 'downloaded' || res === 'saved') {
        // runJsonBackup stored the new backup time in the database — pull it into the app state.
        const fresh = await getSettings();
        await updateSettings(() => fresh);
        toast({
          text:
            res === 'shared'
              ? 'Backup trimis. Datele tale sunt în siguranță.'
              : res === 'saved'
                ? `Backup salvat în ${NATIVE_SAVE_FOLDER}.`
                : 'Backup salvat în Descărcări.',
        });
      } else if (res === 'failed') toast({ text: 'Backup-ul nu a putut fi creat. Încearcă din Setări.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="backup-title" className="mt-6 rounded-3xl border border-amber/50 bg-amber-soft p-5">
      <div className="flex items-start gap-3">
        <ShieldCheck size={28} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <div>
          <h2 id="backup-title" className="num text-[1.4rem] leading-tight font-semibold">
            E timpul pentru un backup
          </h2>
          <p className="mt-1.5 text-[1rem] leading-relaxed text-ink-2">
            Alergările sunt salvate doar pe acest telefon. Un backup protejează {years > 1 ? 'anii' : 'tot istoricul'} de alergări dacă
            telefonul se pierde, se strică sau este resetat. Cel mai sigur: trimite-l în Google Drive sau pe e-mail.
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2.5">
        {share ? (
          <Button variant="primary" size="lg" disabled={busy} onClick={() => void backup('share')}>
            Trimite backup (Drive, e-mail…)
          </Button>
        ) : null}
        <Button variant={share ? 'secondary' : 'primary'} size={share ? 'md' : 'lg'} disabled={busy} onClick={() => void backup('download')}>
          Salvează pe telefon
        </Button>
        <div className="mt-1 flex flex-wrap gap-x-1 gap-y-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void updateSettings((s) => ({ ...s, backupReminder: markBackupDone(s.backupReminder, new Date()) }));
              toast({ text: 'Notat. Îți amintesc din nou peste o lună.' });
            }}
          >
            Am făcut deja backup
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void updateSettings((s) => ({ ...s, backupReminder: snoozeReminder(s.backupReminder, new Date()) }));
              toast({ text: `Îți amintesc peste ${SNOOZE_DAYS} zile.` });
            }}
          >
            Amintește-mi mai târziu
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-ink-3"
            onClick={() => {
              void updateSettings((s) => ({ ...s, backupReminder: setReminderEnabled(s.backupReminder, false) }));
              toast({ text: 'Mementoul de backup este oprit. Îl poți porni din Setări.' });
            }}
          >
            Nu-mi mai aminti
          </Button>
        </div>
      </div>
    </section>
  );
}
