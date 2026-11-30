import { describe, expect, it } from 'vitest';
import { exampleIntervalSegments, intervalWorkout, race, run, seg } from '../test/fixtures';
import { computeAchievements } from './achievements';
import { formatClock, formatKm, formatPace, parseDecimal, plural } from './format';
import { distanceEquivalent, haversineKm, cityById } from './geo';
import { computeRecords, matchesDistance } from './records';
import {
  compareWithPreviousMonth,
  compareWithPreviousYear,
  computeTotals,
  currentStreak,
  inMonth,
  inYear,
  monthlySeries,
  yearMonthsSeries,
} from './stats';
import { normalizeWorkout, segmentLabels, summarizeSegments } from './workout';

describe('formatting (ro-RO)', () => {
  it('uses comma decimals and Romanian plurals', () => {
    expect(formatKm(8.5)).toBe('8,5');
    expect(parseDecimal('8,5')).toBe(8.5);
    expect(parseDecimal('8.5')).toBe(8.5);
    expect(parseDecimal('abc')).toBeNull();
    expect(plural(1, 'alergare', 'alergări')).toBe('1 alergare');
    expect(plural(2, 'alergare', 'alergări')).toBe('2 alergări');
    expect(plural(19, 'alergare', 'alergări')).toBe('19 alergări');
    expect(plural(20, 'alergare', 'alergări')).toBe('20 de alergări');
    expect(plural(101, 'alergare', 'alergări')).toBe('101 alergări');
    expect(plural(120, 'alergare', 'alergări')).toBe('120 de alergări');
  });

  it('formats clock and pace', () => {
    expect(formatClock(45 * 60)).toBe('45:00');
    expect(formatClock(3750)).toBe('1:02:30');
    // Brief example: 8.5 km in 45:00 → 5:18 /km
    expect(formatPace((45 * 60) / 8.5)).toBe('5:18');
  });
});

describe('interval workouts — stored as ONE session', () => {
  const w = intervalWorkout('2026-11-10');

  it('derives totals from segments (brief example)', () => {
    expect(w.distanceKm).toBe(5.5);
    expect(w.durationSec).toBe(720 + 115 + 180 + 110 + 185 + 108 + 390);
    expect(w.paceSecPerKm).toBeCloseTo(1808 / 5.5, 6);
  });

  it('computes per-interval pace, fastest interval and fast vs recovery averages', () => {
    const s = summarizeSegments(w.segments);
    expect(s.fastCount).toBe(3);
    expect(s.fastDistanceKm).toBe(1.5);
    expect(s.fastAvgPace).toBeCloseTo((115 + 110 + 108) / 1.5, 6); // total time / total distance
    expect(s.recoveryAvgPace).toBeCloseTo((180 + 185) / 1.0, 6);
    expect(s.fastestIndex).toBe(5); // Interval 3 — 1:48
    expect(formatPace(s.fastestPace)).toBe('3:36');
    expect(segmentLabels(w.segments)).toEqual([
      'Încălzire', 'Interval 1', 'Recuperare 1', 'Interval 2', 'Recuperare 2', 'Interval 3', 'Revenire',
    ]);
  });

  it('counts as one workout and its distance only once in month/year totals', () => {
    const r = run('2026-11-03', 8.5, 45 * 60);
    const m = computeTotals(inMonth([r, w], '2026-11'));
    expect(m.count).toBe(2);
    expect(m.distanceKm).toBeCloseTo(8.5 + 5.5, 9);
    expect(m.durationSec).toBe(2700 + 1808);
    expect(m.intervalSessions).toBe(1);
    const y = computeTotals(inYear([r, w], 2026));
    expect(y.count).toBe(2);
    expect(y.distanceKm).toBeCloseTo(14, 9);
  });

  it('editing a segment updates parent totals; normal runs never keep segments', () => {
    const edited = normalizeWorkout({ ...w, segments: [...w.segments.slice(0, -1), seg('cooldown', 2, 780)] });
    expect(edited.distanceKm).toBe(6.5);
    expect(edited.durationSec).toBe(1808 - 390 + 780);
    const asRun = normalizeWorkout({ ...w, kind: 'run', distanceKm: 5, durationSec: 1500 });
    expect(asRun.segments).toEqual([]);
  });

  it('sums metres exactly (no floating drift)', () => {
    const many = intervalWorkout('2026-11-11', Array.from({ length: 10 }, () => seg('fast', 0.1, 20)));
    expect(many.distanceKm).toBe(1);
  });
});

