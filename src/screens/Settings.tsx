import { Check, ChevronRight, Download, FileSpreadsheet, History, Moon, Share2, ShieldCheck, Smartphone, Sun, SunMoon, Trash, Undo2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NATIVE_SAVE_FOLDER, canShareFiles, runCsvExport, runJsonBackup } from '../backupActions';
import { isNative } from '../native';
import { BoardCell, Button, Chips, ConfirmSheet, Empty, Field, NumberField, Page, SectionTitle, Sheet, Stat, StatBoard, TextInput, Toggle, cx } from '../components/ui';
import { KindTag } from '../components/workout';
import { parseBackup, type BackupFile } from '../lib/backup';
import { getSettings, listSnapshots, TRASH_RETENTION_DAYS } from '../lib/db';
import { dayDiffISO, formatDateLong, formatDateTime, formatKm, formatNumber, parseDecimal, plural, todayISO, toISODate } from '../lib/format';
import { CITIES } from '../lib/geo';
import { daysSinceBackup, setReminderEnabled } from '../lib/reminder';
import { importBackup, restoreSnapshot, type ImportResult } from '../lib/repo';
import type { ThemeSetting } from '../lib/types';
import { workoutTitle } from '../lib/workout';
import { canInstall, isStandalone, onInstallChange, promptInstall } from '../install';
import { navigate, useRoute } from '../router';
import { useApp } from '../store';

