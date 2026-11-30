import { Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Chips, Empty, Field, IconButton, Page, Sheet, cx } from '../components/ui';
import { WorkoutList } from '../components/workout';
import { formatKm, formatMonthKey, monthName, monthKey, plural, yearOf, capitalize } from '../lib/format';
import { computeTotals, groupBy, yearsWithData } from '../lib/stats';
import type { RunType, Workout } from '../lib/types';
import { compareChrono, RUN_TYPE_LABEL } from '../lib/workout';
import { navigate } from '../router';
import { useApp } from '../store';

type KindFilter = 'all' | 'run' | 'interval' | 'race';

interface Filters {
  kind: KindFilter;
  year: number | null;
  month: number | null;
  runType: RunType | null;
  from: string;
  to: string;
}

const PAGE = 120;

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function HistoryScreen({ query }: { query: URLSearchParams }) {
  const { workouts } = useApp();
  const initialMonth = query.get('luna');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>(() => ({
    kind: (query.get('tip') as KindFilter) ?? 'all',
    year: initialMonth ? Number(initialMonth.slice(0, 4)) : query.get('an') ? Number(query.get('an')) : null,
    month: initialMonth ? Number(initialMonth.slice(5, 7)) : null,
    runType: null,
    from: '',
    to: '',
  }));
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const years = yearsWithData(workouts);
  const filtered = useMemo(() => {
    const nq = norm(q.trim());
    return workouts
      .filter((w) => filters.kind === 'all' || w.kind === filters.kind)
      .filter((w) => filters.year == null || yearOf(w.date) === filters.year)
      .filter((w) => filters.month == null || Number(w.date.slice(5, 7)) === filters.month)
      .filter((w) => filters.runType == null || w.runType === filters.runType)
      .filter((w) => !filters.from || w.date >= filters.from)
      .filter((w) => !filters.to || w.date <= filters.to)
      .filter((w) => !nq || norm(`${w.location} ${w.race?.eventName ?? ''} ${w.notes}`).includes(nq))
      .sort((a, b) => -compareChrono(a, b));
  }, [workouts, filters, q]);

  const totals = computeTotals(filtered);
  const shown = filtered.slice(0, limit);
  const groups = [...groupBy(shown, (w) => monthKey(w.date))];
  const monthTotals = useMemo(() => groupBy(filtered, (w) => monthKey(w.date)), [filtered]);
  const activeCount =
    (filters.year != null ? 1 : 0) + (filters.month != null ? 1 : 0) + (filters.runType ? 1 : 0) + (filters.from || filters.to ? 1 : 0);

  return (
    <Page title="Alergările mele">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Caută după locație, concurs, note"
            aria-label="Caută"
            className="h-13 w-full rounded-2xl border border-line bg-surface pr-4 pl-11 text-[1.02rem] outline-none focus:border-amber"
          />
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cx('relative grid h-13 w-13 shrink-0 place-items-center rounded-2xl border', activeCount ? 'border-amber bg-amber-soft text-accent' : 'border-line bg-surface text-ink-2')}
          aria-label={`Filtre${activeCount ? ` (${activeCount} active)` : ''}`}
        >
          <SlidersHorizontal size={22} />
          {activeCount ? <span className="absolute -top-1.5 -right-1.5 grid h-6 w-6 place-items-center rounded-full bg-amber text-[0.8rem] font-bold text-amber-ink">{activeCount}</span> : null}
        </button>
      </div>

      <div className="mt-3">
        <Chips<KindFilter>
          label="Tip"
          size="sm"
          scroll
          value={filters.kind}
          onChange={(kind) => setFilters((f) => ({ ...f, kind }))}
          options={[
            { value: 'all', label: 'Toate' },
            { value: 'run', label: 'Alergări' },
            { value: 'interval', label: 'Intervale' },
            { value: 'race', label: 'Concursuri' },
          ]}
        />
      </div>

      {activeCount ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {filters.year != null ? <FilterPill text={String(filters.year)} onClear={() => setFilters((f) => ({ ...f, year: null }))} /> : null}
          {filters.month != null ? <FilterPill text={capitalize(monthName(filters.month))} onClear={() => setFilters((f) => ({ ...f, month: null }))} /> : null}
          {filters.runType ? <FilterPill text={RUN_TYPE_LABEL[filters.runType]} onClear={() => setFilters((f) => ({ ...f, runType: null }))} /> : null}
          {filters.from || filters.to ? (
            <FilterPill text={`${filters.from || '…'} → ${filters.to || '…'}`} onClear={() => setFilters((f) => ({ ...f, from: '', to: '' }))} />
          ) : null}
        </div>
      ) : null}

      {workouts.length === 0 ? (
        <Empty title="Nicio alergare încă" body="După prima alergare, aici vei vedea tot istoricul." action={<Button variant="primary" onClick={() => navigate('/adauga')}>Adaugă alergare</Button>} />
      ) : filtered.length === 0 ? (
        <Empty title="Nimic găsit" body="Nicio alergare nu se potrivește cu căutarea sau filtrele alese." action={<Button onClick={() => { setQ(''); setFilters({ kind: 'all', year: null, month: null, runType: null, from: '', to: '' }); }}>Șterge filtrele</Button>} />
      ) : (
        <>
          <p className="mt-4 text-[0.98rem] text-ink-2">
            {plural(totals.count, 'înregistrare', 'înregistrări')}, <span className="font-semibold text-ink">{formatKm(totals.distanceKm, { decimals: 1 })} km</span>
          </p>
          {groups.map(([mk, items]) => {
            const t = computeTotals(monthTotals.get(mk) ?? items);
            return (
              <section key={mk} aria-label={formatMonthKey(mk)} className="mt-6">
                <div className="sticky top-0 z-10 -mx-5 flex items-baseline justify-between border-b border-line bg-bg/95 px-5 py-2 backdrop-blur">
                  <h2 className="num text-[1.3rem] font-semibold">{formatMonthKey(mk)}</h2>
                  <span className="text-[0.92rem] text-ink-3">
                    {plural(t.count, 'alergare', 'alergări')}, {formatKm(t.distanceKm, { decimals: 1 })} km
                  </span>
                </div>
                <WorkoutList items={items} showYear={false} />
              </section>
            );
          })}
          {filtered.length > limit ? (
            <Button className="mt-4 w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Arată mai multe ({filtered.length - limit} rămase)
            </Button>
          ) : null}
        </>
      )}

      <button
        type="button"
        onClick={() => navigate('/adauga')}
        aria-label="Adaugă alergare"
        className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-20 grid h-16 w-16 place-items-center rounded-full bg-amber text-amber-ink shadow-[var(--shadow)]"
      >
        <Plus size={30} strokeWidth={2.6} />
      </button>

      <FilterSheet open={open} onClose={() => setOpen(false)} filters={filters} setFilters={setFilters} years={years} workouts={workouts} />
    </Page>
  );
}

