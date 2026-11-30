import { Medal, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LineChart } from '../components/charts';
import { BoardCell, Button, Chips, Empty, IconButton, Page, SectionTitle, Stat, StatBoard, cx } from '../components/ui';
import { formatClock, formatDateLong, formatDateShort, formatKm, formatNumber, formatPace, formatSecondsDiff, plural } from '../lib/format';
import { computeTotals } from '../lib/stats';
import type { RaceType, Workout } from '../lib/types';
import { RACE_TYPE_LABEL, compareChrono } from '../lib/workout';
import { navigate } from '../router';
import { useApp } from '../store';

const ORDER: RaceType[] = ['5k', '10k', 'half', 'marathon', 'trail', 'ultra', 'other'];

export function EventsScreen() {
  const { workouts, records } = useApp();
  const races = useMemo(() => workouts.filter((w) => w.kind === 'race' && w.race).sort((a, b) => -compareChrono(a, b)), [workouts]);
  const types = ORDER.filter((t) => races.some((r) => r.race!.raceType === t));
  const [type, setType] = useState<RaceType | null>(null);
  const activeType = type && types.includes(type) ? type : (types[0] ?? null);
  const totals = computeTotals(races);

  const addButton = (
    <IconButton label="Adaugă concurs" onClick={() => navigate('/adauga?tip=race')}>
      <Plus size={26} />
    </IconButton>
  );

  if (races.length === 0) {
    return (
      <Page title="Evenimente oficiale" actions={addButton}>
        <Empty
          icon={<Medal size={48} />}
          title="Niciun concurs încă"
          body="Notează aici concursurile oficiale: timpul final, locul în clasament, categoria și fotografii. Ele apar separat de antrenamente și stabilesc recordurile de concurs."
          action={
            <Button variant="primary" icon={<Plus size={20} />} onClick={() => navigate('/adauga?tip=race')}>
              Adaugă un concurs
            </Button>
          }
        />
      </Page>
    );
  }

  const pbs = records.distances.filter((d) => d.target.raceType);
  const sameType = activeType ? races.filter((r) => r.race!.raceType === activeType).sort(compareChrono) : [];
  const best = sameType.reduce<Workout | null>((b, r) => (!b || r.durationSec < b.durationSec ? r : b), null);
  const comparable = activeType === 'trail' || activeType === 'ultra' || activeType === 'other';

  return (
    <Page title="Evenimente oficiale" actions={addButton}>
      <StatBoard>
        <BoardCell>
          <Stat label="Concursuri" value={formatNumber(totals.count)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Kilometri de concurs" value={formatKm(totals.distanceKm, { decimals: 1 })} unit="km" />
        </BoardCell>
        <BoardCell>
          <Stat label="Ritm mediu" value={formatPace(totals.avgPace)} unit="/km" accent="pace" />
        </BoardCell>
        <BoardCell>
          <Stat label="Primul concurs" value={formatDateShort(races[races.length - 1].date)} />
        </BoardCell>
      </StatBoard>

      <SectionTitle>Recorduri de concurs</SectionTitle>
      <StatBoard>
        {pbs.map((d) => (
          <BoardCell key={d.target.id}>
            <button type="button" className="w-full text-left" disabled={!d.race} onClick={() => d.race && navigate(`/alergari/${d.race.current.workoutId}`)}>
              <Stat
                label={d.target.label}
                value={d.race ? formatClock(d.race.current.timeSec) : '–'}
                note={d.race ? `${d.race.current.label}, ${d.race.current.date.slice(0, 4)}` : 'încă nu'}
              />
            </button>
          </BoardCell>
        ))}
      </StatBoard>

      {types.length > 0 && activeType ? (
        <>
          <SectionTitle>Compară rezultatele</SectionTitle>
          <Chips<RaceType> label="Proba" size="sm" scroll value={activeType} onChange={setType} options={types.map((t) => ({ value: t, label: RACE_TYPE_LABEL[t] }))} />
          {comparable ? <p className="mt-2 text-[0.9rem] text-ink-3">Traseele diferă de la un concurs la altul, așa că timpii nu sunt direct comparabili.</p> : null}
          {sameType.length >= 2 && !comparable ? (
            <div className="mt-4">
              <LineChart
                data={sameType.map((r) => ({ key: r.id, label: r.date.slice(0, 4), longLabel: `${r.race!.eventName}, ${formatDateShort(r.date)}`, value: r.durationSec }))}
                format={(v) => formatClock(v)}
                invert
        timeAxis
                color="var(--amber)"
                valueHeader="Timp final"
                ariaLabel={`Evoluția timpului final la ${RACE_TYPE_LABEL[activeType]}`}
                footnote="Timpul final la fiecare concurs; mai sus înseamnă mai rapid."
              />
            </div>
          ) : null}
          <div className="mt-4 overflow-hidden rounded-3xl border border-line">
            <table className="tnum w-full text-[0.96rem]">
              <thead className="bg-raised text-left text-[0.85rem] text-ink-2">
                <tr>
                  <th className="py-2 pl-4 font-semibold">Concurs</th>
                  <th className="py-2 text-right font-semibold">Timp</th>
                  <th className="py-2 pr-4 text-right font-semibold">{comparable ? 'Ritm' : 'Față de record'}</th>
                </tr>
              </thead>
              <tbody>
                {[...sameType].reverse().map((r) => (
                  <tr key={r.id} className={cx('cursor-pointer border-t border-line', r === best && !comparable && 'bg-amber-soft')} onClick={() => navigate(`/alergari/${r.id}`)}>
                    <td className="py-2.5 pl-4">
                      <span className="block font-semibold">{r.race!.eventName}</span>
                      <span className="block text-[0.82rem] text-ink-3">
                        {formatDateLong(r.date)}
                        {r.race!.position ? `, locul ${r.race!.position}` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-semibold">{formatClock(r.durationSec)}</td>
                    <td className="py-2.5 pr-4 text-right">
                      {comparable ? (
                        `${formatPace(r.paceSecPerKm)} /km`
                      ) : r === best ? (
                        <span className="font-semibold text-accent">record</span>
                      ) : (
                        <span className="text-ink-2">+{formatSecondsDiff(r.durationSec - best!.durationSec)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sameType.length >= 2 && !comparable ? <ImprovementNote list={sameType} /> : null}
        </>
      ) : null}

      <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">{plural(races.length, 'concurs', 'concursuri')}</span>}>Istoric</SectionTitle>
      <ul className="divide-y divide-line">
        {races.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => navigate(`/alergari/${r.id}`)} className="flex w-full items-center gap-4 py-3.5 text-left">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-soft text-accent">
                <Medal size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[1.05rem] font-semibold">{r.race!.eventName}</span>
                <span className="block text-[0.9rem] text-ink-3">
                  {formatDateLong(r.date)}, {r.location}
                </span>
                <span className="mt-0.5 block text-[0.95rem] text-ink-2">
                  {RACE_TYPE_LABEL[r.race!.raceType]}: <span className="font-semibold text-ink">{formatClock(r.durationSec)}</span>
                  {r.race!.position ? `, locul ${r.race!.position}${r.race!.totalParticipants ? ` din ${r.race!.totalParticipants}` : ''}` : ''}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Page>
  );
}

function ImprovementNote({ list }: { list: Workout[] }) {
  const first = list[0];
  const last = list[list.length - 1];
  const diff = first.durationSec - last.durationSec;
  if (Math.abs(diff) < 1) return null;
  return (
    <p className="mt-3 text-[0.98rem] text-ink-2">
      De la primul concurs ({first.date.slice(0, 4)}) până la cel mai recent ({last.date.slice(0, 4)}):{' '}
      <span className={cx('font-semibold', diff > 0 ? 'text-good' : 'text-bad')}>
        {diff > 0 ? 'mai rapid' : 'mai lent'} cu {formatSecondsDiff(diff)}
      </span>
      .
    </p>
  );
}
