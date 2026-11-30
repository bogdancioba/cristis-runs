import { nextDistanceMilestone } from './achievements';
import { addMonths, dayDiffISO, formatClock, formatKm, formatNumber, monthKey, plural, todayISO, yearOf } from './format';
import { EARTH_CIRCUMFERENCE_KM, distanceEquivalent } from './geo';
import type { AllRecords } from './records';
import { compareWithPreviousMonth, computeTotals, currentStreak, inMonth, inYear, longestStreak, recentWorkouts } from './stats';
import type { Workout } from './types';
import { HALF_MARATHON_KM, MARATHON_KM } from './workout';

export type InsightIcon = 'route' | 'globe' | 'timer' | 'medal' | 'calendar' | 'trophy' | 'trending' | 'footprints' | 'flame' | 'zap';

export interface Insight {
  id: string;
  icon: InsightIcon;
  text: string;
  /** Short big-number for the card. */
  figure?: string;
  note?: string;
}

const kmText = (km: number) => `${formatKm(km)} km`;

/** "Fun stats" — dynamic, derived from real totals. City comparisons are clearly labelled as straight-line distance equivalents. */
export function funInsights(workouts: Workout[], records: AllRecords, homeCityId: string, today: string = todayISO()): Insight[] {
  const out: Insight[] = [];
  if (workouts.length === 0) return out;
  const life = computeTotals(workouts);
  const thisMonth = monthKey(today);
  const month = computeTotals(inMonth(workouts, thisMonth));
  const year = yearOf(today);
  const yearT = computeTotals(inYear(workouts, year));

  // Lifetime distance equivalent
  const eq = distanceEquivalent(life.distanceKm, homeCityId);
  if (eq.covered) {
    out.push({
      id: 'eq-life',
      icon: 'route',
      figure: kmText(life.distanceKm),
      text: `În total ai alergat echivalentul distanței ${eq.covered.from.name} – ${eq.covered.to.name}.`,
      note: `${formatNumber(Math.round(eq.covered.km))} km în linie dreaptă.${eq.next ? ` Următoarea țintă: ${eq.next.to.name}, mai ai ${formatNumber(Math.ceil(eq.remainingKm!))} km.` : ''}`,
    });
  } else if (eq.next) {
    out.push({
      id: 'eq-life',
      icon: 'route',
      figure: kmText(life.distanceKm),
      text: `Mai ai ${formatNumber(Math.ceil(eq.remainingKm!))} km până la echivalentul distanței ${eq.next.from.name} – ${eq.next.to.name}.`,
      note: `${formatNumber(Math.round(eq.next.km))} km în linie dreaptă`,
    });
  }

  // This month distance equivalent
  if (month.distanceKm > 0) {
    const meq = distanceEquivalent(month.distanceKm, homeCityId);
    if (meq.covered) {
      out.push({
        id: 'eq-month',
        icon: 'route',
        figure: kmText(month.distanceKm),
        text: `Luna aceasta ai alergat echivalentul distanței ${meq.covered.from.name} – ${meq.covered.to.name}!`,
        note: `${formatNumber(Math.round(meq.covered.km))} km în linie dreaptă`,
      });
    }
  }

  // Around the Earth
  if (life.distanceKm >= 500) {
    const pct = (life.distanceKm / EARTH_CIRCUMFERENCE_KM) * 100;
    out.push({
      id: 'earth',
      icon: 'globe',
      figure: `${formatNumber(pct, pct < 10 ? 1 : 0)}%`,
      text: `Ai parcurs ${formatNumber(pct, pct < 10 ? 1 : 0)}% din circumferința Pământului la Ecuator.`,
      note: `${formatNumber(EARTH_CIRCUMFERENCE_KM)} km în jurul lumii`,
    });
  }

  // Hours this year
  if (yearT.durationSec >= 3600) {
    const h = Math.floor(yearT.durationSec / 3600);
    out.push({
      id: 'hours-year',
      icon: 'timer',
      figure: `${formatNumber(h)} h`,
      text: `Ai petrecut ${plural(h, 'oră', 'ore')} alergând în ${year}!`,
      note: yearT.durationSec >= 86400 ? `adică ${formatNumber(yearT.durationSec / 86400, 1)} zile întregi` : undefined,
    });
  }

  // Marathons equivalent
  const marathons = Math.floor(life.distanceKm / MARATHON_KM);
  if (marathons >= 1) {
    out.push({
      id: 'marathons',
      icon: 'medal',
      figure: `× ${formatNumber(marathons)}`,
      text: `Ai alergat echivalentul a ${plural(marathons, 'maraton', 'maratoane')}!`,
      note: `un maraton are 42,195 km`,
    });
  }

  // Active days this month
  if (month.activeDays > 0) {
    out.push({
      id: 'days-month',
      icon: 'calendar',
      figure: String(month.activeDays),
      text: `Ai alergat în ${plural(month.activeDays, 'zi', 'zile')} luna aceasta.`,
    });
  }

  // Longest run vs half / full marathon
  if (life.longest) {
    const L = life.longest.distanceKm;
    let text: string;
    if (L >= MARATHON_KM * 0.995) text = `Cea mai lungă alergare a ta (${kmText(L)}) a avut distanța unui maraton întreg.`;
    else if (L > HALF_MARATHON_KM) text = `Cea mai lungă alergare a ta (${kmText(L)}) a fost mai lungă decât un semimaraton.`;
    else text = `Cea mai lungă alergare a ta are ${kmText(L)} — ${formatNumber((L / HALF_MARATHON_KM) * 100, 0)}% dintr-un semimaraton.`;
    out.push({ id: 'longest', icon: 'trophy', figure: kmText(L), text });
  }

  // Month vs previous month (same days of the month while the month is in progress)
  const mc = compareWithPreviousMonth(workouts, thisMonth, today);
  if (mc && mc.pct != null && month.distanceKm > 0 && Math.abs(mc.pct) >= 1) {
    const pct = mc.pct;
    const vs = mc.throughDay ? `decât în primele ${plural(mc.throughDay, 'zi', 'zile')} ale lunii trecute` : 'decât luna trecută';
    out.push({
      id: 'month-vs',
      icon: 'trending',
      figure: `${pct > 0 ? '+' : '−'}${formatNumber(Math.abs(pct), 0)}%`,
      text:
        pct > 0
          ? `Luna aceasta ai alergat cu ${formatNumber(pct, 0)}% mai mulți kilometri ${vs}.`
          : `Luna aceasta ai alergat cu ${formatNumber(Math.abs(pct), 0)}% mai puțini kilometri ${vs}.`,
    });
  }

  // Run count
  out.push({
    id: 'count',
    icon: 'footprints',
    figure: formatNumber(life.count),
    text: life.count === 1 ? 'Ai notat prima alergare. Începutul unui jurnal lung!' : `Ai bifat ${plural(life.count, 'alergare', 'alergări')}!`,
  });

  // Fastest 5 km
  const r5 = records.distances.find((d) => d.target.id === '5k')?.best;
  if (r5) {
    out.push({
      id: 'fastest-5k',
      icon: 'zap',
      figure: formatClock(r5.timeSec),
      text: `Cel mai rapid 5 km al tău: ${formatClock(r5.timeSec)}.`,
      note: r5.source === 'race' ? `la ${r5.label}` : `la antrenament, ${r5.location}`,
    });
  }

  // Streak
  const ls = longestStreak(workouts);
  if (ls.length >= 3) {
    out.push({
      id: 'streak',
      icon: 'flame',
      figure: String(ls.length),
      text: `Cea mai lungă serie: ${plural(ls.length, 'zi', 'zile')} de alergare la rând.`,
    });
  }
  return out;
}

