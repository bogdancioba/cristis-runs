# Cristis Runs

A personal running logbook for Android, fully in Romanian. It's an installable PWA: it works offline, needs no account or subscription, and keeps all data on the phone (IndexedDB) with JSON backups.

- **Log a run in seconds.** Type distance, time and heart rate. Pace is calculated automatically and can be overridden. Location and date are pre-filled (last place, today/yesterday). An unfinished form is autosaved if the phone kills the app.
- **Interval workouts.** Add any number of segments (warm-up / fast / recovery / cool-down / custom) in m or km. There's a "3 × 500 m" repeat generator, plus reorder, edit and delete. The screen shows per-segment pace, fastest interval, and fast vs recovery averages.
- **Official events.** Event name, race type, ranking, category, and photos or certificate. Shows race PRs, comparison across the same distance, and improvement over time. Duplicate detection offers to replace a normal run with the race so it's never counted twice.
- **Statistics.** Monthly (4 charts, month vs month, an in-progress month compared with the same days of the previous one), yearly (km per month, best month / most active month, year-over-year), lifetime "Parcursul meu", and intervals kept separate.
- **Personal records.** 1 km / 5 km / 10 km / half / marathon, race and training shown separately. Plus longest run, fastest interval, fastest 500 m and 1 km interval, and best month, year and run count. Each shows the previous record and the improvement.
- **Fun stats & achievements.** Real city-to-city distance equivalents (great-circle, labelled "în linie dreaptă", starting from the home city), marathons equivalent, % of Earth's circumference, streaks, and 29 achievements with unlock dates.
- **Data safety.** JSON backup (share to Drive / e-mail or save to the phone) and restore with *merge* or *replace*. An automatic safety snapshot is taken before every import, so imports can be undone. There's CSV export for Excel, a 30-day trash for deleted runs, a persistent-storage request, and a monthly in-app backup reminder (never shown while entering a run).

## Run it locally

```bash
npm install
npm run dev          # development server
npm test             # unit tests (calculations, database, backup, reminder)
npm run build        # production build → dist/
npm run preview      # serve dist/ on http://localhost:4173
```

Requires Node 20.19+ or 22.12+.

### Browser tests (optional)

`tests-e2e/` drives real Chrome with Playwright (Python). It covers adding runs, intervals and races through the UI, persistence after closing the browser, offline start, backup export/import/undo, the reminder, and edit/delete effects on statistics.

```bash
pip install playwright && python -m playwright install chromium
python tests-e2e/seed.py            # creates a 2-year sample backup (577 workouts)
npm run build && npm run preview &  # in another terminal
python tests-e2e/test_flow.py       # 46 checks
```

## Put it on your dad's phone

A PWA has to be served over **HTTPS** from a fixed address. Pick one host and keep that URL forever: the data lives in the browser storage of that exact address. If the URL changes, the app starts empty there. Moving is still easy (backup → restore), but avoid it.

### Option A: GitHub Pages (free, auto-deploys)

1. This repo: github.com/bogdancioba/cristis-runs (public; the only personal data is the encrypted `istoric.bin`).
2. Repo → **Settings → Pages → Source: GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes.
4. The app is at `https://<user>.github.io/<repo>/`. The build uses relative paths, so a sub-path works.

### Option B: Netlify Drop (two minutes, no Git)

1. Run `npm run build` (or use the included `dist/` folder).
2. Open https://app.netlify.com/drop and drag the `dist` folder in.
3. Rename the site to something permanent, e.g. `cristis-runs.netlify.app`.

Cloudflare Pages or any static host with HTTPS works the same way: upload `dist/`.

### Install on Android

1. On his phone, open the URL in **Chrome**.
2. Chrome offers **"Instalează aplicația"**. If it doesn't, use menu ⋮ → **Instalează aplicația / Adaugă pe ecranul de pornire**. In the app, *Setări → Aplicația pe telefon* also has an install button.
3. Open **Cristis Runs** from the home screen. It runs full-screen, like any app, and works without internet from then on.
4. Long-pressing the icon gives the shortcuts **Adaugă alergare** and **Statistici**.

No Play Store listing is needed.

### Updating

Change the code, then rebuild and redeploy (or just push, with Option A). Next time he opens the app, a banner says **"Există o versiune nouă a aplicației" → Actualizează**. Data is untouched by updates. The banner never appears on the add/edit screens.

