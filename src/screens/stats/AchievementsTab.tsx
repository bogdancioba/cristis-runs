import { CalendarDays, Flag, Flame, Footprints, Globe, Lock, Medal, Mountain, Route, Timer, TrendingUp, Trophy, Zap } from 'lucide-react';
import type { ComponentType } from 'react';
import { Meter } from '../../components/charts';
import { Empty, SectionTitle, cx } from '../../components/ui';
import { achievementHistory, type AchievementIcon, type AchievementState } from '../../lib/achievements';
import { formatDateLong, formatNumber } from '../../lib/format';
import { cityById } from '../../lib/geo';
import { funInsights, type InsightIcon } from '../../lib/insights';
import { useApp } from '../../store';

const ICONS: Record<AchievementIcon | InsightIcon, ComponentType<{ size?: number; className?: string }>> = {
  route: Route,
  footprints: Footprints,
  flag: Flag,
  medal: Medal,
  trophy: Trophy,
  zap: Zap,
  timer: Timer,
  calendar: CalendarDays,
  flame: Flame,
  mountain: Mountain,
  globe: Globe,
  trending: TrendingUp,
};

export function AchievementsTab() {
  const { workouts, records, achievements, settings } = useApp();
  if (workouts.length === 0) return <Empty title="Totul începe cu prima alergare" body="Curiozitățile și realizările apar automat pe măsură ce aduni kilometri." />;
  const insights = funInsights(workouts, records, settings.homeCityId);
  const history = achievementHistory(achievements);
  const locked = achievements.filter((a) => !a.unlockedAt);
  const home = cityById(settings.homeCityId);

  return (
    <>
      <SectionTitle>Curiozități</SectionTitle>
      <ul className="flex flex-col gap-3">
        {insights.map((i) => {
          const Icon = ICONS[i.icon];
          return (
            <li key={i.id} className="flex gap-4 rounded-3xl border border-line bg-surface p-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-soft text-accent">
                <Icon size={24} />
              </span>
              <div className="min-w-0">
                {i.figure ? <p className="num text-[1.6rem] leading-tight font-semibold">{i.figure}</p> : null}
                <p className="text-[1.02rem] leading-snug">{i.text}</p>
                {i.note ? <p className="mt-1 text-[0.88rem] text-ink-3">{i.note}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[0.86rem] leading-relaxed text-ink-3">
        Comparațiile cu orașe sunt echivalente de distanță, calculate în linie dreaptă între centrele orașelor, pornind din {home.name}.
        Orașul de pornire se schimbă din Setări.
      </p>

      <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">{history.length} din {achievements.length}</span>}>Realizări</SectionTitle>
      {history.length ? (
        <ol className="flex flex-col">
          {history.map((a) => (
            <AchievementRow key={a.id} a={a} />
          ))}
        </ol>
      ) : (
        <p className="text-ink-3">Prima realizare vine odată cu prima alergare.</p>
      )}

      <SectionTitle>Urmează</SectionTitle>
      <ol className="flex flex-col">
        {locked.map((a) => (
          <AchievementRow key={a.id} a={a} />
        ))}
      </ol>
    </>
  );
}

function AchievementRow({ a }: { a: AchievementState }) {
  const Icon = ICONS[a.icon];
  const done = !!a.unlockedAt;
  const unitText = a.unit === 'km' ? 'km' : a.unit === 'h' ? 'h' : a.unit === 'days' ? 'zile' : a.unit === 'sessions' ? '' : '';
  return (
    <li className="flex items-center gap-4 border-b border-line py-3.5 last:border-b-0">
      <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-full', done ? 'bg-amber text-amber-ink' : 'bg-raised text-ink-3')}>
        {done ? <Icon size={22} /> : <Lock size={18} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx('text-[1.05rem] font-semibold', !done && 'text-ink-2')}>{a.title}</p>
        <p className="text-[0.9rem] text-ink-3">{done ? `${a.description} Obținută pe ${formatDateLong(a.unlockedAt!)}.` : a.description}</p>
        {!done && a.target ? (
          <div className="mt-2 flex items-center gap-3">
            <Meter value={a.progress} max={a.target} className="flex-1" />
            <span className="tnum shrink-0 text-[0.85rem] text-ink-3">
              {formatNumber(Math.min(a.progress, a.target), a.unit === 'km' || a.unit === 'h' ? 0 : 0)} / {formatNumber(a.target)} {unitText}
            </span>
          </div>
        ) : null}
      </div>
    </li>
  );
}
