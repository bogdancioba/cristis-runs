import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { BarChart, Meter } from '../../components/charts';
import { BoardCell, Empty, SectionTitle, Stat, StatBoard, cx } from '../../components/ui';
import { DISTANCE_MILESTONES } from '../../lib/achievements';
import { dayDiffISO, formatClock, formatDateLong, formatHoursMinutes, formatHr, formatKm, formatMonthKey, formatNumber, formatPace, plural, todayISO } from '../../lib/format';
import { bestMonthByDistance, computeTotals, firstWorkout, longestStreak, mostActiveYear, yearlySeries } from '../../lib/stats';
import { navigate } from '../../router';
import { useApp } from '../../store';

const JOURNEY_MILESTONES = [100, 500, 1000, 2500, 5000, 10000];

export function JourneyTab() {
  const { workouts, records, achievements } = useApp();
  const data = useMemo(() => {
    const life = computeTotals(workouts);
    return {
      life,
      first: firstWorkout(workouts),
      bestMonth: bestMonthByDistance(workouts),
      activeYear: mostActiveYear(workouts),
      years: yearlySeries(workouts),
      streak: longestStreak(workouts),
    };
  }, [workouts]);
  if (workouts.length === 0 || !data.first) return <Empty title="Drumul începe cu prima alergare" body="Aici vei vedea tot parcursul tău, an după an." />;

  const { life, first } = data;
  const days = dayDiffISO(first.date, todayISO());
  const since = days >= 365 ? `acum ${formatNumber(days / 365, 1)} ani` : days >= 31 ? `acum ${plural(Math.floor(days / 30.44), 'lună', 'luni')}` : `acum ${plural(days, 'zi', 'zile')}`;
  const r5 = records.distances.find((d) => d.target.id === '5k')?.best;
  const r10 = records.distances.find((d) => d.target.id === '10k')?.best;
  const rHalf = records.distances.find((d) => d.target.id === 'half')?.best;
  const unlockedDates = new Map(achievements.filter((a) => a.group === 'distance').map((a) => [Number(a.id.slice(5)), a.unlockedAt]));
  const next = JOURNEY_MILESTONES.find((m) => life.distanceKm < m);
  void DISTANCE_MILESTONES;

  return (
    <>
      <div className="mt-5 rounded-3xl bg-raised px-5 py-5">
        <p className="text-[0.95rem] text-ink-2">De la prima alergare, pe {formatDateLong(first.date)} ({since})</p>
        <p className="mt-1">
          <span className="num text-[3.6rem] leading-none font-semibold">{formatKm(life.distanceKm, { decimals: 1 })}</span>
          <span className="ml-1.5 text-[1.1rem] text-ink-2">km</span>
        </p>
        <p className="mt-1 text-[1rem] text-ink-2">
          în {plural(life.count, 'alergare', 'alergări')} și {formatHoursMinutes(life.durationSec)} de mișcare
        </p>
      </div>

      <div className="mt-4">
        <StatBoard>
          <BoardCell>
            <Stat label="Ritm mediu" value={formatPace(life.avgPace)} unit="/km" accent="pace" />
          </BoardCell>
          <BoardCell>
            <Stat label="Puls mediu" value={formatHr(life.avgHr)} unit={life.avgHr ? 'bpm' : undefined} accent="hr" note={life.hrCount < life.count ? `din ${life.hrCount} alergări cu puls` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai lungă" value={life.longest ? formatKm(life.longest.distanceKm) : '–'} unit="km" note={life.longest ? formatDateLong(life.longest.date) : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai lungă serie" value={data.streak.length} note={data.streak.length === 1 ? 'zi' : 'zile la rând'} />
          </BoardCell>
          <BoardCell>
            <Stat label="Intervale" value={life.intervalSessions} note="antrenamente" />
          </BoardCell>
          <BoardCell>
            <Stat label="Concursuri oficiale" value={life.races} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cel mai activ an" value={data.activeYear?.key ?? '–'} note={data.activeYear ? `${plural(data.activeYear.totals.count, 'alergare', 'alergări')}, ${formatKm(data.activeYear.totals.distanceKm, { decimals: 0 })} km` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai bună lună" value={data.bestMonth ? formatMonthKey(data.bestMonth.key) : '–'} note={data.bestMonth ? `${formatKm(data.bestMonth.totals.distanceKm, { decimals: 1 })} km` : undefined} />
          </BoardCell>
        </StatBoard>
      </div>

      <SectionTitle aside={<button type="button" className="text-[0.95rem] text-accent" onClick={() => navigate('/statistici/recorduri')}>Toate recordurile</button>}>
        Cele mai rapide performanțe
      </SectionTitle>
      <StatBoard cols={3}>
        <BoardCell>
          <Stat label="5 km" value={r5 ? formatClock(r5.timeSec) : '–'} note={r5 ? (r5.source === 'race' ? 'concurs' : 'antrenament') : undefined} />
        </BoardCell>
        <BoardCell>
          <Stat label="10 km" value={r10 ? formatClock(r10.timeSec) : '–'} note={r10 ? (r10.source === 'race' ? 'concurs' : 'antrenament') : undefined} />
        </BoardCell>
        <BoardCell>
          <Stat label="Semimaraton" value={rHalf ? formatClock(rHalf.timeSec) : '–'} note={rHalf ? (rHalf.source === 'race' ? 'concurs' : 'antrenament') : undefined} />
        </BoardCell>
      </StatBoard>

      <SectionTitle>Kilometri pe an</SectionTitle>
      <BarChart
        data={data.years.map((p) => ({ key: p.key, label: data.years.length > 6 ? `'${p.key.slice(2)}` : p.key, longLabel: p.key, value: p.totals.distanceKm }))}
        format={(v) => formatKm(v, { decimals: 0 })}
        valueHeader="Kilometri"
        ariaLabel="Kilometri alergați în fiecare an"
        selectedKey={data.years.at(-1)?.key}
      />

      <SectionTitle>Praguri de distanță</SectionTitle>
      {next ? (
        <div className="mb-4">
          <div className="mb-1.5 flex justify-between text-[0.95rem]">
            <span className="text-ink-2">Spre {formatNumber(next)} km</span>
            <span className="font-semibold">mai ai {formatKm(next - life.distanceKm, { decimals: 1 })} km</span>
          </div>
          <Meter value={life.distanceKm} max={next} className="h-3" />
        </div>
      ) : null}
      <ol className="relative ml-3 border-l-2 border-line">
        {JOURNEY_MILESTONES.map((m) => {
          const at = unlockedDates.get(m) ?? null;
          return (
            <li key={m} className="relative pb-5 pl-6 last:pb-0">
              <span
                className={cx('absolute top-0.5 -left-[13px] grid h-6 w-6 place-items-center rounded-full border-2', at ? 'border-amber bg-amber text-amber-ink' : 'border-line bg-bg')}
                aria-hidden
              >
                {at ? <Check size={14} strokeWidth={3} /> : null}
              </span>
              <p className={cx('num text-[1.35rem] leading-tight font-semibold', !at && 'text-ink-3')}>{formatNumber(m)} km</p>
              <p className="text-[0.92rem] text-ink-3">{at ? `atins pe ${formatDateLong(at)}` : `${formatNumber(Math.min(99, Math.floor((life.distanceKm / m) * 100)))}% din drum`}</p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
