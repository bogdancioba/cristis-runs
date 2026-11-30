import { Medal, Pencil, Sparkles, Trash, Trophy } from 'lucide-react';
import { useState } from 'react';
import { PhotoThumb, PhotoViewer } from '../components/photos';
import { BoardCell, Button, ConfirmSheet, IconButton, Page, SectionTitle, Stat, StatBoard, cx } from '../components/ui';
import { KindTag } from '../components/workout';
import { formatClock, formatDateTime, formatDateWithWeekday, formatHr, formatKm, formatNumber, formatPace, capitalize } from '../lib/format';
import { recordsHeldBy } from '../lib/records';
import { RACE_TYPE_LABEL, calcPace, displayPace, segmentLabels, summarizeSegments, workoutTitle } from '../lib/workout';
import { navigate, useRoute } from '../router';
import { useApp } from '../store';

export function DetailScreen({ id }: { id: string }) {
  const { all, records, achievements, remove } = useApp();
  const { query } = useRoute();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const w = all.find((x) => x.id === id);

  if (!w || w.deletedAt) {
    return (
      <Page title="Alergare" back="/alergari">
        <p className="mt-10 text-center text-ink-2">Această alergare nu mai există{w?.deletedAt ? ' (este în coșul de gunoi)' : ''}.</p>
        <div className="mt-6 text-center">
          <Button onClick={() => navigate(w?.deletedAt ? '/setari/cos' : '/alergari', { replace: true })}>{w?.deletedAt ? 'Deschide coșul' : 'Înapoi la alergări'}</Button>
        </div>
      </Page>
    );
  }

  const isNew = query.get('nou') === '1';
  const held = recordsHeldBy(records, w.id);
  const unlockedHere = achievements.filter((a) => a.workoutId === w.id);
  const pace = displayPace(w);
  const sum = w.kind === 'interval' ? summarizeSegments(w.segments) : null;
  const labels = segmentLabels(w.segments);

  return (
    <Page
      title={workoutTitle(w)}
      subtitle={capitalize(formatDateWithWeekday(w.date))}
      back="/alergari"
      actions={
        <>
          <IconButton label="Modifică" onClick={() => navigate(`/editeaza/${w.id}`)}>
            <Pencil size={22} />
          </IconButton>
          <IconButton label="Șterge" onClick={() => setConfirmDelete(true)}>
            <Trash size={22} />
          </IconButton>
        </>
      }
    >
      {isNew && (held.length > 0 || unlockedHere.length > 0) ? (
        <div className="mb-5 rounded-3xl border border-amber/50 bg-amber-soft p-4">
          {held.map((h) => (
            <p key={h} className="flex items-center gap-2 text-[1.02rem] font-semibold">
              <Trophy size={20} className="text-accent" aria-hidden /> {h}
            </p>
          ))}
          {unlockedHere.map((a) => (
            <p key={a.id} className="mt-1 flex items-center gap-2 text-[1.02rem] font-semibold">
              <Sparkles size={20} className="text-accent" aria-hidden /> {a.title}
            </p>
          ))}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2 text-[0.95rem]">
        <KindTag w={w} />
        <span className="text-ink-2">
          {[w.location !== workoutTitle(w) ? w.location : null, w.kind === 'race' && w.race ? RACE_TYPE_LABEL[w.race.raceType] : null].filter(Boolean).join(', ')}
        </span>
      </div>

      <div className="mb-4 flex items-baseline gap-2">
        <span className="num text-[4.2rem] leading-none font-semibold tracking-tight">{formatKm(w.distanceKm)}</span>
        <span className="text-[1.2rem] text-ink-2">km</span>
      </div>

      <StatBoard>
        <BoardCell>
          <Stat label={w.kind === 'race' ? 'Timp final' : 'Timp total'} value={w.durationSec > 0 ? formatClock(w.durationSec) : '–'} note={w.durationSec > 0 ? undefined : 'nenotat'} />
        </BoardCell>
        <BoardCell>
          <Stat label="Ritm mediu" value={formatPace(pace)} unit="/km" accent="pace" note={w.paceIsManual ? `introdus manual; calculat ${formatPace(calcPace(w.durationSec, w.distanceKm))}` : undefined} />
        </BoardCell>
        <BoardCell>
          <Stat label="Puls mediu" value={formatHr(w.avgHr)} unit={w.avgHr != null ? 'bpm' : undefined} accent="hr" note={w.avgHr == null ? 'fără date' : undefined} />
        </BoardCell>
        <BoardCell>
          <Stat label="Urcare" value={w.elevationGainM != null ? formatNumber(w.elevationGainM) : '–'} unit={w.elevationGainM != null ? 'm' : undefined} />
        </BoardCell>
      </StatBoard>

      {held.length > 0 && !isNew ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {held.map((h) => (
            <span key={h} className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1.5 text-[0.9rem] font-semibold text-accent">
              <Trophy size={15} aria-hidden /> {h}
            </span>
          ))}
        </div>
      ) : null}

      {w.kind === 'race' && w.race ? (
        <>
          <SectionTitle>Rezultat</SectionTitle>
          <StatBoard>
            <BoardCell>
              <Stat
                label="Loc în clasament"
                value={w.race.position ?? '–'}
                note={
                  w.race.position && w.race.totalParticipants
                    ? `din ${formatNumber(w.race.totalParticipants)}, primii ${formatNumber(Math.max(1, Math.ceil((w.race.position / w.race.totalParticipants) * 100)))}%`
                    : undefined
                }
              />
            </BoardCell>
            <BoardCell>
              <Stat label={w.race.category ? `Categoria ${w.race.category}` : 'Categorie'} value={w.race.categoryPosition ?? '–'} note={w.race.categoryPosition ? 'locul la categorie' : undefined} />
            </BoardCell>
          </StatBoard>
          {w.race.photoIds.length > 0 ? (
            <>
              <SectionTitle>Fotografii</SectionTitle>
              <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5">
                {w.race.photoIds.map((pid) => (
                  <PhotoThumb key={pid} id={pid} size={128} onOpen={() => setViewing(pid)} />
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {sum ? (
        <>
          <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">{w.segments.length} segmente</span>}>Intervale</SectionTitle>
          <StatBoard>
            <BoardCell>
              <Stat label="Ritm intervale rapide" value={formatPace(sum.fastAvgPace)} unit="/km" accent="pace" note={`${sum.fastCount} rapide, ${formatKm(sum.fastDistanceKm)} km`} />
            </BoardCell>
            <BoardCell>
              <Stat label="Ritm recuperări" value={formatPace(sum.recoveryAvgPace)} unit="/km" note={sum.recoveryDistanceKm > 0 ? `${formatKm(sum.recoveryDistanceKm)} km` : undefined} />
            </BoardCell>
            {sum.fastestIndex != null ? (
              <BoardCell span={2}>
                <Stat
                  label="Cel mai rapid interval"
                  value={formatPace(sum.fastestPace)}
                  unit="/km"
                  note={`${labels[sum.fastestIndex]}: ${segDist(w.segments[sum.fastestIndex].distanceKm)} în ${formatClock(w.segments[sum.fastestIndex].durationSec)}`}
                />
              </BoardCell>
            ) : null}
          </StatBoard>

          <div className="mt-4 overflow-hidden rounded-3xl border border-line">
            <table className="tnum w-full text-[0.98rem]">
              <thead className="bg-raised text-left text-[0.85rem] text-ink-2">
                <tr>
                  <th className="py-2 pl-4 font-semibold">Segment</th>
                  <th className="py-2 text-right font-semibold">Dist.</th>
                  <th className="py-2 text-right font-semibold">Timp</th>
                  <th className="py-2 pr-4 text-right font-semibold">Ritm</th>
                </tr>
              </thead>
              <tbody>
                {w.segments.map((s, i) => (
                  <tr key={s.id} className={cx('border-t border-line', i === sum.fastestIndex && 'bg-amber-soft')}>
                    <td className="py-2.5 pl-4">
                      <span className="block font-semibold">{labels[i]}</span>
                      {s.avgHr != null ? <span className="block text-[0.82rem] text-ink-3">{s.avgHr} bpm</span> : null}
                    </td>
                    <td className="py-2.5 text-right">{segDist(s.distanceKm)}</td>
                    <td className="py-2.5 text-right">{formatClock(s.durationSec)}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold">{formatPace(sum.segmentPaces[i])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-line bg-surface">
                <tr>
                  <td className="py-2.5 pl-4 font-semibold">Total</td>
                  <td className="py-2.5 text-right font-semibold">{formatKm(w.distanceKm)} km</td>
                  <td className="py-2.5 text-right font-semibold">{formatClock(w.durationSec)}</td>
                  <td className="py-2.5 pr-4 text-right font-semibold">{formatPace(sum.avgPace)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : null}

      {w.notes ? (
        <>
          <SectionTitle>Note</SectionTitle>
          <p className="text-[1.05rem] leading-relaxed whitespace-pre-wrap text-ink-2">{w.notes}</p>
        </>
      ) : null}

      <p className="mt-10 text-[0.85rem] text-ink-3">
        Adăugată pe {formatDateTime(w.createdAt)}
        {w.updatedAt !== w.createdAt ? `; modificată pe ${formatDateTime(w.updatedAt)}` : ''}.
      </p>

      {w.kind === 'race' ? (
        <Button variant="ghost" className="mt-4 -ml-3" icon={<Medal size={18} />} onClick={() => navigate('/concursuri')}>
          Toate concursurile
        </Button>
      ) : null}

      <ConfirmSheet
        open={confirmDelete}
        title="Ștergi această alergare?"
        body={
          <>
            {workoutTitle(w)}, {formatKm(w.distanceKm)} km. Dispare din statistici și recorduri. Rămâne 30 de zile în coșul de gunoi
            (Setări), de unde o poți recupera.
          </>
        }
        confirmLabel="Șterge"
        danger
        onConfirm={() => {
          void remove(w.id);
          navigate('/alergari', { replace: true });
        }}
        onClose={() => setConfirmDelete(false)}
      />
      <PhotoViewer id={viewing} onClose={() => setViewing(null)} />
    </Page>
  );
}

function segDist(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${formatKm(km)} km`;
}
