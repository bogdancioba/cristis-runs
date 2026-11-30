import { ArrowDown, ArrowUp, Camera, Footprints, Medal, Pencil, Plus, Repeat, Trash, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PhotoThumb, PhotoViewer, resizeImage } from '../components/photos';
import { BoardCell, Button, Chips, ConfirmSheet, Segmented, DurationField, Field, IconButton, NumberField, Sheet, Stat, StatBoard, TextInput, cx } from '../components/ui';
import { deleteAttachment, putAttachment } from '../lib/db';
import {
  draftAutoPace,
  draftToWorkout,
  emptyDraft,
  findPossibleDuplicates,
  newSegmentDraft,
  raceTypeDefaultDistance,
  repeatSegments,
  segmentDistanceKm,
  segmentDurationSec,
  validateDraft,
  workoutToDraft,
  type SegmentDraft,
  type WorkoutDraft,
} from '../lib/drafts';
import { addDaysISO, formatClock, formatDateLong, formatHr, formatKm, formatPace, todayISO } from '../lib/format';
import type { RaceType, RunType, SegmentType, Workout, WorkoutKind } from '../lib/types';
import {
  calcPace,
  newId,
  RACE_TYPE_LABEL,
  RUN_TYPE_LABEL,
  RUN_TYPES_FOR_FORM,
  SEGMENT_TYPE_LABEL,
  segmentLabels,
  summarizeSegments,
  workoutTitle,
} from '../lib/workout';
import { goBack, navigate } from '../router';
import { useApp } from '../store';

const DRAFT_KEY = 'cr-draft-v1';

function isDraftEmpty(d: WorkoutDraft): boolean {
  if (d.kind === 'interval') return d.segments.every((s) => !s.min && !s.sec) && !d.notes;
  return !d.distance && !d.duration.m && !d.duration.h && !d.hr && !d.notes && !d.eventName;
}

function loadStoredDraft(kind: WorkoutKind): WorkoutDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const { savedAt, draft } = JSON.parse(raw) as { savedAt: number; draft: WorkoutDraft };
    if (Date.now() - savedAt > 3 * 86_400_000 || draft.kind !== kind || draft.id != null) return null;
    return isDraftEmpty(draft) ? null : draft;
  } catch {
    return null;
  }
}

function clearStoredDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function AddEditScreen(props: { mode: 'add'; kind: WorkoutKind } | { mode: 'edit'; id: string }) {
  const { all, workouts, save, remove, toast } = useApp();
  const editing = props.mode === 'edit' ? all.find((w) => w.id === props.id) ?? null : null;

  // Defaults that make the form quick: last location, last run type.
  const recentLocations = useMemo(() => {
    const seen = new Map<string, number>();
    [...workouts]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .forEach((w) => {
        const k = w.location.trim();
        if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
      });
    return [...seen.keys()];
  }, [workouts]);
  const lastRunType = useMemo<RunType>(() => {
    const last = [...workouts].filter((w) => w.kind === 'run').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
    return last && last.runType !== 'race' && last.runType !== 'interval' ? last.runType : 'easy';
  }, [workouts]);

  const pendingId = useMemo(() => newId(), []);
  const [restored, setRestored] = useState(false);
  const [draft, setDraft] = useState<WorkoutDraft>(() => {
    if (props.mode === 'edit') {
      const w = all.find((x) => x.id === props.id);
      return w ? workoutToDraft(w) : emptyDraft('run');
    }
    const stored = loadStoredDraft(props.kind);
    if (stored) return stored;
    return emptyDraft(props.kind, { location: recentLocations[0] ?? '', runType: lastRunType });
  });
  useEffect(() => {
    if (props.mode === 'add' && loadStoredDraft(props.kind)) setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmClose, setConfirmClose] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [dupes, setDupes] = useState<{ candidate: Workout; matches: Workout[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const addedPhotos = useRef<string[]>([]);
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const initial = useRef(JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== initial.current;

  // Autosave the draft so nothing is lost if the phone kills the app mid-entry.
  useEffect(() => {
    if (props.mode !== 'add') return;
    try {
      if (isDraftEmpty(draft)) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), draft }));
    } catch {
      /* storage full / private */
    }
  }, [draft, props.mode]);

  const set = <K extends keyof WorkoutDraft>(key: K, value: WorkoutDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (errors[key as string]) setErrors((e) => ({ ...e, [key as string]: '' }));
  };

  if (props.mode === 'edit' && !editing) {
    return (
      <div className="mx-auto max-w-xl px-5 pt-16 text-center">
        <p className="num text-[1.5rem] font-semibold">Alergarea nu există</p>
        <Button className="mt-6" onClick={() => navigate('/alergari', { replace: true })}>
          Înapoi la alergări
        </Button>
      </div>
    );
  }

  const switchKind = (kind: WorkoutKind) => {
    setDraft((d) => {
      const base = emptyDraft(kind, { location: d.location, runType: lastRunType, date: d.date });
      return {
        ...base,
        id: d.id,
        createdAt: d.createdAt,
        distance: kind === 'interval' ? '' : d.distance,
        duration: kind === 'interval' ? base.duration : d.duration,
        hr: d.hr,
        notes: d.notes,
        elevation: d.elevation,
        photoIds: d.photoIds,
        eventName: d.eventName,
      };
    });
    setErrors({});
  };

  const discard = async () => {
    for (const id of addedPhotos.current) await deleteAttachment(id);
    if (props.mode === 'add') clearStoredDraft();
    goBack('/');
  };

  const doSave = async (w: Workout, alsoTrash: string[] = []) => {
    setSaving(true);
    try {
      const saved = await save(w);
      for (const id of alsoTrash) await remove(id);
      for (const id of removedPhotos) await deleteAttachment(id);
      if (props.mode === 'add') clearStoredDraft();
      toast({ text: props.mode === 'add' ? 'Salvat!' : 'Modificările au fost salvate.' });
      navigate(`/alergari/${saved.id}${props.mode === 'add' ? '?nou=1' : ''}`, { replace: true });
    } catch (e) {
      console.error(e);
      toast({ text: 'Nu s-a putut salva. Încearcă din nou.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const proceedAfterWarnings = (w: Workout) => {
    const matches = findPossibleDuplicates(w, workouts);
    if (matches.length > 0) setDupes({ candidate: w, matches });
    else void doSave(w);
  };

  const onSave = () => {
    const d = { ...draft, id: draft.id ?? pendingId };
    const { errors: errs, warnings } = validateDraft(d, todayISO());
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast({ text: 'Verifică câmpurile marcate cu roșu.', tone: 'error' });
      window.setTimeout(() => document.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
      return;
    }
    const w = draftToWorkout(d);
    if (warnings.length) {
      setWarning(warnings.join(' '));
      return;
    }
    proceedAfterWarnings(w);
  };

  const titles: Record<WorkoutKind, string> = { run: 'Alergare nouă', interval: 'Intervale noi', race: 'Concurs nou' };
  const title = props.mode === 'edit' ? 'Modifică' : titles[draft.kind];

  return (
    <div className="mx-auto w-full max-w-xl px-5 pb-40 safe-top">
      <header className="flex min-h-16 items-center gap-2 pt-3 pb-1">
        <IconButton label="Închide fără să salvezi" className="-ml-2" onClick={() => (dirty ? setConfirmClose(true) : void discard())}>
          <X size={28} />
        </IconButton>
        <h1 className="num flex-1 truncate text-[1.9rem] font-semibold">{title}</h1>
      </header>

      <Segmented<WorkoutKind>
        label="Tipul înregistrării"
        value={draft.kind}
        onChange={switchKind}
        options={[
          { value: 'run', label: <><Footprints size={18} aria-hidden />Alergare</> },
          { value: 'interval', label: <><Zap size={18} aria-hidden />Intervale</> },
          { value: 'race', label: <><Medal size={18} aria-hidden />Concurs</> },
        ]}
      />

      {restored ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-raised px-4 py-3 text-[0.95rem]">
          <span className="flex-1 text-ink-2">Am recuperat datele nesalvate de mai devreme.</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clearStoredDraft();
              setDraft(emptyDraft(draft.kind, { location: recentLocations[0] ?? '', runType: lastRunType }));
              setRestored(false);
            }}
          >
            Începe din nou
          </Button>
        </div>
      ) : null}

      <div className="mt-6">
        {draft.kind === 'race' ? <RaceHeaderFields draft={draft} set={set} setDraft={setDraft} errors={errors} /> : null}
        {draft.kind === 'interval' ? (
          <>
            <WhereWhen draft={draft} set={set} errors={errors} recentLocations={recentLocations} />
            <IntervalEditor draft={draft} setDraft={setDraft} errors={errors} />
          </>
        ) : (
          <>
            <RunNumbers draft={draft} set={set} setDraft={setDraft} errors={errors} />
            <WhereWhen draft={draft} set={set} errors={errors} recentLocations={recentLocations} />
          </>
        )}
        {draft.kind === 'run' ? <RunTypeField draft={draft} set={set} onSwitch={switchKind} /> : null}
        {draft.kind === 'race' ? (
          <RaceResultFields
            draft={draft}
            set={set}
            errors={errors}
            pendingId={draft.id ?? pendingId}
            onPhotoAdded={(id) => addedPhotos.current.push(id)}
            onPhotoRemoved={(id) => {
              set('photoIds', draft.photoIds.filter((p) => p !== id));
              if (addedPhotos.current.includes(id)) {
                addedPhotos.current = addedPhotos.current.filter((p) => p !== id);
                void deleteAttachment(id);
              } else setRemovedPhotos((r) => [...r, id]);
            }}
          />
        ) : null}
        <Field label="Urcare totală" optional htmlFor="f-elev" error={errors.elevation}>
          <NumberField id="f-elev" value={draft.elevation} onChange={(v) => set('elevation', v)} suffix="m" invalid={!!errors.elevation} />
        </Field>
        <Field label="Note" optional htmlFor="f-notes" hint="Cum te-ai simțit, vremea, traseul…">
          <textarea
            id="f-notes"
            value={draft.notes}
            onChange={(e) => set('notes', e.target.value)}
            rows={3}
            className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-[1.05rem] outline-none focus:border-amber"
          />
        </Field>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-3 px-5 py-3">
          <Button variant="primary" size="lg" className="flex-1" disabled={saving} onClick={onSave}>
            {props.mode === 'edit' ? 'Salvează modificările' : 'Salvează'}
          </Button>
        </div>
      </div>

      <ConfirmSheet
        open={confirmClose}
        title={props.mode === 'edit' ? 'Renunți la modificări?' : 'Renunți la această alergare?'}
        body={props.mode === 'edit' ? 'Modificările nesalvate se pierd. Alergarea rămâne cum era.' : 'Datele introduse nu vor fi salvate.'}
        confirmLabel="Renunță"
        cancelLabel="Continuă editarea"
        danger
        onConfirm={() => void discard()}
        onClose={() => setConfirmClose(false)}
      />
      <ConfirmSheet
        open={warning != null}
        title="Verifică datele"
        body={warning}
        confirmLabel="Salvează oricum"
        cancelLabel="Corectez"
        onConfirm={() => proceedAfterWarnings(draftToWorkout({ ...draft, id: draft.id ?? pendingId }))}
        onClose={() => setWarning(null)}
      />
      <DuplicateSheet dupes={dupes} onClose={() => setDupes(null)} onSave={(w, trash) => void doSave(w, trash)} />
    </div>
  );
}