function FilterPill({ text, onClear }: { text: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-raised py-1 pr-1 pl-3 text-[0.92rem]">
      {text}
      <IconButton label={`Elimină filtrul ${text}`} className="h-8 w-8" onClick={onClear}>
        <X size={16} />
      </IconButton>
    </span>
  );
}

function FilterSheet({
  open,
  onClose,
  filters,
  setFilters,
  years,
  workouts,
}: {
  open: boolean;
  onClose: () => void;
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  years: number[];
  workouts: Workout[];
}) {
  const runTypes = [...new Set(workouts.map((w) => w.runType))];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtre"
      footer={
        <div className="flex gap-3">
          <Button className="flex-1" onClick={() => setFilters((f) => ({ ...f, year: null, month: null, runType: null, from: '', to: '' }))}>
            Resetează
          </Button>
          <Button className="flex-1" variant="primary" onClick={onClose}>
            Gata
          </Button>
        </div>
      }
    >
      <Field label="Anul">
        <Chips<string>
          label="Anul"
          size="sm"
          value={filters.year == null ? 'all' : String(filters.year)}
          onChange={(v) => setFilters((f) => ({ ...f, year: v === 'all' ? null : Number(v) }))}
          options={[{ value: 'all', label: 'Toți' }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
        />
      </Field>
      <Field label="Luna">
        <Chips<string>
          label="Luna"
          size="sm"
          value={filters.month == null ? 'all' : String(filters.month)}
          onChange={(v) => setFilters((f) => ({ ...f, month: v === 'all' ? null : Number(v) }))}
          options={[{ value: 'all', label: 'Toate' }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: capitalize(monthName(i + 1)).slice(0, 3) }))]}
        />
      </Field>
      <Field label="Tipul alergării">
        <Chips<string>
          label="Tipul alergării"
          size="sm"
          value={filters.runType ?? 'all'}
          onChange={(v) => setFilters((f) => ({ ...f, runType: v === 'all' ? null : (v as RunType) }))}
          options={[{ value: 'all', label: 'Toate' }, ...runTypes.map((t) => ({ value: t, label: RUN_TYPE_LABEL[t] }))]}
        />
      </Field>
      <Field label="Interval de date" hint="Lasă gol pentru fără limită.">
        <div className="flex items-center gap-2">
          <input type="date" aria-label="De la" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-bg px-3" />
          <span className="text-ink-3">până la</span>
          <input type="date" aria-label="Până la" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-bg px-3" />
        </div>
      </Field>
    </Sheet>
  );
}
