import os
HERE = os.path.dirname(os.path.abspath(__file__))
# Builds a realistic ~2-year backup file for visual review and import testing.
import json, random, uuid, datetime as dt
random.seed(7)
start, end = dt.date(2025, 1, 3), dt.date(2026, 11, 29)
locs = ['Sibiu', 'Parcul Sub Arini', 'Dumbrava Sibiului', 'Cisnădie', 'Păltiniș']
W = []
def ts(d, h=8):
    return dt.datetime(d.year, d.month, d.day, h, random.randint(0, 59), tzinfo=dt.timezone.utc).isoformat().replace('+00:00', 'Z')
def base(d, kind, km, sec, **kw):
    w = dict(id=str(uuid.uuid4()), kind=kind, date=d.isoformat(), location=kw.get('loc', random.choice(locs[:3])),
             distanceKm=round(km, 2), durationSec=int(sec), paceSecPerKm=0, paceIsManual=False,
             avgHr=kw.get('hr', random.randint(136, 154)), runType=kw.get('rt', 'easy'), elevationGainM=kw.get('elev'),
             notes=kw.get('notes', ''), segments=kw.get('segments', []), race=kw.get('race'),
             createdAt=ts(d), updatedAt=ts(d), deletedAt=None)
    W.append(w)
d = start
fitness = 0.0
while d <= end:
    fitness = min(1.0, (d - start).days / 600)
    wd = d.weekday()
    if random.random() < (0.12 if wd != 0 else 0.6):  # rest days, mostly Monday
        d += dt.timedelta(days=1); continue
    pace = 345 - 25 * fitness + random.uniform(-12, 14)
    if wd == 2 and random.random() < 0.8:  # Wednesday intervals
        reps = random.choice([3, 4, 5, 6])
        segs = [dict(id=str(uuid.uuid4()), type='warmup', customLabel='', distanceKm=2, durationSec=int(2 * (pace + 20)), avgHr=None, inputUnit='km')]
        for i in range(reps):
            fast = 0.5 if random.random() < 0.7 else 1.0
            fp = 245 - 20 * fitness + random.uniform(-8, 10)
            segs.append(dict(id=str(uuid.uuid4()), type='fast', customLabel='', distanceKm=fast, durationSec=int(fast * fp), avgHr=random.randint(160, 172), inputUnit='m' if fast < 1 else 'km'))
            if i < reps - 1:
                segs.append(dict(id=str(uuid.uuid4()), type='recovery', customLabel='', distanceKm=0.4, durationSec=int(0.4 * 400), avgHr=None, inputUnit='m'))
        segs.append(dict(id=str(uuid.uuid4()), type='cooldown', customLabel='', distanceKm=1, durationSec=int(pace + 30), avgHr=None, inputUnit='km'))
        base(d, 'interval', 0, 0, rt='interval', segments=segs, loc='Stadionul Municipal', hr=None)
    elif wd == 6:  # Sunday long run
        km = 14 + 6 * fitness + random.uniform(-2, 4)
        base(d, 'run', km, km * (pace + 18), rt='long', elev=random.randint(80, 260))
    else:
        km = random.choice([6, 7, 8, 8.5, 9, 10]) + random.uniform(-0.4, 0.6)
        rt = random.choice(['easy', 'easy', 'easy', 'recovery', 'tempo'])
        p = pace - (20 if rt == 'tempo' else 0) + (25 if rt == 'recovery' else 0)
        base(d, 'run', km, km * p, rt=rt, hr=None if random.random() < 0.05 else random.randint(132, 158))
    d += dt.timedelta(days=1)
# exact training 5 km / 10 km efforts
base(dt.date(2025, 6, 14), 'run', 5.0, 5 * 292, rt='tempo', notes='Test de 5 km pe pista')
base(dt.date(2026, 4, 18), 'run', 5.0, 5 * 279, rt='tempo', notes='Test de 5 km, vânt slab')
base(dt.date(2025, 9, 6), 'run', 10.0, 10 * 301, rt='tempo')
races = [
    (dt.date(2025, 4, 27), 'Crosul Primăverii', '5k', 5.0, 24 * 60 + 41, 'Sibiu', 87, 412, 'M55', 9),
    (dt.date(2025, 10, 12), 'Semimaratonul Sibiului', 'half', 21.0975, 1 * 3600 + 52 * 60 + 18, 'Sibiu', 214, 1180, 'M55', 14),
    (dt.date(2026, 5, 17), 'Sibiu City Run', '10k', 10.0, 49 * 60 + 52, 'Sibiu', 131, 760, 'M55', 6),
    (dt.date(2026, 9, 20), 'Crosul Toamnei', '5k', 5.0, 23 * 60 + 38, 'Sibiu', 52, 398, 'M55', 4),
    (dt.date(2026, 10, 11), 'Semimaratonul Sibiului', 'half', 21.0975, 1 * 3600 + 47 * 60 + 5, 'Sibiu', 176, 1240, 'M55', 11),
]
for (d, name, rt, km, sec, loc, pos, tot, cat, cpos) in races:
    W[:] = [w for w in W if w['date'] != d.isoformat()]
    base(d, 'race', km, sec, rt='race', loc=loc, hr=random.randint(160, 168),
         race=dict(eventName=name, raceType=rt, position=pos, totalParticipants=tot, category=cat, categoryPosition=cpos, photoIds=[]))
backup = dict(app='cristis-runs', format=1, exportedAt='2026-10-01T09:00:00Z', workouts=W,
              settings=dict(runnerName='Cristi', homeCityId='sibiu', monthlyGoalKm=220, theme='auto',
                            backupReminder=dict(enabled=True, lastBackupAt='2026-10-01T09:00:00Z', snoozedUntil=None), seenAchievementIds=None),
              attachments=[])
json.dump(backup, open(os.path.join(HERE, 'seed-backup.json'), 'w'), ensure_ascii=False)
print(len(W), 'workouts', round(sum(w['distanceKm'] for w in W if w['kind'] != 'interval'), 1), 'km (non-interval)')
