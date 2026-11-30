import { Award, ChevronRight, Medal, Plus, Route, Sparkles, Trophy, Upload, Zap } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { BackupReminder } from '../components/BackupReminder';
import { BoardCell, Button, SectionTitle, Stat, StatBoard } from '../components/ui';
import { TrackOval, WorkoutList } from '../components/workout';
import { achievementHistory } from '../lib/achievements';
import {
  addMonths,
  formatHoursMinutes,
  formatHr,
  formatKm,
  formatMonthKey,
  formatNumber,
  formatPace,
  monthKey,
  plural,
  todayISO,
  yearOf,
} from '../lib/format';
import { motivationMessage } from '../lib/insights';
import { computeTotals, currentStreak, inMonth, inRange, recentWorkouts } from '../lib/stats';
import { displayPace } from '../lib/workout';
import { navigate } from '../router';
import { useApp } from '../store';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Noapte bună';
  if (h < 12) return 'Bună dimineața';
  if (h < 18) return 'Bună ziua';
  return 'Bună seara';
}

export function HomeScreen() {
  const { workouts, settings, records, achievements, updateSettings } = useApp();
  const today = todayISO();
  const mk = monthKey(today);
  const year = yearOf(today);

  const data = useMemo(() => {
    const month = computeTotals(inMonth(workouts, mk));
    const prevMonth = computeTotals(inMonth(workouts, addMonths(mk, -1)));
    const ytd = computeTotals(inRange(workouts, `${year}-01-01`, today));
    const life = computeTotals(workouts);
    return { month, prevMonth, ytd, life, recent: recentWorkouts(workouts, 4), streak: currentStreak(workouts, today) };
  }, [workouts, mk, year, today]);

  const unlocked = achievementHistory(achievements);
  const seen = settings.seenAchievementIds;
  // First run of this feature (or after an import): treat everything already earned as seen.
  useEffect(() => {
    if (seen === null) void updateSettings((s) => ({ ...s, seenAchievementIds: unlocked.map((a) => a.id) }));
  }, [seen, unlocked, updateSettings]);
  const fresh = seen ? unlocked.filter((a) => !seen.includes(a.id)) : [];

  const target = settings.monthlyGoalKm ?? (data.prevMonth.distanceKm > 0 ? data.prevMonth.distanceKm : null);
  const fraction = target ? data.month.distanceKm / target : null;
  const name = settings.runnerName.trim();

  if (workouts.length === 0) return <Welcome name={name} />;

  return (
    <div className="mx-auto w-full max-w-xl px-5 pb-32 safe-top">
      <header className="pt-6">
        <h1 className="num text-[2.2rem] leading-tight font-semibold">
          {greeting()}
          {name ? `, ${name}` : ''}
        </h1>
        <p className="mt-1 text-[1.05rem] leading-snug text-ink-2">{motivationMessage(workouts, records, today)}</p>
      </header>

      <section aria-label="Luna aceasta" className="mt-6">
        <TrackOval
          fraction={fraction}
          ariaLabel={`În ${formatMonthKey(mk, { capital: false, year: false })} ai alergat ${formatKm(data.month.distanceKm)} km${target ? ` din ${formatKm(target)} km` : ''}.`}
        >
          <span className="num text-[3.6rem] leading-none font-semibold tracking-tight">{formatKm(data.month.distanceKm, { decimals: 1 })}</span>
          <span className="mt-1 text-[1rem] text-ink-2">km în {formatMonthKey(mk, { capital: false, year: false })}</span>
          <span className="mt-1 text-[0.88rem] text-ink-3">
            {settings.monthlyGoalKm
              ? `obiectiv ${formatKm(settings.monthlyGoalKm)} km`
              : data.prevMonth.distanceKm > 0
                ? `luna trecută: ${formatKm(data.prevMonth.distanceKm, { decimals: 1 })} km`
                : ''}
          </span>
        </TrackOval>
        {fraction != null && fraction >= 1 ? (
          <p className="mt-2 text-center text-[0.95rem] font-semibold text-accent">
            {settings.monthlyGoalKm ? 'Obiectivul lunii e atins!' : 'Ai depășit deja luna trecută!'}
          </p>
        ) : null}
      </section>

      <div className="mt-6 flex flex-col gap-3">
        <Button variant="primary" size="lg" icon={<Plus size={26} strokeWidth={2.6} />} onClick={() => navigate('/adauga')}>
          Adaugă alergare
        </Button>
        <div className="flex gap-3">
          <Button className="flex-1" icon={<Zap size={20} />} onClick={() => navigate('/adauga?tip=interval')}>
            Intervale
          </Button>
          <Button className="flex-1" icon={<Medal size={20} />} onClick={() => navigate('/adauga?tip=race')}>
            Concurs
          </Button>
        </div>
      </div>

      <BackupReminder />

      {fresh.length > 0 ? (
        <section className="mt-6 flex items-start gap-3 rounded-3xl border border-line bg-surface p-5">
          <Sparkles size={26} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <div className="flex-1">
            <p className="text-[0.92rem] text-ink-3">{fresh.length === 1 ? 'Realizare nouă' : `${fresh.length} realizări noi`}</p>
            <p className="num text-[1.4rem] leading-tight font-semibold">{fresh[0].title}</p>
            <p className="mt-1 text-[0.98rem] text-ink-2">{fresh[0].description}</p>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                variant="primary"
                onClick={() => void updateSettings((s) => ({ ...s, seenAchievementIds: unlocked.map((a) => a.id) }))}
              >
                Super!
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  void updateSettings((s) => ({ ...s, seenAchievementIds: unlocked.map((a) => a.id) }));
                  navigate('/statistici/realizari');
                }}
              >
                Vezi realizările
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">{formatMonthKey(mk)}</span>}>Luna aceasta</SectionTitle>
      <StatBoard>
        <BoardCell>
          <Stat label="Alergări" value={data.month.count} note={data.streak >= 2 ? `${plural(data.streak, 'zi', 'zile')} la rând` : undefined} />
        </BoardCell>
        <BoardCell>
          <Stat label="Timp total" value={formatHoursMinutes(data.month.durationSec)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Ritm mediu" value={formatPace(data.month.avgPace)} unit="/km" accent="pace" />
        </BoardCell>
        <BoardCell>
          <Stat label="Puls mediu" value={formatHr(data.month.avgHr)} unit={data.month.avgHr ? 'bpm' : undefined} accent="hr" />
        </BoardCell>
      </StatBoard>

      <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">de la 1 ianuarie</span>}>Anul {year}</SectionTitle>
      <StatBoard>
        <BoardCell>
          <Stat label="Distanță" value={formatKm(data.ytd.distanceKm, { decimals: 1 })} unit="km" />
        </BoardCell>
        <BoardCell>
          <Stat label="Alergări" value={formatNumber(data.ytd.count)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Timp total" value={formatHoursMinutes(data.ytd.durationSec)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Ritm mediu" value={formatPace(data.ytd.avgPace)} unit="/km" accent="pace" />
        </BoardCell>
      </StatBoard>

      <SectionTitle>Ultimele alergări</SectionTitle>
      <WorkoutList items={data.recent} />
      <Button variant="ghost" className="mt-1 -ml-3" onClick={() => navigate('/alergari')}>
        Toate alergările <ChevronRight size={18} />
      </Button>

      <SectionTitle aside={<span className="text-[0.95rem] text-ink-3">de la prima alergare</span>}>În total</SectionTitle>
      <StatBoard>
        <BoardCell span={2}>
          <Stat big label="Kilometri" value={formatKm(data.life.distanceKm, { decimals: 1 })} unit="km" />
        </BoardCell>
        <BoardCell>
          <Stat label="Alergări" value={formatNumber(data.life.count)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Timp total" value={formatHoursMinutes(data.life.durationSec)} />
        </BoardCell>
        <BoardCell>
          <Stat label="Ritm mediu" value={formatPace(data.life.avgPace)} unit="/km" accent="pace" />
        </BoardCell>
        <BoardCell>
          <Stat
            label="Puls mediu"
            value={formatHr(data.life.avgHr)}
            unit={data.life.avgHr ? 'bpm' : undefined}
            accent="hr"
            note={data.life.hrCount < data.life.count && data.life.hrCount > 0 ? `din ${data.life.hrCount} alergări cu puls` : undefined}
          />
        </BoardCell>
        <BoardCell>
          <Stat
            label="Cea mai lungă"
            value={data.life.longest ? formatKm(data.life.longest.distanceKm) : '–'}
            unit="km"
            note={data.life.longest?.location}
          />
        </BoardCell>
        <BoardCell>
          <Stat
            label="Cel mai bun ritm"
            value={data.life.fastest ? formatPace(displayPace(data.life.fastest)) : '–'}
            unit="/km"
            note={data.life.fastest ? `${formatKm(data.life.fastest.distanceKm)} km, ${data.life.fastest.location}` : undefined}
          />
        </BoardCell>
      </StatBoard>

      <nav aria-label="Mai multe statistici" className="mt-8 divide-y divide-line border-y border-line">
        <HomeLink icon={<Trophy size={22} />} title="Recorduri personale" sub="Cei mai rapizi km, cele mai lungi alergări" to="/statistici/recorduri" />
        <HomeLink icon={<Route size={22} />} title="Parcursul meu" sub="Tot drumul, de la prima alergare" to="/statistici/parcurs" />
        <HomeLink icon={<Award size={22} />} title="Realizări și curiozități" sub={`${unlocked.length} din ${achievements.length} realizări`} to="/statistici/realizari" />
      </nav>
    </div>
  );
}

function HomeLink({ icon, title, sub, to }: { icon: React.ReactNode; title: string; sub: string; to: string }) {
  return (
    <button type="button" onClick={() => navigate(to)} className="flex w-full items-center gap-4 py-4 text-left">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-soft text-accent">{icon}</span>
      <span className="flex-1">
        <span className="block text-[1.05rem] font-semibold">{title}</span>
        <span className="block text-[0.92rem] text-ink-3">{sub}</span>
      </span>
      <ChevronRight size={20} className="text-ink-3" aria-hidden />
    </button>
  );
}

function Welcome({ name }: { name: string }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pb-32 safe-top">
      <header className="pt-10">
        <p className="text-[1.05rem] text-ink-2">{greeting()}{name ? `, ${name}` : ''}!</p>
        <h1 className="num mt-1 text-[2.8rem] leading-[1.05] font-semibold">Bun venit în Cristis Runs</h1>
        <p className="mt-3 max-w-md text-[1.08rem] leading-relaxed text-ink-2">
          Jurnalul tău de alergare. Notezi alergarea după ce termini, iar aplicația face calculele: ritm, statistici lunare și anuale,
          recorduri și realizări.
        </p>
      </header>
      <div className="mt-8">
        <TrackOval fraction={null} ariaLabel="Pista goală — prima alergare o va umple">
          <span className="num text-[3.4rem] leading-none font-semibold">0</span>
          <span className="mt-1 text-ink-2">km până acum</span>
        </TrackOval>
      </div>
      <div className="mt-8 flex flex-col gap-3">
        <Button variant="primary" size="lg" icon={<Plus size={26} strokeWidth={2.6} />} onClick={() => navigate('/adauga')}>
          Adaugă prima alergare
        </Button>
        <Button icon={<Upload size={20} />} onClick={() => navigate('/setari?restore=1')}>
          Am un backup — restaurează datele
        </Button>
      </div>
      <p className="mt-6 text-[0.95rem] leading-relaxed text-ink-3">
        Totul rămâne pe telefonul tău: fără cont, fără abonament, funcționează și fără internet.
      </p>
    </div>
  );
}
