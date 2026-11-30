import { ChevronRight, Footprints, Medal, Zap } from 'lucide-react';
import { formatClock, formatHr, formatKm, formatPace, monthShort, parseISODate } from '../lib/format';
import type { Workout } from '../lib/types';
import { displayPace, KIND_LABEL, RUN_TYPE_LABEL, workoutTitle } from '../lib/workout';
import { navigate } from '../router';
import { cx } from './ui';

export function KindIcon({ w, size = 18 }: { w: Workout; size?: number }) {
  if (w.kind === 'race') return <Medal size={size} aria-label={KIND_LABEL.race} />;
  if (w.kind === 'interval') return <Zap size={size} aria-label={KIND_LABEL.interval} />;
  return <Footprints size={size} aria-label={KIND_LABEL.run} />;
}

export function KindTag({ w }: { w: Workout }) {
  if (w.kind === 'run') return <span className="text-ink-3">{RUN_TYPE_LABEL[w.runType]}</span>;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.8rem] font-semibold', w.kind === 'race' ? 'bg-amber-soft text-accent' : 'bg-raised text-ink-2')}>
      <KindIcon w={w} size={13} />
      {w.kind === 'race' ? 'Concurs' : 'Intervale'}
    </span>
  );
}

/** Logbook row: date block · title · key numbers. */
export function WorkoutRow({ w, showYear = false }: { w: Workout; showYear?: boolean }) {
  const d = parseISODate(w.date);
  return (
    <button
      type="button"
      onClick={() => navigate(`/alergari/${w.id}`)}
      className="flex w-full items-center gap-4 py-3 text-left active:bg-raised/50"
    >
      <div className="w-12 shrink-0 text-center">
        <div className="num text-[1.75rem] leading-none font-semibold">{d.getDate()}</div>
        <div className="mt-0.5 text-[0.8rem] text-ink-3">
          {monthShort(d.getMonth() + 1)}
          {showYear ? ` ${String(d.getFullYear()).slice(2)}` : ''}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[1.05rem] font-semibold">{workoutTitle(w)}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.95rem] text-ink-2">
          <span className="num text-[1.15rem] font-semibold text-ink">{formatKm(w.distanceKm)} km</span>
          {w.durationSec > 0 ? (
            <>
              <span className="tnum">{formatClock(w.durationSec)}</span>
              <span className="tnum">{formatPace(displayPace(w))} /km</span>
            </>
          ) : (
            <span className="text-ink-3">fără timp</span>
          )}
          {w.avgHr != null ? <span className="tnum">{formatHr(w.avgHr)} bpm</span> : null}
        </div>
        <div className="mt-1 text-[0.85rem]">
          <KindTag w={w} />
        </div>
      </div>
      <ChevronRight size={20} className="shrink-0 text-ink-3" aria-hidden />
    </button>
  );
}

export function WorkoutList({ items, showYear }: { items: Workout[]; showYear?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((w) => (
        <li key={w.id}>
          <WorkoutRow w={w} showYear={showYear} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Signature element: a 400 m track drawn as a stadium oval. The amber lane fills
 * with this month's kilometres against the goal (or last month).
 */
export function TrackOval({ fraction, children, ariaLabel }: { fraction: number | null; children: React.ReactNode; ariaLabel: string }) {
  const W = 340;
  const H = 196;
  const inset = 12;
  const r = (H - inset * 2) / 2;
  const left = inset + r;
  const right = W - inset - r;
  const bottom = H - inset;
  const top = inset;
  const mid = W / 2;
  const d = `M${mid},${bottom} H${right} A${r},${r} 0 0 0 ${right},${top} H${left} A${r},${r} 0 0 0 ${left},${bottom} H${mid}`;
  const f = fraction == null ? 0 : Math.max(0, Math.min(1, fraction));
  const len = 2 * (right - left) + 2 * Math.PI * r;
  const innerR = r - 13;
  const dInner = `M${mid},${bottom - 13} H${right} A${innerR},${innerR} 0 0 0 ${right},${top + 13} H${left} A${innerR},${innerR} 0 0 0 ${left},${bottom - 13} H${mid}`;
  return (
    <div className="relative mx-auto w-full max-w-[420px]" role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden>
        <path d={d} fill="none" stroke="var(--track)" strokeWidth={14} />
        <path d={dInner} fill="none" stroke="var(--track)" strokeWidth={1} strokeDasharray="4 7" />
        {f > 0 ? (
          <path
            d={d}
            fill="none"
            stroke="var(--amber)"
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={`${len * f} ${len}`}
            className="track-draw"
            style={{ ['--track-len' as string]: `${len * f}` }}
          />
        ) : null}
        {/* start / finish line */}
        <line x1={mid} x2={mid} y1={bottom - 9} y2={bottom + 9} stroke="var(--ink)" strokeWidth={2.5} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-16 text-center">{children}</div>
    </div>
  );
}