### Backups: what to tell him

- Once a month the Home screen asks for a backup. **"Trimite backup (Drive, e-mail…)"** opens the Android share sheet. Saving to Google Drive is the safest choice, because a backup that stays on the same phone doesn't survive a lost phone.
- On a new phone: install the app → **"Am un backup — restaurează datele"** → pick the `.json` file → *Adaugă la datele existente*.
- Clearing Chrome's site data for the app's address, or uninstalling Chrome data, deletes the runs. That's what the backups are for.

## Android app (.apk)

The same code also builds as a native Android app with Capacitor 8 (`android/`, app id `ro.clsindustries.cristisruns`).
In the app, backups go through Android's share sheet or are saved to *Documents › CristisRuns*, there's no service
worker, and the bundled history is imported automatically on first launch.

The release APK is built in a **private** repo (`bogdancioba/cristis-runs-android`). It holds the signing key and the
history key, checks out this repo, and runs `VITE_HISTORY_KEY=… npm run build && npx cap sync android && ./gradlew assembleRelease`.
To build locally with Android Studio: `npm run android:sync` and open `android/`. To sign, add `android/keystore.properties`
(storeFile, storePassword, keyAlias, keyPassword); it's ignored by git.

## His running history (2017 → today)

The history from the Samsung Notes files (1,457 runs, 15,938 km, July 2017 – November 2026) ships with the site as
`public/istoric.bin`. It's gzip'd backup JSON encrypted with AES-256-GCM. The key is **not** in this repo; it lives only
in the personal link (`…/#/?istoric=<key>`). Opening that link once imports everything into the phone's database. Opening
it again does nothing, because the records have stable ids. The address bar is cleaned right after the import.

To regenerate it from an updated backup file: `node scripts/encrypt-seed.mjs history.json <same-key>`.

Runs whose notes have no time (6 entries, e.g. "necronometrat") count for kilometres but never for pace, the longest run or records.

## How the numbers are calculated

| Rule | Implementation |
|---|---|
| Pace | total time ÷ distance (seconds per km) |
| Average pace of a month/year | total time ÷ total distance, never the mean of paces |
| Average heart rate | time-weighted over workouts that **have** HR; missing HR is never 0 |
| Interval session | **one** record with embedded segments; distance and time are always re-derived as the sum of segments (on save **and** on import), so segments can't be counted as workouts or twice |
| Official race | a workout with `kind: 'race'`; it counts once in all totals and can be filtered |
| Distance PRs | only real measurements: a race of that type, a training run or a fast/custom interval segment whose distance is within −0.5 % / +2.5 % of the target. Nothing is estimated from longer runs |
| Records, achievements, statistics | always derived from the active workouts, so saving, editing, deleting or restoring updates them all automatically |
| Current-month comparison | compared with the same days of the previous month; year-to-date is compared with the same calendar span of the previous year, and only when data exists |
| City equivalents | great-circle distance from city-centre coordinates (haversine, mean Earth radius 6371 km) |

## Project structure

```
src/
  lib/          pure logic: types, calculations, stats, records, achievements,
                insights, IndexedDB (idb), backup/CSV, reminder, form drafts (+ tests)
  components/   UI kit, SVG charts, workout rows, track oval, photos, backup reminder
  screens/      Home, AddEdit, Detail, History, Events, Settings (+ trash),
                Stats with tabs in screens/stats/
  store.tsx     app state (React context) on top of the repository
  router.ts     tiny hash router (works on any static host, Android back button)
public/         icons, screenshots for the install dialog
tests-e2e/      Playwright browser tests + sample-data generator
```

**Stack:** React 19, TypeScript, Tailwind CSS 4, Vite, vite-plugin-pwa (Workbox), `idb` for IndexedDB, and lucide icons. Charts are hand-written SVG instead of a charting library, which keeps the app small (≈125 KB gzipped JS) and fully offline. Fonts are Barlow and Barlow Condensed, bundled with Romanian diacritics.

**Ready for sync later:** every record has a UUID, `createdAt`, `updatedAt` and a `deletedAt` tombstone. The backup format is versioned (`format: 1`), and the database has versioned migrations. A cloud sync can merge on `updatedAt`, the same way the "merge" import already does.