/* ---------------- Sub-forms ---------------- */

type SetFn = <K extends keyof WorkoutDraft>(key: K, value: WorkoutDraft[K]) => void;

function RunNumbers({
  draft,
  set,
  setDraft,
  errors,
}: {
  draft: WorkoutDraft;
  set: SetFn;
  setDraft: React.Dispatch<React.SetStateAction<WorkoutDraft>>;
  errors: Record<string, string>;
}) {
  const auto = draftAutoPace(draft);
  return (
    <>
      <Field label={draft.kind === 'race' ? 'Distanța concursului' : 'Distanță'} htmlFor="f-dist" error={errors.distance}>
        <NumberField
          id="f-dist"
          big
          decimal
          value={draft.distance}
          onChange={(v) => set('distance', v)}
          placeholder="0,0"
          suffix="km"
          invalid={!!errors.distance}
        />
      </Field>
      <Field label={draft.kind === 'race' ? 'Timp final' : 'Timp total'} htmlFor="f-time" error={errors.duration}>
        <DurationField id="f-time" value={draft.duration} onChange={(v) => set('duration', v)} invalid={!!errors.duration} />
        {draft.timeUnknown ? <p className="mt-1.5 text-[0.9rem] text-ink-3">Alergarea nu are timp notat; poți lăsa gol.</p> : null}
      </Field>

      <div className="mb-5 rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <div className="flex items-center gap-1.5 text-[0.95rem] font-semibold">
              <span className="h-2 w-2 rounded-full bg-pace" aria-hidden />
              Ritm mediu
            </div>
            <div className="text-[0.85rem] text-ink-3">{draft.paceManual ? 'introdus manual' : 'calculat automat din distanță și timp'}</div>
          </div>
          {!draft.paceManual ? (
            <span className="num text-[2rem] font-semibold" aria-live="polite">
              {formatPace(auto)}
              <span className="ml-1 font-sans text-[0.95rem] font-normal text-ink-3">/km</span>
            </span>
          ) : null}
        </div>
        {draft.paceManual ? (
          <div className="mt-3">
            <div className="flex items-start gap-2">
              <label className="flex flex-1 flex-col items-center">
                <input
                  value={draft.paceMin}
                  inputMode="numeric"
                  maxLength={2}
                  aria-label="Minute pe km"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => set('paceMin', e.target.value.replace(/\D/g, ''))}
                  className={cx('num h-14 w-full rounded-2xl border bg-bg text-center text-[1.8rem] font-semibold outline-none focus:border-amber', errors.pace ? 'border-bad' : 'border-line')}
                />
                <span className="mt-1 text-[0.85rem] text-ink-3">min</span>
              </label>
              <span className="num pt-2 text-[1.8rem] text-ink-3">:</span>
              <label className="flex flex-1 flex-col items-center">
                <input
                  value={draft.paceSec}
                  inputMode="numeric"
                  maxLength={2}
                  aria-label="Secunde pe km"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => set('paceSec', e.target.value.replace(/\D/g, ''))}
                  className={cx('num h-14 w-full rounded-2xl border bg-bg text-center text-[1.8rem] font-semibold outline-none focus:border-amber', errors.pace ? 'border-bad' : 'border-line')}
                />
                <span className="mt-1 text-[0.85rem] text-ink-3">sec / km</span>
              </label>
            </div>
            {errors.pace ? <p className="mt-1 text-[0.92rem] text-bad">{errors.pace}</p> : null}
            <Button size="sm" variant="ghost" className="mt-1 -ml-2" onClick={() => setDraft((d) => ({ ...d, paceManual: false, paceMin: '', paceSec: '' }))}>
              Folosește ritmul calculat ({formatPace(auto)})
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="mt-1 -ml-2"
            icon={<Pencil size={16} />}
            onClick={() => {
              const p = auto != null ? Math.round(auto) : null;
              setDraft((d) => ({
                ...d,
                paceManual: true,
                paceMin: p != null ? String(Math.floor(p / 60)) : '',
                paceSec: p != null ? String(p % 60).padStart(2, '0') : '',
              }));
            }}
          >
            Modifică ritmul
          </Button>
        )}
      </div>

      <Field
        label="Puls mediu"
        optional={draft.kind !== 'run'}
        htmlFor="f-hr"
        error={errors.hr}
        hint={draft.kind === 'run' ? undefined : 'Dacă ai purtat ceasul.'}
      >
        <NumberField id="f-hr" value={draft.noHr ? '' : draft.hr} onChange={(v) => set('hr', v)} suffix="bpm" invalid={!!errors.hr} placeholder={draft.noHr ? 'fără date' : ''} />
        {draft.kind === 'run' ? (
          <label className="mt-2 flex min-h-11 items-center gap-3 text-[0.98rem] text-ink-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--amber)]"
              checked={draft.noHr}
              onChange={(e) => setDraft((d) => ({ ...d, noHr: e.target.checked, hr: e.target.checked ? '' : d.hr }))}
            />
            Fără date de puls pentru această alergare
          </label>
        ) : null}
      </Field>
    </>
  );
}