export function SettingsScreen() {
  const { settings, updateSettings, workouts, trash, persisted, toast, reload } = useApp();
  const { query } = useRoute();
  const [includePhotos, setIncludePhotos] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ backup: BackupFile; skipped: number; fileName: string } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [snapshots, setSnapshots] = useState<{ id: string; createdAt: string; reason: string; count: number }[]>([]);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [, force] = useState(0);
  const share = canShareFiles();

  const refreshSnapshots = async () => {
    const list = await listSnapshots();
    setSnapshots(list.map((s) => ({ id: s.id, createdAt: s.createdAt, reason: s.reason, count: s.workouts.filter((w) => !w.deletedAt).length })));
  };

  useEffect(() => {
    void refreshSnapshots();
    void navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
    const off = onInstallChange(() => force((x) => x + 1));
    if (query.get('restore') === '1') window.setTimeout(() => document.getElementById('restaurare')?.scrollIntoView({ behavior: 'smooth' }), 100);
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const since = daysSinceBackup(settings.backupReminder, new Date());

  const backup = async (method: 'share' | 'download') => {
    setBusy(true);
    try {
      const res = await runJsonBackup(method, includePhotos);
      if (res === 'shared' || res === 'downloaded' || res === 'saved') {
        const fresh = await getSettings();
        await updateSettings(() => fresh);
        toast({ text: res === 'shared' ? 'Backup trimis.' : res === 'saved' ? `Backup salvat în ${NATIVE_SAVE_FOLDER}.` : 'Backup salvat în folderul Descărcări.' });
      } else if (res === 'failed') toast({ text: 'Backup-ul nu a putut fi creat.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const csv = async (which: 'workouts' | 'segments') => {
    const res = await runCsvExport(which, isNative ? 'download' : share ? 'share' : 'download');
    if (res === 'failed') toast({ text: 'Exportul nu a reușit.', tone: 'error' });
    else if (res === 'saved') toast({ text: `Fișier CSV salvat în ${NATIVE_SAVE_FOLDER}.` });
    else if (res !== 'cancelled') toast({ text: 'Fișier CSV creat.' });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      toast({ text: parsed.error, tone: 'error' });
      return;
    }
    setPending({ backup: parsed.backup, skipped: parsed.skipped, fileName: file.name });
  };

  const doImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    setBusy(true);
    try {
      const res = await importBackup(pending.backup, mode);
      await reload();
      await refreshSnapshots();
      setPending(null);
      setResult(res);
    } catch (e) {
      console.error(e);
      toast({ text: 'Restaurarea a eșuat. Datele tale nu au fost modificate.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const installed = isStandalone();

  return (
    <Page title="Setări">
      {/* ---------------- Backup ---------------- */}
      <SectionTitle>Backup</SectionTitle>
      <div className="rounded-3xl border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <ShieldCheck size={26} className={cx('mt-0.5 shrink-0', since != null && since < 31 ? 'text-good' : 'text-accent')} aria-hidden />
          <div>
            <p className="text-[1.05rem] font-semibold">
              {settings.backupReminder.lastBackupAt
                ? `Ultimul backup: ${formatDateLong(toISODate(new Date(settings.backupReminder.lastBackupAt)))}`
                : 'Încă nu ai făcut niciun backup'}
            </p>
            <p className="mt-1 text-[0.95rem] leading-relaxed text-ink-2">
              {since != null ? `Acum ${plural(since, 'zi', 'zile')}. ` : ''}
              Alergările sunt salvate doar pe acest telefon. Un backup te ajută să le recuperezi dacă telefonul se pierde, se strică sau este resetat. Păstrează-l în afara
              telefonului: Google Drive, e-mail sau calculator.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2.5">
          {share ? (
            <Button variant="primary" size="lg" icon={<Share2 size={20} />} disabled={busy || workouts.length === 0} onClick={() => void backup('share')}>
              Trimite backup (Drive, e-mail…)
            </Button>
          ) : null}
          <Button variant={share ? 'secondary' : 'primary'} size={share ? 'md' : 'lg'} icon={<Download size={20} />} disabled={busy || workouts.length === 0} onClick={() => void backup('download')}>
            Salvează pe telefon
          </Button>
        </div>
        <Toggle checked={includePhotos} onChange={setIncludePhotos} label="Include fotografiile de la concursuri" description="Fișierul va fi mai mare." />
      </div>

      <div className="mt-4 rounded-3xl border border-line bg-surface px-5 py-2">
        <Toggle
          checked={settings.backupReminder.enabled}
          onChange={(v) => void updateSettings((s) => ({ ...s, backupReminder: setReminderEnabled(s.backupReminder, v) }))}
          label="Amintește-mi lunar să fac backup"
          description={
            settings.backupReminder.snoozedUntil && new Date(settings.backupReminder.snoozedUntil) > new Date()
              ? `Amânat până pe ${formatDateLong(toISODate(new Date(settings.backupReminder.snoozedUntil)))}.`
              : 'Apare pe ecranul principal, niciodată în timp ce notezi o alergare.'
          }
        />
      </div>

      <SectionTitle id="restaurare">Restaurare</SectionTitle>
      <p className="mb-3 text-[0.98rem] leading-relaxed text-ink-2">Pe un telefon nou sau după o resetare: alege fișierul de backup (.json) și datele revin.</p>
      <Button className="w-full" icon={<Upload size={20} />} onClick={() => fileRef.current?.click()}>
        Alege fișierul de backup
      </Button>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0]).then(() => (e.target.value = ''))} />

      {snapshots.length > 0 ? (
        <div className="mt-5">
          <p className="mb-2 flex items-center gap-2 text-[0.98rem] font-semibold">
            <History size={18} aria-hidden /> Copii automate de siguranță
          </p>
          <p className="mb-2 text-[0.9rem] text-ink-3">Se fac singure înainte de fiecare restaurare, ca să o poți anula.</p>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {snapshots.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.98rem] font-semibold">{formatDateTime(s.createdAt)}</p>
                  <p className="text-[0.88rem] text-ink-3">
                    {s.reason}; {plural(s.count, 'alergare', 'alergări')}
                  </p>
                </div>
                <Button size="sm" icon={<Undo2 size={16} />} onClick={() => setRestoreId(s.id)}>
                  Revino
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <SectionTitle>Export pentru Excel</SectionTitle>
      <p className="mb-3 text-[0.98rem] text-ink-2">Fișiere CSV pentru Excel sau Google Sheets. Pentru restaurare folosește backup-ul de mai sus.</p>
      <div className="grid grid-cols-2 gap-3">
        <Button icon={<FileSpreadsheet size={20} />} disabled={workouts.length === 0} onClick={() => void csv('workouts')}>
          Alergări
        </Button>
        <Button icon={<FileSpreadsheet size={20} />} disabled={!workouts.some((w) => w.kind === 'interval')} onClick={() => void csv('segments')}>
          Intervale
        </Button>
      </div>

      {/* ---------------- Profile ---------------- */}
      <SectionTitle>Profil</SectionTitle>
      <Field label="Numele tău" htmlFor="s-name" hint="Apare în salutul de pe ecranul principal.">
        <TextInput id="s-name" value={settings.runnerName} onChange={(v) => void updateSettings((s) => ({ ...s, runnerName: v }))} maxLength={30} />
      </Field>
      <Field label="Obiectiv lunar" optional htmlFor="s-goal" hint="Umple pista de pe ecranul principal. Gol = compar cu luna trecută.">
        <NumberField
          id="s-goal"
          decimal
          value={settings.monthlyGoalKm != null ? String(settings.monthlyGoalKm).replace('.', ',') : ''}
          onChange={(v) => {
            const n = parseDecimal(v);
            void updateSettings((s) => ({ ...s, monthlyGoalKm: n && n > 0 ? n : null }));
          }}
          suffix="km"
        />
      </Field>
      <Field label="Orașul de acasă" htmlFor="s-city" hint="Punctul de plecare pentru comparațiile cu distanțe între orașe.">
        <select
          id="s-city"
          value={settings.homeCityId}
          onChange={(e) => void updateSettings((s) => ({ ...s, homeCityId: e.target.value }))}
          className="h-14 w-full rounded-2xl border border-line bg-surface px-4 text-[1.1rem] outline-none focus:border-amber"
        >
          {CITIES.filter((c) => c.home).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>

      <SectionTitle>Aspect</SectionTitle>
      <Chips<ThemeSetting>
        label="Temă"
        value={settings.theme}
        onChange={(v) => void updateSettings((s) => ({ ...s, theme: v }))}
        options={[
          { value: 'auto', label: <span className="inline-flex items-center gap-1.5"><SunMoon size={18} />Automat</span> },
          { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon size={18} />Întunecat</span> },
          { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun size={18} />Luminos</span> },
        ]}
      />
      <p className="mt-2 text-[0.9rem] text-ink-3">Tema luminoasă se citește mai ușor afară, în soare.</p>

      {/* ---------------- Trash ---------------- */}
      <SectionTitle>Date</SectionTitle>
      <div className="divide-y divide-line border-y border-line">
        <button type="button" onClick={() => navigate('/setari/cos')} className="flex w-full items-center gap-4 py-4 text-left">
          <Trash size={22} className="text-ink-2" aria-hidden />
          <span className="flex-1">
            <span className="block text-[1.05rem] font-semibold">Coșul de gunoi</span>
            <span className="block text-[0.9rem] text-ink-3">{trash.length ? `${plural(trash.length, 'alergare ștearsă', 'alergări șterse')}; se pot recupera ${TRASH_RETENTION_DAYS} de zile` : 'Gol'}</span>
          </span>
          <ChevronRight size={20} className="text-ink-3" aria-hidden />
        </button>
        <div className="py-4">
          <StatBoard>
            <BoardCell>
              <Stat label="Înregistrări" value={formatNumber(workouts.length)} />
            </BoardCell>
            <BoardCell>
              <Stat label="Spațiu folosit" value={usage ? formatNumber(usage.used / 1_048_576, 1) : '–'} unit="MB" />
            </BoardCell>
          </StatBoard>
          <p className="mt-3 flex items-start gap-2 text-[0.92rem] text-ink-2">
            {persisted || isNative ? <Check size={18} className="mt-0.5 shrink-0 text-good" aria-hidden /> : <ShieldCheck size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />}
            {isNative
              ? 'Datele sunt salvate în aplicație, pe acest telefon. Se pierd doar dacă dezinstalezi aplicația sau îi ștergi datele, de aceea fă backup.'
              : persisted
              ? 'Stocare permanentă activă: telefonul nu șterge automat datele aplicației.'
              : 'Telefonul poate șterge datele aplicațiilor când rămâne fără spațiu. Instalează aplicația pe ecranul de pornire și fă backup-uri regulate.'}
          </p>
        </div>
      </div>

      {/* ---------------- Install ---------------- */}
      <SectionTitle>Aplicația pe telefon</SectionTitle>
      {installed || isNative ? (
        <p className="flex items-center gap-2 text-[1rem] text-ink-2">
          <Check size={20} className="text-good" aria-hidden /> Aplicația este instalată și funcționează fără internet.
        </p>
      ) : canInstall() ? (
        <Button variant="primary" className="w-full" icon={<Smartphone size={20} />} onClick={() => void promptInstall()}>
          Instalează Cristis Runs pe telefon
        </Button>
      ) : (
        <ol className="list-decimal space-y-1.5 pl-5 text-[0.98rem] leading-relaxed text-ink-2">
          <li>Deschide aplicația în Chrome pe Android.</li>
          <li>Apasă meniul ⋮ din dreapta sus.</li>
          <li>Alege „Instalează aplicația” sau „Adaugă pe ecranul de pornire”.</li>
          <li>Pornește Cristis Runs de pe ecranul telefonului, ca pe orice aplicație.</li>
        </ol>
      )}

      <p className="mt-12 text-center text-[0.85rem] text-ink-3">
        Cristis Runs {__APP_VERSION__}{isNative ? ' (aplicație Android)' : ''}. Datele rămân pe acest telefon: fără cont, fără abonament.
      </p>

      {/* ---------------- Sheets ---------------- */}
      <Sheet
        open={pending != null}
        onClose={() => setPending(null)}
        title="Restaurează backup-ul"
        footer={
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" disabled={busy} onClick={() => void doImport('merge')}>
              Adaugă la datele existente
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => setConfirmReplace(true)}>
              Înlocuiește toate datele
            </Button>
          </div>
        }
      >
        {pending ? (
          <div className="text-[1rem] leading-relaxed text-ink-2">
            <p className="font-semibold text-ink">{pending.fileName}</p>
            <p className="mt-1">
              Creat pe {formatDateTime(pending.backup.exportedAt)}. Conține {plural(pending.backup.counts.workouts, 'alergare', 'alergări')}
              {pending.backup.counts.attachments ? ` și ${plural(pending.backup.counts.attachments, 'fotografie', 'fotografii')}` : ''}.
            </p>
            {pending.skipped ? <p className="mt-2 text-bad">{plural(pending.skipped, 'înregistrare', 'înregistrări')} din fișier sunt deteriorate și vor fi ignorate.</p> : null}
            <p className="mt-3">
              <strong className="text-ink">Adaugă</strong> păstrează tot ce ai acum și adaugă din backup doar ce lipsește (fără dubluri).
            </p>
            <p className="mt-1">
              <strong className="text-ink">Înlocuiește</strong> șterge datele actuale ({plural(workouts.length, 'alergare', 'alergări')}) și pune în loc conținutul backup-ului.
            </p>
            <p className="mt-3 text-[0.92rem] text-ink-3">Înainte de restaurare se face automat o copie de siguranță, ca să poți reveni.</p>
          </div>
        ) : null}
      </Sheet>
      <ConfirmSheet
        open={confirmReplace}
        title="Înlocuiești toate datele?"
        body={`Cele ${workouts.length} înregistrări de acum vor fi înlocuite cu cele din backup. Poți reveni din „Copii automate de siguranță”.`}
        confirmLabel="Înlocuiește"
        danger
        onConfirm={() => void doImport('replace')}
        onClose={() => setConfirmReplace(false)}
      />
      <ConfirmSheet
        open={restoreId != null}
        title="Revii la această copie?"
        body="Datele de acum vor fi înlocuite cu cele din copia de siguranță. Starea actuală se salvează și ea automat înainte."
        confirmLabel="Revino"
        onConfirm={() => {
          const id = restoreId!;
          void restoreSnapshot(id).then(async () => {
            await reload();
            await refreshSnapshots();
            toast({ text: 'Datele au fost restaurate.' });
          });
        }}
        onClose={() => setRestoreId(null)}
      />
      <Sheet open={result != null} onClose={() => setResult(null)} title="Restaurare reușită" footer={<Button variant="primary" className="w-full" onClick={() => { setResult(null); navigate('/'); }}>Gata</Button>}>
        {result ? (
          <div className="text-[1.02rem] leading-relaxed text-ink-2">
            {result.mode === 'replace' ? (
              <p>Au fost încărcate {plural(result.total, 'înregistrare', 'înregistrări')} din backup.</p>
            ) : (
              <>
                <p>
                  {plural(result.added, 'înregistrare nouă adăugată', 'înregistrări noi adăugate')}, {plural(result.updated, 'actualizată', 'actualizate')}.
                </p>
                <p>{plural(result.unchanged, 'înregistrare era', 'înregistrări erau')} deja pe telefon.</p>
              </>
            )}
            <p className="mt-2">Statisticile, recordurile și realizările au fost recalculate.</p>
          </div>
        ) : null}
      </Sheet>
    </Page>
  );
}

export function TrashScreen() {
  const { trash, restore, purge, toast } = useApp();
  const [confirm, setConfirm] = useState<string | 'all' | null>(null);
  const today = todayISO();
  return (
    <Page title="Coșul de gunoi" back="/setari">
      <p className="text-[0.98rem] text-ink-2">Alergările șterse nu mai apar în statistici. Le poți recupera timp de {TRASH_RETENTION_DAYS} de zile; după aceea se șterg definitiv.</p>
      {trash.length === 0 ? (
        <Empty title="Coșul este gol" />
      ) : (
        <>
          <ul className="mt-4 divide-y divide-line">
            {trash.map((w) => {
              const left = TRASH_RETENTION_DAYS - dayDiffISO(toISODate(new Date(w.deletedAt!)), today);
              return (
                <li key={w.id} className="py-3.5">
                  <p className="text-[1.05rem] font-semibold">{workoutTitle(w)}</p>
                  <p className="text-[0.92rem] text-ink-2">
                    {formatDateLong(w.date)}, {formatKm(w.distanceKm)} km <KindTag w={w} />
                  </p>
                  <p className="text-[0.85rem] text-ink-3">Se șterge definitiv în {plural(Math.max(0, left), 'zi', 'zile')}</p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Undo2 size={16} />}
                      onClick={() => {
                        void restore(w.id);
                        toast({ text: 'Alergarea a fost recuperată.' });
                      }}
                    >
                      Recuperează
                    </Button>
                    <Button size="sm" variant="ghost" className="text-bad" onClick={() => setConfirm(w.id)}>
                      Șterge definitiv
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Button variant="danger" className="mt-6 w-full" onClick={() => setConfirm('all')}>
            Golește coșul
          </Button>
        </>
      )}
      <ConfirmSheet
        open={confirm != null}
        title={confirm === 'all' ? 'Golești coșul?' : 'Ștergi definitiv?'}
        body={confirm === 'all' ? `${plural(trash.length, 'alergare va fi ștearsă', 'alergări vor fi șterse')} pentru totdeauna. Nu se mai pot recupera decât dintr-un backup.` : 'Alergarea va fi ștearsă pentru totdeauna. Nu se mai poate recupera decât dintr-un backup.'}
        confirmLabel="Șterge definitiv"
        danger
        onConfirm={() => {
          const ids = confirm === 'all' ? trash.map((w) => w.id) : [confirm!];
          void Promise.all(ids.map((id) => purge(id))).then(() => toast({ text: 'Șters definitiv.' }));
        }}
        onClose={() => setConfirm(null)}
      />
    </Page>
  );
}
