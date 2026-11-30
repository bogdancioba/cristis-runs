import { useMemo, useState } from 'react';
import { LineChart } from '../../components/charts';
import { BoardCell, Button, Chips, Empty, SectionTitle, Stat, StatBoard } from '../../components/ui';
import { WorkoutList } from '../../components/workout';
import { formatClock, formatDateShort, formatKm, formatPace, plural, todayISO, yearOf } from '../../lib/format';
import { intervalPerformances, progression, matchesDistance } from '../../lib/records';
import { computeTotals, inYear, yearsWithData } from '../../lib/stats';
import { compareChrono, summarizeSegments } from '../../lib/workout';
import { navigate } from '../../router';
import { useApp } from '../../store';

/** Interval-session statistics, kept separate from normal runs. */
export function IntervalsTab() {
  const { workouts } = useApp();
  const currentYear = yearOf(todayISO());
  const [period, setPeriod] = useState<string>('all');
  const scoped = useMemo(() => (period === 'all' ? workouts : inYear(workouts, Number(period))), [workouts, period]);
  const sessions = useMemo(() => scoped.filter((w) => w.kind === 'interval').sort(compareChrono), [scoped]);
  const untracked = scoped.filter((w) => w.kind === 'run' && w.runType === 'interval').length;

  const stats = useMemo(() => {
    const perf = intervalPerformances(sessions);
    let fastTime = 0;
    let fastMetres = 0;
    let fastCount = 0;
    for (const w of sessions) {
      for (const s of w.segments) {
        if (s.type !== 'fast') continue;
        fastTime += s.durationSec;
        fastMetres += Math.round(s.distanceKm * 1000);
        fastCount += 1;
      }
    }
    return {
      totals: computeTotals(sessions),
      fastCount,
      fastKm: fastMetres / 1000,
      fastPace: fastMetres > 0 ? fastTime / (fastMetres / 1000) : null,
      fastest: progression(perf.filter((p) => p.distanceKm >= 0.2), (p) => p.pace, true)?.current ?? null,
      f500: progression(perf.filter((p) => matchesDistance(p.distanceKm, 0.5)), (p) => p.timeSec, true)?.current ?? null,
      f1k: progression(perf.filter((p) => matchesDistance(p.distanceKm, 1)), (p) => p.timeSec, true)?.current ?? null,
    };
  }, [sessions]);

  const years = yearsWithData(workouts.filter((w) => w.kind === 'interval'));
  const periodOptions = [{ value: 'all', label: 'Tot timpul' }, ...(years.includes(currentYear) ? [] : [{ value: String(currentYear), label: String(currentYear) }]), ...years.map((y) => ({ value: String(y), label: String(y) }))];

  if (workouts.filter((w) => w.kind === 'interval').length === 0) {
    return (
      <Empty
        title="Niciun antrenament cu intervale"
        body="Notează un antrenament pe segmente (încălzire, intervale rapide, recuperări) și aici vei vedea cum evoluează viteza."
        action={<Button variant="primary" onClick={() => navigate('/adauga?tip=interval')}>Adaugă intervale</Button>}
      />
    );
  }

  const last = sessions.slice(-16);
  return (
    <>
      <div className="mt-4">
        <Chips<string> label="Perioada" size="sm" scroll value={period} onChange={setPeriod} options={periodOptions} />
      </div>
      <p className="mt-4 text-[0.95rem] text-ink-3">
        Fiecare antrenament cu intervale se numără o singură dată în statisticile generale; aici vezi detaliile segmentelor.
      </p>
      <div className="mt-4">
        <StatBoard>
          <BoardCell>
            <Stat label="Antrenamente" value={sessions.length} note={untracked ? `+${untracked} fără segmente` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Intervale rapide" value={stats.fastCount} note={`${formatKm(stats.fastKm)} km în total`} />
          </BoardCell>
          <BoardCell>
            <Stat label="Ritm mediu rapid" value={formatPace(stats.fastPace)} unit="/km" accent="pace" note="toate intervalele rapide" />
          </BoardCell>
          <BoardCell>
            <Stat label="Distanță totală" value={formatKm(stats.totals.distanceKm, { decimals: 1 })} unit="km" note="cu încălzire și recuperări" />
          </BoardCell>
          <BoardCell span={2}>
            <Stat
              label="Cel mai rapid interval"
              value={stats.fastest ? formatPace(stats.fastest.pace) : '–'}
              unit={stats.fastest ? '/km' : undefined}
              note={stats.fastest ? `${stats.fastest.distanceKm < 1 ? `${Math.round(stats.fastest.distanceKm * 1000)} m` : `${formatKm(stats.fastest.distanceKm)} km`} în ${formatClock(stats.fastest.timeSec)}, ${formatDateShort(stats.fastest.date)}` : undefined}
            />
          </BoardCell>
          <BoardCell>
            <Stat label="Cel mai rapid 500 m" value={stats.f500 ? formatClock(stats.f500.timeSec) : '–'} note={stats.f500 ? formatDateShort(stats.f500.date) : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cel mai rapid 1 km" value={stats.f1k ? formatClock(stats.f1k.timeSec) : '–'} note={stats.f1k ? formatDateShort(stats.f1k.date) : undefined} />
          </BoardCell>
        </StatBoard>
      </div>

      {last.length >= 2 ? (
        <>
          <SectionTitle>Ritmul intervalelor rapide</SectionTitle>
          <LineChart
            data={last.map((w) => ({
              key: w.id,
              label: formatDateShort(w.date).split(' ').slice(0, 2).join(' '),
              longLabel: `${formatDateShort(w.date)}, ${w.location}`,
              value: summarizeSegments(w.segments).fastAvgPace,
            }))}
            format={(v) => formatPace(v)}
            invert
        timeAxis
            valueHeader="Ritm rapid (min/km)"
            ariaLabel="Ritmul mediu al intervalelor rapide în ultimele antrenamente"
            footnote={`Ultimele ${plural(last.length, 'antrenament', 'antrenamente')}. Mai sus înseamnă mai rapid.`}
          />
        </>
      ) : null}

      <SectionTitle>Antrenamente cu intervale</SectionTitle>
      <WorkoutList items={[...sessions].reverse().slice(0, 30)} />
    </>
  );
}