describe('aggregate calculations', () => {
  it('average pace = total time / total distance (not the mean of paces)', () => {
    const a = run('2026-11-01', 10, 3000); // 5:00
    const b = run('2026-11-02', 2, 720); // 6:00
    const t = computeTotals([a, b]);
    expect(t.avgPace).toBeCloseTo(3720 / 12, 9); // 5:10, mean of paces would be 5:30
    expect(formatPace(t.avgPace)).toBe('5:10');
  });

  it('missing heart rate is never treated as zero', () => {
    const a = run('2026-11-01', 10, 3000, { avgHr: 150 });
    const b = run('2026-11-02', 5, 1500, { avgHr: null });
    const t = computeTotals([a, b]);
    expect(t.avgHr).toBe(150);
    expect(t.hrCount).toBe(1);
    expect(computeTotals([b]).avgHr).toBeNull();
  });

  it('races count in overall totals exactly once and can be filtered', () => {
    const r = race('2026-10-12', '10k', 10, 3000);
    const t = computeTotals([run('2026-10-10', 8, 2600), r]);
    expect(t.count).toBe(2);
    expect(t.races).toBe(1);
    expect(t.distanceKm).toBe(18);
  });

  it('monthly series and year months', () => {
    const ws = [run('2026-01-05', 5, 1500), run('2026-03-05', 7, 2100), run('2025-12-31', 3, 900)];
    const series = yearMonthsSeries(ws, 2026);
    expect(series).toHaveLength(12);
    expect(series[0].totals.distanceKm).toBe(5);
    expect(series[1].totals.count).toBe(0);
    expect(series[2].totals.distanceKm).toBe(7);
    const last3 = monthlySeries(ws, '2026-01', 3);
    expect(last3.map((p) => p.key)).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('year-over-year comparison only with data; current year compares the same period', () => {
    const ws = [run('2025-01-10', 100, 30000), run('2025-12-20', 50, 15000), run('2026-03-01', 120, 36000)];
    const c = compareWithPreviousYear(ws, 2026, '2026-11-30')!;
    expect(c.mode).toBe('to-date');
    expect(c.prevDistanceKm).toBe(100); // 20 Dec 2025 excluded: after 30 Nov
    expect(c.diffKm).toBe(20);
    expect(c.partial).toBe(false);
    expect(compareWithPreviousYear(ws, 2025, '2026-11-30')).toBeNull(); // no 2024 data
    const full = compareWithPreviousYear([...ws, run('2024-01-02', 10, 3000)], 2025, '2026-11-30')!;
    expect(full.mode).toBe('full');
    expect(full.diffKm).toBe(140);
  });

  it('month comparison needs earlier records', () => {
    expect(compareWithPreviousMonth([run('2026-11-01', 5, 1500)], '2026-11', '2026-11-20')).toBeNull();
    const c = compareWithPreviousMonth([run('2026-10-01', 10, 3000), run('2026-11-01', 13, 3900)], '2026-11', '2026-12-15')!;
    expect(c.pct).toBeCloseTo(30, 9);
    expect(c.throughDay).toBeNull();
    // Month in progress: 1–10 Nov vs 1–10 Oct (the 25 Oct run is not counted)
    const ws = [run('2026-10-05', 10, 3000), run('2026-10-25', 20, 6000), run('2026-11-04', 12, 3600)];
    const live = compareWithPreviousMonth(ws, '2026-11', '2026-11-10')!;
    expect(live.throughDay).toBe(10);
    expect(live.prevDistanceKm).toBe(10);
    expect(live.pct).toBeCloseTo(20, 9);
  });

  it('streaks', () => {
    const ws = ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'].map((d) => run(d, 5, 1500));
    expect(currentStreak(ws, '2026-11-30')).toBe(4);
    expect(currentStreak(ws, '2026-12-02')).toBe(0);
  });
});

describe('personal records', () => {
  it('only uses real measurements of the distance — never splits from a longer run', () => {
    const long = run('2026-05-01', 8.5, 45 * 60); // 5:18/km: must NOT create a 5 km record
    const recs = computeRecords([long]);
    expect(recs.distances.find((d) => d.target.id === '5k')!.best).toBeNull();
    expect(matchesDistance(5.05, 5)).toBe(true);
    expect(matchesDistance(5.3, 5)).toBe(false);
    expect(matchesDistance(21, 21.0975)).toBe(true);
  });

  it('separates race and training, tracks previous record and improvement', () => {
    const ws = [
      run('2026-03-01', 5, 1600),
      run('2026-04-01', 5, 1550),
      race('2026-05-10', '5k', 5.04, 1490, 'Crosul Sibiului'),
      run('2026-06-01', 5, 1580), // not a record
    ];
    const five = computeRecords(ws).distances.find((d) => d.target.id === '5k')!;
    expect(five.training!.current.timeSec).toBe(1550);
    expect(five.training!.previous!.timeSec).toBe(1600);
    expect(five.race!.current.timeSec).toBe(1490);
    expect(five.race!.previous).toBeNull();
    expect(five.best!.source).toBe('race');
  });

  it('uses real interval segments for 1 km / 500 m interval records', () => {
    const w = intervalWorkout('2026-07-01', [seg('warmup', 2, 720), seg('fast', 1, 230), seg('recovery', 0.4, 150), seg('fast', 0.5, 105), seg('cooldown', 1, 360)]);
    const r = computeRecords([w]);
    expect(r.fastest1kInterval!.current.timeSec).toBe(230);
    expect(r.fastest500Interval!.current.timeSec).toBe(105);
    expect(r.fastestInterval!.current.timeSec).toBe(105); // 3:30/km beats 3:50/km
    expect(r.distances.find((d) => d.target.id === '1k')!.training!.current.source).toBe('interval');
    // cool-down 1 km is not a "fast" effort and must not be used
    expect(r.distances.find((d) => d.target.id === '1k')!.training!.history).toHaveLength(1);
  });

  it('deleting the record-holding workout restores the previous record', () => {
    const a = run('2026-03-01', 10, 3100);
    const b = run('2026-04-01', 10, 2990);
    const before = computeRecords([a, b]).distances.find((d) => d.target.id === '10k')!;
    expect(before.training!.current.workoutId).toBe(b.id);
    const after = computeRecords([a]).distances.find((d) => d.target.id === '10k')!;
    expect(after.training!.current.workoutId).toBe(a.id);
  });

  it('monthly / yearly records and longest run', () => {
    const ws = [run('2026-01-03', 10, 3000), run('2026-01-04', 12, 3600), run('2026-02-03', 30, 10000), run('2027-01-01', 5, 1500)];
    const r = computeRecords(ws);
    expect(r.highestMonthlyDistance!.current).toEqual({ key: '2026-02', value: 30 });
    expect(r.highestMonthlyDistance!.previous).toEqual({ key: '2026-01', value: 22 });
    expect(r.mostRunsInMonth!.current).toEqual({ key: '2026-01', value: 2 });
    expect(r.highestYearlyDistance!.current).toEqual({ key: '2026', value: 52 });
    expect(r.longestRun!.current.distanceKm).toBe(30);
  });
});

describe('achievements', () => {
  it('unlock on the date the threshold was crossed; segments never add runs', () => {
    const ws = [run('2026-01-01', 6, 1800), intervalWorkout('2026-01-02'), run('2026-01-03', 40, 15000)];
    const a = computeAchievements(ws);
    const get = (id: string) => a.find((x) => x.id === id)!;
    expect(get('dist-10').unlockedAt).toBe('2026-01-02'); // 6 + 5.5
    expect(get('dist-50').unlockedAt).toBe('2026-01-03');
    expect(get('count-1').unlockedAt).toBe('2026-01-01');
    expect(get('count-10').unlockedAt).toBeNull();
    expect(get('count-10').progress).toBe(3); // 3 workouts, not 3 + 7 segments
    expect(get('interval-1').unlockedAt).toBe('2026-01-02');
    expect(get('half').unlockedAt).toBe('2026-01-03');
    expect(get('marathon').unlockedAt).toBeNull();
  });

  it('race achievements', () => {
    const a = computeAchievements([race('2026-04-01', '5k', 5, 1500)]);
    expect(a.find((x) => x.id === 'race-first')!.unlockedAt).toBe('2026-04-01');
    expect(a.find((x) => x.id === 'race-5k')!.unlockedAt).toBe('2026-04-01');
    expect(a.find((x) => x.id === 'race-10k')!.unlockedAt).toBeNull();
  });
});

describe('geography', () => {
  it('uses real great-circle distances', () => {
    expect(haversineKm(cityById('paris'), cityById('bruxelles'))).toBeGreaterThan(255);
    expect(haversineKm(cityById('paris'), cityById('bruxelles'))).toBeLessThan(270);
    const eq = distanceEquivalent(450, 'sibiu');
    expect(eq.covered!.to.name).toBe('Budapesta');
    expect(eq.next!.to.name).toBe('Viena');
  });
});

void exampleIntervalSegments;

describe('fun stats and motivation', () => {
  it('builds real, labelled distance equivalents and counts', async () => {
    const { funInsights, motivationMessage } = await import('./insights');
    const ws = [run('2026-11-01', 10, 3000), run('2026-11-02', 12, 3600), race('2026-11-15', '5k', 5, 1500)];
    const recs = computeRecords(ws);
    const ins = funInsights(ws, recs, 'sibiu', '2026-11-20');
    const byId = Object.fromEntries(ins.map((i) => [i.id, i]));
    expect(byId['eq-life'].text).toContain('Sibiu');
    expect(byId['eq-life'].note).toContain('în linie dreaptă');
    expect(byId['days-month'].text).toBe('Ai alergat în 3 zile luna aceasta.');
    expect(byId['count'].text).toBe('Ai bifat 3 alergări!');
    expect(byId['fastest-5k'].text).toContain('25:00');
    expect(motivationMessage([], recs, '2026-11-20')).toMatch(/prima alergare/);
  });
});

describe('runs without a recorded time (old notes)', () => {
  it('count for distance but never for pace, longest run or records', () => {
    const timed = run('2018-08-20', 10, 3000);
    const untimed = { ...run('2018-08-25', 35.52, 1), durationSec: 0, paceSecPerKm: 0 };
    const t = computeTotals([timed, untimed]);
    expect(t.count).toBe(2);
    expect(t.distanceKm).toBeCloseTo(45.52, 9);
    expect(t.avgPace).toBe(300); // only the timed 10 km
    expect(t.longest!.id).toBe(timed.id);
    expect(computeRecords([timed, untimed]).longestRun!.current.id).toBe(timed.id);
  });
});
