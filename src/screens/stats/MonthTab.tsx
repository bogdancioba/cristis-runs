import { ChevronLeft, ChevronRight, List } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarChart, LineChart, type ChartDatum } from '../../components/charts';
import { BoardCell, Button, Delta, Empty, IconButton, SectionTitle, Stat, StatBoard, cx } from '../../components/ui';
import {
  addMonths,
  formatHoursMinutes,
  formatHr,
  formatKm,
  formatMonthKey,
  formatMonthKeyShort,
  formatNumber,
  formatPace,
  formatSecondsDiff,
  monthKey,
  monthShort,
  monthTiny,
  todayISO,
} from '../../lib/format';
import { compareWithPreviousMonth, computeTotals, inMonth, monthlySeries, monthsWithData, type Totals } from '../../lib/stats';
import { displayPace } from '../../lib/workout';
import { navigate } from '../../router';
import { useApp } from '../../store';

export function MonthTab() {
  const { workouts } = useApp();
  const current = monthKey(todayISO());
  const [sel, setSel] = useState(current);
  const first = monthsWithData(workouts).at(-1) ?? current;

  const t = useMemo(() => computeTotals(inMonth(workouts, sel)), [workouts, sel]);
  const cmp = useMemo(() => compareWithPreviousMonth(workouts, sel), [workouts, sel]);
  const prev = useMemo(() => computeTotals(inMonth(workouts, addMonths(sel, -1))), [workouts, sel]);
  const plus5 = addMonths(sel, 5);
  const end = plus5 < current ? plus5 : current;
  const series = useMemo(() => monthlySeries(workouts, end, 12), [workouts, end]);

  if (workouts.length === 0) return <Empty title="Încă nu sunt statistici" body="Adaugă prima alergare și statisticile apar aici." />;

  const mk = (s: typeof series) => (fn: (t: Totals) => number | null): ChartDatum[] =>
    s.map((p) => ({ key: p.key, label: monthTiny(Number(p.key.slice(5))), longLabel: formatMonthKey(p.key), value: fn(p.totals) }));
  const d = mk(series);
  const canNext = sel < current;
  const canPrev = sel > first;

  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-2">
        <IconButton label="Luna anterioară" disabled={!canPrev} onClick={() => setSel(addMonths(sel, -1))}>
          <ChevronLeft size={28} />
        </IconButton>
        <h2 className="num text-[1.7rem] font-semibold" aria-live="polite">
          {formatMonthKey(sel)}
        </h2>
        <IconButton label="Luna următoare" disabled={!canNext} onClick={() => setSel(addMonths(sel, 1))}>
          <ChevronRight size={28} />
        </IconButton>
      </div>

      <div className="mt-3">
        <StatBoard>
          <BoardCell span={2}>
            <div className="flex items-end justify-between gap-3">
              <Stat big label="Kilometri" value={formatKm(t.distanceKm, { decimals: 1 })} unit="km" />
              {cmp && cmp.pct != null ? (
                <div className="pb-1 text-right text-[0.92rem]">
                  <Delta value={cmp.pct} unit="%" decimals={0} />
                  <div className="text-ink-3">
                    față de {cmp.throughDay ? `1–${cmp.throughDay} ${monthShort(Number(cmp.prevKey.slice(5)))}` : formatMonthKeyShort(cmp.prevKey)}
                  </div>
                </div>
              ) : null}
            </div>
          </BoardCell>
          <BoardCell>
            <Stat label="Alergări" value={t.count} note={t.activeDays ? `în ${t.activeDays} zile` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Timp total" value={formatHoursMinutes(t.durationSec)} />
          </BoardCell>
          <BoardCell>
            <Stat label="Distanță medie" value={t.avgDistanceKm != null ? formatKm(t.avgDistanceKm) : '–'} unit="km" />
          </BoardCell>
          <BoardCell>
            <Stat
              label="Ritm mediu"
              value={formatPace(t.avgPace)}
              unit="/km"
              accent="pace"
              note={t.avgPace && prev.avgPace ? <PaceDelta a={t.avgPace} b={prev.avgPace} /> : undefined}
            />
          </BoardCell>
          <BoardCell>
            <Stat label="Puls mediu" value={formatHr(t.avgHr)} unit={t.avgHr ? 'bpm' : undefined} accent="hr" note={t.hrCount && t.hrCount < t.count ? `din ${t.hrCount} cu puls` : undefined} />
          </BoardCell>
          <BoardCell>
            <Stat label="Cea mai lungă" value={t.longest ? formatKm(t.longest.distanceKm) : '–'} unit={t.longest ? 'km' : undefined} note={t.longest?.location} />
          </BoardCell>
          <BoardCell>
            <Stat
              label="Cea mai rapidă"
              value={t.fastest ? formatPace(displayPace(t.fastest)) : '–'}
              unit={t.fastest ? '/km' : undefined}
              note={t.fastest ? `${formatKm(t.fastest.distanceKm)} km, ${t.fastest.location}` : undefined}
            />
          </BoardCell>
          <BoardCell>
            <Stat label="Intervale / concursuri" value={`${t.intervalSessions} / ${t.races}`} />
          </BoardCell>
        </StatBoard>
      </div>

      {t.count > 0 ? (
        <Button variant="ghost" className="mt-2 -ml-3" icon={<List size={18} />} onClick={() => navigate(`/alergari?luna=${sel}`)}>
          Alergările din {formatMonthKey(sel, { capital: false, year: false })}
        </Button>
      ) : null}

      <SectionTitle>Kilometri pe lună</SectionTitle>
      <BarChart
        data={d((x) => x.distanceKm)}
        format={(v) => formatKm(v, { decimals: 1 })}
        selectedKey={sel}
        onSelect={setSel}
        valueHeader="Kilometri"
        ariaLabel="Kilometri pe lună, ultimele 12 luni"
      />

      <SectionTitle>Alergări pe lună</SectionTitle>
      <BarChart data={d((x) => x.count)} format={(v) => formatNumber(v)} selectedKey={sel} onSelect={setSel} valueHeader="Alergări" ariaLabel="Număr de alergări pe lună" />

      <SectionTitle>Timp de alergare pe lună</SectionTitle>
      <BarChart
        data={d((x) => x.durationSec / 3600)}
        format={(v) => formatHoursMinutes(v * 3600)}
        axisFormat={(v) => `${formatNumber(v, 1)} h`}
        selectedKey={sel}
        onSelect={setSel}
        valueHeader="Timp"
        ariaLabel="Ore de alergare pe lună"
      />

      <SectionTitle>Ritm mediu pe lună</SectionTitle>
      <LineChart
        data={d((x) => x.avgPace)}
        format={(v) => formatPace(v)}
        invert
        timeAxis
        selectedKey={sel}
        onSelect={setSel}
        valueHeader="Ritm (min/km)"
        ariaLabel="Ritm mediu pe lună; mai sus înseamnă mai rapid"
        footnote="Mai sus înseamnă mai rapid. Ritmul lunii = timp total ÷ distanță totală."
      />

      <CompareMonths />
    </>
  );
}

