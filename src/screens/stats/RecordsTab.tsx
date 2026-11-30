import { Medal, Footprints } from 'lucide-react';
import type { ReactNode } from 'react';
import { Empty, SectionTitle, cx } from '../../components/ui';
import { formatClock, formatDateLong, formatKm, formatMonthKey, formatNumber, formatPace, formatSecondsDiff, plural } from '../../lib/format';
import type { Performance, PeriodRecordEntry, Progression } from '../../lib/records';
import type { Workout } from '../../lib/types';
import { navigate } from '../../router';
import { useApp } from '../../store';

export function RecordsTab() {
  const { records, workouts } = useApp();
  if (workouts.length === 0) return <Empty title="Niciun record încă" body="Recordurile apar automat pe măsură ce adaugi alergări." />;

  return (
    <>
      <p className="mt-4 text-[0.95rem] leading-relaxed text-ink-3">
        Se actualizează singure la fiecare alergare salvată, modificată sau ștearsă. Un record pe distanță folosește doar un timp
        măsurat pe acea distanță: un concurs oficial, o alergare de antrenament cu distanța respectivă sau un interval rapid. Timpii nu se estimează din alergări mai lungi.
      </p>

      {records.distances.map((d) => (
        <section key={d.target.id} aria-label={d.target.label}>
          <SectionTitle>{d.target.label}</SectionTitle>
          {!d.race && !d.training ? (
            <p className="text-[0.98rem] text-ink-3">
              Încă niciun timp pe {d.target.id === 'half' || d.target.id === 'marathon' ? d.target.label.toLowerCase() : d.target.label}.
            </p>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
              {d.target.raceType ? <PerfRow kind="race" p={d.race} best={d.best} /> : null}
              <PerfRow kind="training" p={d.training} best={d.best} />
            </div>
          )}
        </section>
      ))}

      <SectionTitle>Alte recorduri</SectionTitle>
      <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        <WorkoutRecord title="Cea mai lungă alergare" p={records.longestRun} />
        <IntervalRecord title="Cel mai rapid interval (după ritm)" p={records.fastestInterval} byPace />
        <IntervalRecord title="Cel mai rapid interval de 500 m" p={records.fastest500Interval} />
        <IntervalRecord title="Cel mai rapid interval de 1 km" p={records.fastest1kInterval} />
        <PeriodRecord title="Cei mai mulți km într-o lună" p={records.highestMonthlyDistance} kind="month-km" />
        <PeriodRecord title="Cei mai mulți km într-un an" p={records.highestYearlyDistance} kind="year-km" />
        <PeriodRecord title="Cele mai multe alergări într-o lună" p={records.mostRunsInMonth} kind="month-count" />
      </div>
    </>
  );
}

function RecordShell({
  title,
  icon,
  value,
  sub,
  previous,
  onOpen,
  highlight,
}: {
  title: ReactNode;
  icon?: ReactNode;
  value: ReactNode;
  sub: ReactNode;
  previous?: ReactNode;
  onOpen?: () => void;
  highlight?: boolean;
}) {
  const Comp = onOpen ? 'button' : 'div';
  return (
    <Comp type={onOpen ? 'button' : undefined} onClick={onOpen} className={cx('block w-full px-4 py-3.5 text-left', highlight && 'bg-amber-soft')}>
      <div className="flex items-center gap-1.5 text-[0.9rem] text-ink-2">
        {icon}
        {title}
      </div>
      <div className="num text-[1.9rem] leading-tight font-semibold">{value}</div>
      <div className="text-[0.92rem] text-ink-2">{sub}</div>
      {previous ? <div className="mt-1 text-[0.88rem] text-ink-3">{previous}</div> : null}
    </Comp>
  );
}