/** Short motivational line for Home, based on what actually happened. */
export function motivationMessage(workouts: Workout[], records: AllRecords, today: string = todayISO()): string {
  if (workouts.length === 0) return 'Primul pas e cel mai important. Notează prima alergare!';
  const life = computeTotals(workouts);
  const last = recentWorkouts(workouts, 1)[0];
  const sinceLast = dayDiffISO(last.date, today);
  const streak = currentStreak(workouts, today);
  const month = computeTotals(inMonth(workouts, monthKey(today)));
  const prev = computeTotals(inMonth(workouts, addMonths(monthKey(today), -1)));
  const next = nextDistanceMilestone(life.distanceKm);

  // Fresh personal record in the last 7 days
  for (const d of records.distances) {
    for (const p of [d.race?.current, d.training?.current]) {
      if (p && (d.race?.history.length ?? 0) + (d.training?.history.length ?? 0) > 1 && dayDiffISO(p.date, today) <= 7 && dayDiffISO(p.date, today) >= 0) {
        return `Record nou pe ${d.target.label}: ${formatClock(p.timeSec)}. Felicitări!`;
      }
    }
  }
  if (streak >= 7) return `${capital(plural(streak, 'zi', 'zile'))} la rând. Construiești un obicei incredibil!`;
  if (next && next - life.distanceKm <= Math.max(5, next * 0.05))
    return `Încă ${formatKm(next - life.distanceKm)} km până la pragul de ${formatNumber(next)} km!`;
  if (sinceLast === 0) return 'Bravo pentru alergarea de azi! Fiecare kilometru contează.';
  if (prev.distanceKm > 0 && month.distanceKm > prev.distanceKm)
    return `Ai depășit deja luna trecută cu ${formatKm(month.distanceKm - prev.distanceKm)} km. Ține-o tot așa!`;
  if (streak >= 3) return `${capital(plural(streak, 'zi', 'zile'))} la rând. Ritmul e bun!`;
  if (sinceLast >= 4) return 'Picioarele s-au odihnit. E o zi bună pentru o alergare ușoară.';
  if (life.count >= 10) return 'Construiești un obicei incredibil. Continuă!';
  return 'Un început frumos. Fiecare alergare adaugă la poveste.';
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