function PaceDelta({ a, b }: { a: number; b: number }) {
  const diff = Math.round(a - b);
  if (diff === 0) return <span>la fel ca luna trecută</span>;
  return (
    <span className={cx('font-semibold', diff < 0 ? 'text-good' : 'text-bad')}>
      {diff < 0 ? 'mai rapid cu ' : 'mai lent cu '}
      {formatSecondsDiff(diff)}
    </span>
  );
}

function CompareMonths() {
  const { workouts } = useApp();
  const months = monthsWithData(workouts);
  const [a, setA] = useState(months[0] ?? monthKey(todayISO()));
  const [b, setB] = useState(months[1] ?? addMonths(months[0] ?? monthKey(todayISO()), -1));
  if (months.length < 2) return null;
  const ta = computeTotals(inMonth(workouts, a));
  const tb = computeTotals(inMonth(workouts, b));
  const rows: { label: string; va: string; vb: string; delta: React.ReactNode }[] = [
    { label: 'Kilometri', va: formatKm(ta.distanceKm, { decimals: 1 }), vb: formatKm(tb.distanceKm, { decimals: 1 }), delta: <Delta value={ta.distanceKm - tb.distanceKm} unit=" km" /> },
    { label: 'Alergări', va: String(ta.count), vb: String(tb.count), delta: <Delta value={ta.count - tb.count} decimals={0} /> },
    { label: 'Timp', va: formatHoursMinutes(ta.durationSec), vb: formatHoursMinutes(tb.durationSec), delta: <Delta value={(ta.durationSec - tb.durationSec) / 3600} format={(x) => formatHoursMinutes(x * 3600)} /> },
    {
      label: 'Ritm mediu',
      va: formatPace(ta.avgPace),
      vb: formatPace(tb.avgPace),
      delta: ta.avgPace && tb.avgPace ? <Delta value={ta.avgPace - tb.avgPace} lowerIsBetter format={(x) => formatSecondsDiff(x)} /> : '–',
    },
    { label: 'Puls mediu', va: formatHr(ta.avgHr), vb: formatHr(tb.avgHr), delta: ta.avgHr && tb.avgHr ? <span className="text-ink-2">{formatNumber(ta.avgHr - tb.avgHr, 0)}</span> : '–' },
    { label: 'Cea mai lungă', va: ta.longest ? formatKm(ta.longest.distanceKm) : '–', vb: tb.longest ? formatKm(tb.longest.distanceKm) : '–', delta: ta.longest && tb.longest ? <Delta value={ta.longest.distanceKm - tb.longest.distanceKm} unit=" km" /> : '–' },
  ];
  const select = (v: string, on: (v: string) => void, label: string) => (
    <select
      aria-label={label}
      value={v}
      onChange={(e) => on(e.target.value)}
      className="h-12 w-full min-w-0 rounded-2xl border border-line bg-surface px-3 text-[1rem] font-semibold outline-none focus:border-amber"
    >
      {months.map((m) => (
        <option key={m} value={m}>
          {formatMonthKey(m)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <SectionTitle>Compară două luni</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {select(a, setA, 'Prima lună')}
        {select(b, setB, 'A doua lună')}
      </div>
      <table className="tnum mt-3 w-full text-[0.98rem]">
        <thead>
          <tr className="text-left text-[0.85rem] text-ink-3">
            <th className="py-2 font-medium" />
            <th className="py-2 text-right font-medium">{formatMonthKeyShort(a)}</th>
            <th className="py-2 text-right font-medium">{formatMonthKeyShort(b)}</th>
            <th className="py-2 text-right font-medium">Diferență</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="py-2.5 text-ink-2">{r.label}</td>
              <td className="py-2.5 text-right font-semibold">{r.va}</td>
              <td className="py-2.5 text-right">{r.vb}</td>
              <td className="py-2.5 text-right">{r.delta}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