function WhereWhen({ draft, set, errors, recentLocations }: { draft: WorkoutDraft; set: SetFn; errors: Record<string, string>; recentLocations: string[] }) {
  const today = todayISO();
  const yesterday = addDaysISO(today, -1);
  const quick = recentLocations.filter((l) => l !== draft.location).slice(0, 4);
  return (
    <>
      <Field label="Locație" htmlFor="f-loc" error={errors.location}>
        <TextInput id="f-loc" value={draft.location} onChange={(v) => set('location', v)} placeholder="ex. Sibiu, Parcul Sub Arini" list="cr-locations" invalid={!!errors.location} />
        <datalist id="cr-locations">
          {recentLocations.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
        {quick.length > 0 ? (
          <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
            {quick.map((l) => (
              <button key={l} type="button" onClick={() => set('location', l)} className="min-h-10 shrink-0 rounded-full border border-line px-3.5 text-[0.93rem] text-ink-2">
                {l}
              </button>
            ))}
          </div>
        ) : null}
      </Field>
      <Field label="Data" htmlFor="f-date" error={errors.date} hint={formatDateLong(draft.date || today)}>
        <div className="flex gap-2">
          <Chips
            label="Data rapidă"
            value={draft.date === today ? 'azi' : draft.date === yesterday ? 'ieri' : 'alta'}
            onChange={(v) => v !== 'alta' && set('date', v === 'azi' ? today : yesterday)}
            options={[
              { value: 'azi', label: 'Azi' },
              { value: 'ieri', label: 'Ieri' },
            ]}
          />
          <input
            id="f-date"
            type="date"
            value={draft.date}
            max={today}
            onChange={(e) => set('date', e.target.value)}
            aria-invalid={!!errors.date || undefined}
            className={cx('h-11 min-w-0 flex-1 rounded-full border bg-surface px-4 text-[1rem] outline-none focus:border-amber', errors.date ? 'border-bad' : 'border-line')}
          />
        </div>
      </Field>
    </>
  );
}

function RunTypeField({ draft, set, onSwitch }: { draft: WorkoutDraft; set: SetFn; onSwitch: (k: WorkoutKind) => void }) {
  return (
    <Field label="Tipul alergării">
      <Chips<RunType>
        label="Tipul alergării"
        size="sm"
        value={draft.runType}
        onChange={(v) => set('runType', v)}
        options={RUN_TYPES_FOR_FORM.map((t) => ({ value: t, label: RUN_TYPE_LABEL[t] }))}
      />
      {draft.runType === 'interval' ? (
        <div className="mt-3 rounded-2xl bg-raised px-4 py-3 text-[0.95rem] text-ink-2">
          Vrei să notezi fiecare interval (distanță și timp)?{' '}
          <button type="button" className="font-semibold text-accent underline underline-offset-4" onClick={() => onSwitch('interval')}>
            Notează pe intervale
          </button>
        </div>
      ) : null}
      {draft.runType === 'race' ? (
        <div className="mt-3 rounded-2xl bg-raised px-4 py-3 text-[0.95rem] text-ink-2">
          A fost un concurs oficial?{' '}
          <button type="button" className="font-semibold text-accent underline underline-offset-4" onClick={() => onSwitch('race')}>
            Notează-l la concursuri
          </button>{' '}
          — apare la recorduri și în istoricul concursurilor.
        </div>
      ) : null}
    </Field>
  );
}

function RaceHeaderFields({
  draft,
  set,
  setDraft,
  errors,
}: {
  draft: WorkoutDraft;
  set: SetFn;
  setDraft: React.Dispatch<React.SetStateAction<WorkoutDraft>>;
  errors: Record<string, string>;
}) {
  const types: RaceType[] = ['5k', '10k', 'half', 'marathon', 'trail', 'ultra', 'other'];
  return (
    <>
      <Field label="Numele concursului" htmlFor="f-event" error={errors.eventName}>
        <TextInput id="f-event" value={draft.eventName} onChange={(v) => set('eventName', v)} placeholder="ex. Semimaratonul Sibiului" invalid={!!errors.eventName} />
      </Field>
      <Field label="Proba">
        <Chips<RaceType>
          label="Proba"
          size="sm"
          value={draft.raceType}
          onChange={(rt) =>
            setDraft((d) => {
              const prevDefault = raceTypeDefaultDistance(d.raceType);
              const keep = d.distance && d.distance !== prevDefault;
              return { ...d, raceType: rt, distance: keep ? d.distance : raceTypeDefaultDistance(rt) || d.distance };
            })
          }
          options={types.map((t) => ({ value: t, label: RACE_TYPE_LABEL[t] }))}
        />
      </Field>
    </>
  );
}

function RaceResultFields({
  draft,
  set,
  errors,
  pendingId,
  onPhotoAdded,
  onPhotoRemoved,
}: {
  draft: WorkoutDraft;
  set: SetFn;
  errors: Record<string, string>;
  pendingId: string;
  onPhotoAdded: (id: string) => void;
  onPhotoRemoved: (id: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const ids: string[] = [];
    for (const f of Array.from(files)) {
      const blob = await resizeImage(f);
      const id = newId();
      await putAttachment({ id, workoutId: pendingId, name: f.name || 'foto.jpg', mime: blob.type || 'image/jpeg', blob, createdAt: new Date().toISOString() });
      onPhotoAdded(id);
      ids.push(id);
    }
    set('photoIds', [...draft.photoIds, ...ids]);
    setBusy(false);
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Loc în clasament" optional htmlFor="f-pos" error={errors.position}>
          <NumberField id="f-pos" value={draft.position} onChange={(v) => set('position', v)} invalid={!!errors.position} />
        </Field>
        <Field label="Din câți" optional htmlFor="f-part" error={errors.participants}>
          <NumberField id="f-part" value={draft.participants} onChange={(v) => set('participants', v)} invalid={!!errors.participants} />
        </Field>
        <Field label="Categorie" optional htmlFor="f-cat">
          <TextInput id="f-cat" value={draft.category} onChange={(v) => set('category', v)} placeholder="ex. M50" />
        </Field>
        <Field label="Loc la categorie" optional htmlFor="f-catpos" error={errors.categoryPosition}>
          <NumberField id="f-catpos" value={draft.categoryPosition} onChange={(v) => set('categoryPosition', v)} invalid={!!errors.categoryPosition} />
        </Field>
      </div>
      <Field label="Fotografii sau diplomă" optional>
        <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
          {draft.photoIds.map((id) => (
            <PhotoThumb key={id} id={id} onRemove={() => onPhotoRemoved(id)} onOpen={() => setViewing(id)} />
          ))}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl border border-dashed border-line text-ink-2"
          >
            <span className="flex flex-col items-center gap-1 text-[0.85rem]">
              <Camera size={24} />
              {busy ? 'Se salvează…' : 'Adaugă'}
            </span>
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void addFiles(e.target.files).then(() => (e.target.value = ''))} />
      </Field>
      <PhotoViewer id={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

/* ---------------- Interval editor ---------------- */

function IntervalEditor({
  draft,
  setDraft,
  errors,
}: {
  draft: WorkoutDraft;
  setDraft: React.Dispatch<React.SetStateAction<WorkoutDraft>>;
  errors: Record<string, string>;
}) {
  const [repeatOpen, setRepeatOpen] = useState(false);
  const labels = segmentLabels(
    draft.segments.map((s) => ({ id: s.id, type: s.type, customLabel: s.customLabel, distanceKm: 0, durationSec: 0, avgHr: null, inputUnit: s.unit })),
  );
  const valid = draft.segments
    .map((s) => ({ s, km: segmentDistanceKm(s), sec: segmentDurationSec(s) }))
    .filter((x) => x.km && x.sec);
  const summary = summarizeSegments(
    valid.map(({ s, km, sec }) => ({ id: s.id, type: s.type, customLabel: s.customLabel, distanceKm: km!, durationSec: sec!, avgHr: null, inputUnit: s.unit })),
  );
  const fastestId = summary.fastestIndex != null ? valid[summary.fastestIndex]?.s.id : null;

  const update = (id: string, patch: Partial<SegmentDraft>) =>
    setDraft((d) => ({ ...d, segments: d.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const segs = [...d.segments];
      const j = i + dir;
      if (j < 0 || j >= segs.length) return d;
      [segs[i], segs[j]] = [segs[j], segs[i]];
      return { ...d, segments: segs };
    });
  const removeSeg = (id: string) => setDraft((d) => ({ ...d, segments: d.segments.filter((s) => s.id !== id) }));
  const add = (type: SegmentType) => setDraft((d) => ({ ...d, segments: [...d.segments, newSegmentDraft(type, type === 'cooldown' ? '1' : type === 'warmup' ? '2' : '')] }));

  return (
    <section aria-label="Segmente" className="mb-6">
      <h2 className="num mb-1 text-[1.45rem] font-semibold">Segmente</h2>
      <p className="mb-4 text-[0.95rem] text-ink-3">Distanța și timpul fiecărei bucăți. Totalul se calculează automat.</p>
      {errors.segments ? (
        <p role="alert" className="mb-3 text-[0.95rem] font-medium text-bad">
          {errors.segments}
        </p>
      ) : null}
      <ol className="flex flex-col gap-3">
        {draft.segments.map((s, i) => {
          const km = segmentDistanceKm(s);
          const sec = segmentDurationSec(s);
          const pace = km && sec ? calcPace(sec, km) : null;
          const isFast = s.type === 'fast' || s.type === 'custom';
          return (
            <li key={s.id} className={cx('rounded-3xl border bg-surface p-4', s.id === fastestId ? 'border-amber' : 'border-line')}>
              <div className="flex items-center gap-1">
                <span className={cx('h-3 w-3 shrink-0 rounded-full', isFast ? 'bg-amber' : s.type === 'recovery' ? 'bg-pace' : 'bg-line')} aria-hidden />
                <span className="ml-1.5 flex-1 truncate text-[1.08rem] font-semibold">
                  {labels[i]}
                  {s.id === fastestId ? <span className="ml-2 text-[0.85rem] font-semibold text-accent">cel mai rapid</span> : null}
                </span>
                <IconButton label="Mută mai sus" className="h-10 w-10" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp size={20} />
                </IconButton>
                <IconButton label="Mută mai jos" className="h-10 w-10" disabled={i === draft.segments.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown size={20} />
                </IconButton>
                <IconButton label="Șterge segmentul" className="h-10 w-10" onClick={() => removeSeg(s.id)}>
                  <Trash size={19} />
                </IconButton>
              </div>
              <div className="mt-3">
                <Chips<SegmentType>
                  label="Tipul segmentului"
                  size="sm"
                  scroll
                  value={s.type}
                  onChange={(t) => update(s.id, { type: t })}
                  options={(['warmup', 'fast', 'recovery', 'cooldown', 'custom'] as SegmentType[]).map((t) => ({ value: t, label: SEGMENT_TYPE_LABEL[t] }))}
                />
              </div>
              {s.type === 'custom' ? (
                <div className="mt-3">
                  <TextInput value={s.customLabel} onChange={(v) => update(s.id, { customLabel: v })} placeholder="Numele segmentului, ex. Deal" invalid={!!errors[`seg-${s.id}-label`]} />
                </div>
              ) : null}
              <div className="mt-3 grid grid-cols-[1fr_auto] items-start gap-3">
                <div>
                  <div className="mb-1 text-[0.88rem] text-ink-2">Distanță</div>
                  <div className="flex gap-2">
                    <input
                      value={s.distance}
                      inputMode="decimal"
                      aria-label={`Distanța — ${labels[i]}`}
                      aria-invalid={!!errors[`seg-${s.id}-distance`] || undefined}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => update(s.id, { distance: e.target.value.replace(/[^\d.,]/g, '') })}
                      className={cx('num h-13 w-full min-w-0 rounded-2xl border bg-bg px-3 text-[1.5rem] font-semibold outline-none focus:border-amber', errors[`seg-${s.id}-distance`] ? 'border-bad' : 'border-line')}
                    />
                    <div className="flex shrink-0 overflow-hidden rounded-2xl border border-line" role="radiogroup" aria-label="Unitate">
                      {(['m', 'km'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          role="radio"
                          aria-checked={s.unit === u}
                          onClick={() => {
                            if (u === s.unit) return;
                            const v = segmentDistanceKm(s);
                            const converted = v == null ? s.distance : u === 'm' ? String(Math.round(v * 1000)) : String(v).replace('.', ',');
                            update(s.id, { unit: u, distance: converted });
                          }}
                          className={cx('min-w-11 px-2.5 text-[0.95rem] font-semibold', s.unit === u ? 'bg-amber text-amber-ink' : 'text-ink-2')}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[0.88rem] text-ink-2">Timp</div>
                  <div className="flex items-center gap-1">
                    <input
                      value={s.min}
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="0"
                      aria-label={`Minute — ${labels[i]}`}
                      aria-invalid={!!errors[`seg-${s.id}-time`] || undefined}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => update(s.id, { min: e.target.value.replace(/\D/g, '') })}
                      className={cx('num h-13 w-14 rounded-2xl border bg-bg text-center text-[1.5rem] font-semibold outline-none focus:border-amber', errors[`seg-${s.id}-time`] ? 'border-bad' : 'border-line')}
                    />
                    <span className="num text-[1.5rem] text-ink-3">:</span>
                    <input
                      value={s.sec}
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="00"
                      aria-label={`Secunde — ${labels[i]}`}
                      aria-invalid={!!errors[`seg-${s.id}-time`] || undefined}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => update(s.id, { sec: e.target.value.replace(/\D/g, '') })}
                      className={cx('num h-13 w-14 rounded-2xl border bg-bg text-center text-[1.5rem] font-semibold outline-none focus:border-amber', errors[`seg-${s.id}-time`] ? 'border-bad' : 'border-line')}
                    />
                  </div>
                </div>
              </div>
              {errors[`seg-${s.id}-distance`] || errors[`seg-${s.id}-time`] || errors[`seg-${s.id}-hr`] || errors[`seg-${s.id}-label`] ? (
                <p className="mt-2 text-[0.9rem] text-bad">
                  {[errors[`seg-${s.id}-label`], errors[`seg-${s.id}-distance`], errors[`seg-${s.id}-time`], errors[`seg-${s.id}-hr`]].filter(Boolean).join(' ')}
                </p>
              ) : null}
              <div className="mt-3 flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <input
                    value={s.hr}
                    inputMode="numeric"
                    maxLength={3}
                    placeholder="—"
                    aria-label={`Puls (opțional) — ${labels[i]}`}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => update(s.id, { hr: e.target.value.replace(/\D/g, '') })}
                    className="h-11 w-18 rounded-xl border border-line bg-bg text-center text-[1.1rem] outline-none focus:border-amber"
                  />
                  <span className="text-[0.88rem] text-ink-3">bpm (opțional)</span>
                </div>
                <span className="ml-auto text-right">
                  <span className="num text-[1.4rem] font-semibold">{formatPace(pace)}</span>
                  <span className="ml-1 text-[0.88rem] text-ink-3">/km</span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button icon={<Repeat size={19} />} onClick={() => setRepeatOpen(true)}>
          Repetări
        </Button>
        <Button icon={<Plus size={19} />} onClick={() => add('fast')}>
          Interval
        </Button>
        <Button icon={<Plus size={19} />} onClick={() => add('recovery')}>
          Recuperare
        </Button>
        <Button icon={<Plus size={19} />} onClick={() => add('cooldown')}>
          Revenire
        </Button>
      </div>

      <div className="mt-6">
        <StatBoard>
          <BoardCell>
            <Stat label="Distanță totală" value={formatKm(summary.totalDistanceKm)} unit="km" />
          </BoardCell>
          <BoardCell>
            <Stat label="Timp total" value={formatClock(summary.totalDurationSec)} />
          </BoardCell>
          <BoardCell>
            <Stat label="Ritm intervale rapide" value={formatPace(summary.fastAvgPace)} unit="/km" accent="pace" />
          </BoardCell>
          <BoardCell>
            <Stat label="Ritm recuperări" value={formatPace(summary.recoveryAvgPace)} unit="/km" />
          </BoardCell>
        </StatBoard>
      </div>

      <div className="mt-5">
        <Field label="Puls mediu pe tot antrenamentul" optional htmlFor="f-hr" error={errors.hr}>
          <NumberField id="f-hr" value={draft.hr} onChange={(v) => setDraft((d) => ({ ...d, hr: v }))} suffix="bpm" invalid={!!errors.hr} />
        </Field>
      </div>

      <RepeatSheet
        open={repeatOpen}
        onClose={() => setRepeatOpen(false)}
        onAdd={(segs) => {
          setDraft((d) => {
            // Insert before a trailing cool-down if there is one.
            const lastIdx = d.segments.length - 1;
            if (lastIdx >= 0 && d.segments[lastIdx].type === 'cooldown') {
              return { ...d, segments: [...d.segments.slice(0, lastIdx), ...segs, d.segments[lastIdx]] };
            }
            return { ...d, segments: [...d.segments, ...segs] };
          });
          setRepeatOpen(false);
        }}
      />
    </section>
  );
}

function RepeatSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (segs: SegmentDraft[]) => void }) {
  const [reps, setReps] = useState('3');
  const [fast, setFast] = useState('500');
  const [fastUnit, setFastUnit] = useState<'m' | 'km'>('m');
  const [rec, setRec] = useState('500');
  const [recUnit, setRecUnit] = useState<'m' | 'km'>('m');
  const [lastRec, setLastRec] = useState(false);
  const n = Math.min(30, Math.max(1, Number(reps) || 1));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Adaugă repetări"
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={() => onAdd(repeatSegments(n, fast, fastUnit, rec, recUnit, lastRec))}>
          Adaugă {n} × {fast || '?'} {fastUnit}
        </Button>
      }
    >
      <p className="mb-4 text-[0.98rem] text-ink-2">Creează dintr-o dată intervalele rapide și recuperările. Timpii îi completezi după.</p>
      <Field label="Câte repetări">
        <NumberField value={reps} onChange={setReps} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Interval rapid">
          <NumberField decimal value={fast} onChange={setFast} />
          <div className="mt-2">
            <Chips<'m' | 'km'> label="Unitate interval" size="sm" value={fastUnit} onChange={setFastUnit} options={[{ value: 'm', label: 'm' }, { value: 'km', label: 'km' }]} />
          </div>
        </Field>
        <Field label="Recuperare">
          <NumberField decimal value={rec} onChange={setRec} placeholder="fără" />
          <div className="mt-2">
            <Chips<'m' | 'km'> label="Unitate recuperare" size="sm" value={recUnit} onChange={setRecUnit} options={[{ value: 'm', label: 'm' }, { value: 'km', label: 'km' }]} />
          </div>
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-[0.98rem] text-ink-2">
        <input type="checkbox" className="h-5 w-5 accent-[var(--amber)]" checked={lastRec} onChange={(e) => setLastRec(e.target.checked)} />
        Recuperare și după ultimul interval
      </label>
    </Sheet>
  );
}

function DuplicateSheet({
  dupes,
  onClose,
  onSave,
}: {
  dupes: { candidate: Workout; matches: Workout[] } | null;
  onClose: () => void;
  onSave: (w: Workout, trash: string[]) => void;
}) {
  if (!dupes) return null;
  const { candidate, matches } = dupes;
  const m = matches[0];
  const isRace = candidate.kind === 'race';
  return (
    <Sheet
      open
      onClose={onClose}
      title="Posibilă dublură"
      footer={
        <div className="flex flex-col gap-2">
          {isRace ? (
            <>
              <Button variant="primary" size="lg" onClick={() => { onClose(); onSave(candidate, matches.map((x) => x.id)); }}>
                Înlocuiește alergarea cu concursul
              </Button>
              <Button onClick={() => { onClose(); onSave(candidate, []); }}>Păstrează-le pe amândouă</Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="lg" onClick={() => { onClose(); navigate(`/alergari/${m.id}`, { replace: true }); }}>
                Nu o mai adăuga
              </Button>
              <Button onClick={() => { onClose(); onSave(candidate, []); }}>Salvează oricum</Button>
            </>
          )}
        </div>
      }
    >
      <p className="text-[1.02rem] leading-relaxed text-ink-2">
        {isRace ? (
          <>
            Pe {formatDateLong(candidate.date)} ai notat deja o alergare de <strong className="text-ink">{formatKm(m.distanceKm)} km</strong> ({m.location}).
            Dacă este chiar acest concurs, înlocuiește-o, ca distanța să nu fie numărată de două ori în statistici. Alergarea veche ajunge în coș și poate fi recuperată.
          </>
        ) : (
          <>
            Pe {formatDateLong(candidate.date)} există deja concursul <strong className="text-ink">{workoutTitle(m)}</strong> ({formatKm(m.distanceKm)} km).
            Concursurile se numără deja în statistici — dacă e aceeași alergare, nu o adăuga din nou.
          </>
        )}
      </p>
      <p className="mt-3 text-[0.92rem] text-ink-3">
        {formatKm(m.distanceKm)} km, {m.durationSec > 0 ? formatClock(m.durationSec) : 'fără timp'}, {formatHr(m.avgHr)} bpm
      </p>
    </Sheet>
  );
}