function PerfRow({ kind, p, best }: { kind: 'race' | 'training'; p: Progression<Performance> | null; best: Performance | null }) {
  const title = kind === 'race' ? 'Concurs oficial' : 'Antrenament';
  const icon = kind === 'race' ? <Medal size={15} aria-hidden /> : <Footprints size={15} aria-hidden />;
  if (!p) return <RecordShell title={title} icon={icon} value={<span className="text-ink-3">–</span>} sub={kind === 'race' ? 'Niciun concurs pe această distanță' : 'Niciun timp de antrenament'} />;
  const c = p.current;
  return (
    <RecordShell
      title={title}
      icon={icon}
      highlight={best === c}
      onOpen={() => navigate(`/alergari/${c.workoutId}`)}
      value={
        <>
          {formatClock(c.timeSec)} <span className="font-sans text-[0.95rem] font-normal text-ink-3">{formatPace(c.pace)} /km</span>
        </>
      }
      sub={
        <>
          {c.source === 'interval' ? `${c.label}, ` : c.source === 'race' ? `${c.label}, ` : ''}
          {c.location}, {formatDateLong(c.date)}
          {Math.abs(c.distanceKm - Math.round(c.distanceKm)) > 0.001 && c.source !== 'race' ? ` (${formatKm(c.distanceKm)} km)` : ''}
        </>
      }
      previous={
        p.previous ? (
          <>
            Record anterior: {formatClock(p.previous.timeSec)} ({formatDateLong(p.previous.date)}).{' '}
            <span className="font-semibold text-good">Mai rapid cu {formatSecondsDiff(p.previous.timeSec - c.timeSec)}</span>
          </>
        ) : (
          'Primul timp înregistrat pe această distanță.'
        )
      }
    />
  );
}

function WorkoutRecord({ title, p }: { title: string; p: Progression<Workout> | null }) {
  if (!p) return <RecordShell title={title} value="–" sub="Nicio alergare încă" />;
  const c = p.current;
  return (
    <RecordShell
      title={title}
      onOpen={() => navigate(`/alergari/${c.id}`)}
      value={`${formatKm(c.distanceKm)} km`}
      sub={`${c.location}, ${formatDateLong(c.date)}`}
      previous={
        p.previous ? (
          <>
            Record anterior: {formatKm(p.previous.distanceKm)} km ({formatDateLong(p.previous.date)}).{' '}
            <span className="font-semibold text-good">+{formatKm(c.distanceKm - p.previous.distanceKm)} km</span>
          </>
        ) : undefined
      }
    />
  );
}

function IntervalRecord({ title, p, byPace }: { title: string; p: Progression<Performance> | null; byPace?: boolean }) {
  if (!p) return <RecordShell title={title} value="–" sub="Niciun interval potrivit încă" />;
  const c = p.current;
  const dist = c.distanceKm < 1 ? `${Math.round(c.distanceKm * 1000)} m` : `${formatKm(c.distanceKm)} km`;
  return (
    <RecordShell
      title={title}
      onOpen={() => navigate(`/alergari/${c.workoutId}`)}
      value={byPace ? `${formatPace(c.pace)} /km` : formatClock(c.timeSec)}
      sub={`${c.label}: ${dist}${byPace ? ` în ${formatClock(c.timeSec)}` : `, ${formatPace(c.pace)} /km`}; ${c.location}, ${formatDateLong(c.date)}`}
      previous={
        p.previous ? (
          <>
            Record anterior: {byPace ? `${formatPace(p.previous.pace)} /km` : formatClock(p.previous.timeSec)} ({formatDateLong(p.previous.date)}).{' '}
            <span className="font-semibold text-good">
              Mai rapid cu {formatSecondsDiff(byPace ? p.previous.pace - c.pace : p.previous.timeSec - c.timeSec)}
              {byPace ? ' pe km' : ''}
            </span>
          </>
        ) : undefined
      }
    />
  );
}

function PeriodRecord({ title, p, kind }: { title: string; p: Progression<PeriodRecordEntry> | null; kind: 'month-km' | 'year-km' | 'month-count' }) {
  if (!p) return <RecordShell title={title} value="–" sub="" />;
  const label = (e: PeriodRecordEntry) => (kind === 'year-km' ? e.key : formatMonthKey(e.key));
  const val = (e: PeriodRecordEntry) => (kind === 'month-count' ? plural(e.value, 'alergare', 'alergări') : `${formatKm(e.value, { decimals: 1 })} km`);
  const c = p.current;
  return (
    <RecordShell
      title={title}
      value={val(c)}
      sub={label(c)}
      onOpen={() => navigate(kind === 'year-km' ? `/alergari?an=${c.key}` : `/alergari?luna=${c.key}`)}
      previous={
        p.previous ? (
          <>
            Record anterior: {val(p.previous)} ({label(p.previous)}).{' '}
            <span className="font-semibold text-good">
              +{kind === 'month-count' ? formatNumber(c.value - p.previous.value) : `${formatKm(c.value - p.previous.value, { decimals: 1 })} km`}
            </span>
          </>
        ) : undefined
      }
    />
  );
}
