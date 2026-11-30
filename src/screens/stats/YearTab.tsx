import { List } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarChart } from '../../components/charts';
import { BoardCell, Button, Chips, Empty, SectionTitle, Stat, StatBoard } from '../../components/ui';
import { formatDateLong, formatHoursMinutes, formatHr, formatKm, formatMonthKey, formatNumber, formatPace, monthTiny, plural, todayISO, yearOf } from '../../lib/format';
import { bestMonthByDistance, compareWithPreviousYear, computeTotals, inYear, mostActiveMonth, yearMonthsSeries, yearsWithData } from '../../lib/stats';
import { displayPace } from '../../lib/workout';
import { navigate } from '../../router';
import { useApp } from '../../store';

export function YearTab() {
  const { workouts } = useApp();
  const today = todayISO();
  const currentYear = yearOf(today);
  const years = yearsWithData(workouts);
  const allYears = years.includes(currentYear) ? years : [currentYear, ...years];
  const [year, setYear] = useState(allYears[0]);

  const ys = useMemo(() => inYear(workouts, year), [workouts, year]);
  const t = useMemo(() => computeTotals(ys), [ys]);
  const series = useMemo(() => yearMonthsSeries(workouts, year), [workouts, year]);
  const best = bestMonthByDistance(ys);
  const active = mostActiveMonth(ys);
  const cmp = compareWithPreviousYear(workouts, year, today);

  if (workouts.length === 0) return <Empty title="Încă nu sunt statistici" body="Adaugă prima alergare și statisticile apar aici." />;

  return (
    <>
      <div className="mt-4">
        <Chips<string> label="Anul" scroll value={String(year)} onChange={(v) => setYear(Number(v))} options={allYears.map((y) => ({ value: String(y), label: String(y) }))} />
      </div>

      {cmp ? (
        <div className="mt-5 rounded-3xl bg-raised px-5 py-4">
          <p className="text-[1.12rem] leading-snug font-semibold">
            {cmp.mode === 'to-date' ? `Până azi, în ${year} ai alergat ` : `În ${year} ai alergat `}
            {formatKm(cmp.distanceKm, { decimals: 0 })} km,{' '}
            {Math.abs(cmp.diffKm) < 0.5
              ? `la fel ca în ${cmp.prevYear}`
              : `cu ${formatKm(Math.abs(cmp.diffKm), { decimals: 0 })} km ${cmp.diffKm > 0 ? 'mai mult' : 'mai puțin'} decât ${cmp.mode === 'to-date' ? `în aceeași perioadă din ${cmp.prevYear}` : `în ${cmp.prevYear}`}`}
            .
          </p>
          <p className="mt-1 text-[0.92rem] text-ink-3">
            {cmp.prevYear}: {formatKm(cmp.prevDistanceKm, { decimals: 0 })} km în {plural(cmp.prevCount, 'alergare', 'alergări')}
            {cmp.mode === 'to-date' ? ' (1 ianuarie – aceeași zi)' : ''}.
            {cmp.partial ? ` Comparație parțială: jurnalul începe pe ${formatDateLong(cmp.firstRecordDate)}.` : ''}
          </p>
        </div>
      ) : null}

      <div className="mt-5">
        <StatBoard>
          <BoardCell span={2}>
            <Stat big label={`Kilometri în ${year}`} value={formatKm(t.distanceKm, { decimals: 1 })} unit="km" />
          </BoardCell>
          <BoardCell>
            <Stat label="Alergări" value={formatNumber(t.count)} note={t.activeDays ? `în ${plural(t.activeDays, 'zi', 'zile')}` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Ore de alergare" value={formatHoursMinutes(t.durationSec)} />
          </BoardCell>
          <BoardCell>
            <Stat label="Distanță medie" value={t.avgDistanceKm != null ? formatKm(t.avgDistanceKm) : '–'} unit="km" />
          </BoardCell>
          <BoardCell>
            <Stat label="Ritm mediu" value={formatPace(t.avgPace)} unit="/km" accent="pace" />
          </BoardCell>
          <BoardCell>
            <Stat label="Puls mediu" value={formatHr(t.avgHr)} unit={t.avgHr ? 'bpm' : undefined} accent="hr" />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai lungă" value={t.longest ? formatKm(t.longest.distanceKm) : '–'} unit={t.longest ? 'km' : undefined} note={t.longest ? formatDateLong(t.longest.date) : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat
              label="Cel mai bun ritm"
              value={t.fastest ? formatPace(displayPace(t.fastest)) : '–'}
              unit={t.fastest ? '/km' : undefined}
              note={t.fastest ? `${formatKm(t.fastest.distanceKm)} km, ${formatDateLong(t.fastest.date)}` : undefined}
            />
          </BoardCell>
          <BoardCell>
            <Stat label="Intervale" value={t.intervalSessions} note="antrenamente" />
          </BoardCell>
          <BoardCell>
            <Stat label="Concursuri oficiale" value={t.races} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai bună lună" value={best ? formatMonthKey(best.key, { year: false }) : '–'} note={best ? `${formatKm(best.totals.distanceKm, { decimals: 1 })} km` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai activă lună" value={active ? formatMonthKey(active.key, { year: false }) : '–'} note={active ? plural(active.totals.count, 'alergare', 'alergări') : undefined} />
          </BoardCell>
        </StatBoard>
      </div>

      {t.count > 0 ? (
        <Button variant="ghost" className="mt-2 -ml-3" icon={<List size={18} />} onClick={() => navigate(`/alergari?an=${year}`)}>
          Alergările din {year}
        </Button>
      ) : null}

      <SectionTitle>Kilometri pe lună în {year}</SectionTitle>
      <BarChart
        data={series.map((p) => ({ key: p.key, label: monthTiny(Number(p.key.slice(5))), longLabel: formatMonthKey(p.key), value: p.totals.distanceKm }))}
        format={(v) => formatKm(v, { decimals: 1 })}
        selectedKey={best?.key}
        valueHeader="Kilometri"
        ariaLabel={`Kilometri pe fiecare lună din ${year}`}
      />

      <SectionTitle>Alergări pe lună în {year}</SectionTitle>
      <BarChart
        data={series.map((p) => ({ key: p.key, label: monthTiny(Number(p.key.slice(5))), longLabel: formatMonthKey(p.key), value: p.totals.count }))}
        format={(v) => formatNumber(v)}
        selectedKey={active?.key}
        valueHeader="Alergări"
        ariaLabel={`Numărul de alergări pe fiecare lună din ${year}`}
      />
    </>
  );
}
