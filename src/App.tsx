import { ChartColumn, House, ListOrdered, Medal, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button, Sheet, Toasts, cx } from './components/ui';
import { formatDateLong, formatKm, plural } from './lib/format';
import { getMeta } from './lib/db';
import { BUILTIN_HISTORY_KEY, isNative } from './native';
import { SEED_PARAM, importSeed, type SeedResult } from './seed';
import { isDataEntryRoute } from './lib/reminder';
import { match, navigate, useRoute } from './router';
import { AddEditScreen } from './screens/AddEdit';
import { DetailScreen } from './screens/Detail';
import { EventsScreen } from './screens/Events';
import { HistoryScreen } from './screens/History';
import { HomeScreen } from './screens/Home';
import { SettingsScreen, TrashScreen } from './screens/Settings';
import { StatsScreen } from './screens/Stats';
import { useApp } from './store';

const NAV = [
  { to: '/', label: 'Acasă', icon: House, match: (p: string) => p === '/' },
  { to: '/alergari', label: 'Alergări', icon: ListOrdered, match: (p: string) => p.startsWith('/alergari') },
  { to: '/statistici', label: 'Statistici', icon: ChartColumn, match: (p: string) => p.startsWith('/statistici') },
  { to: '/concursuri', label: 'Concursuri', icon: Medal, match: (p: string) => p.startsWith('/concursuri') },
  { to: '/setari', label: 'Setări', icon: SettingsIcon, match: (p: string) => p.startsWith('/setari') },
];

function Screen({ path, query }: { path: string; query: URLSearchParams }) {
  let m: Record<string, string> | null;
  if (path === '/') return <HomeScreen />;
  if (path === '/alergari') return <HistoryScreen query={query} />;
  if ((m = match('/alergari/:id', path))) return <DetailScreen id={m.id} />;
  if (path === '/adauga') return <AddEditScreen key={`add-${query.get('tip') ?? 'run'}`} mode="add" kind={(query.get('tip') as 'run' | 'interval' | 'race') ?? 'run'} />;
  if ((m = match('/editeaza/:id', path))) return <AddEditScreen key={`edit-${m.id}`} mode="edit" id={m.id} />;
  if (path === '/statistici') return <StatsScreen tab="luna" />;
  if ((m = match('/statistici/:tab', path))) return <StatsScreen tab={m.tab} />;
  if (path === '/concursuri') return <EventsScreen />;
  if (path === '/setari') return <SettingsScreen />;
  if (path === '/setari/cos') return <TrashScreen />;
  return <HomeScreen />;
}

function UpdateBanner({ hidden }: { hidden: boolean }) {
  const { toast } = useApp();
  const shown = useRef(false);
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Look for a new version every hour while the app is open.
      window.setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
    },
  });
  useEffect(() => {
    if (offlineReady && !shown.current) {
      shown.current = true;
      toast({ text: 'Aplicația este gata să funcționeze și fără internet.' });
      setOfflineReady(false);
    }
  }, [offlineReady, setOfflineReady, toast]);
  if (!needRefresh || hidden) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-40 flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+8px)]">
      <div className="flex w-full max-w-xl items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-bg shadow-[var(--shadow)]">
        <RefreshCw size={20} aria-hidden />
        <span className="flex-1 text-[0.98rem] font-medium">Există o versiune nouă a aplicației.</span>
        <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>
          Actualizează
        </Button>
      </div>
    </div>
  );
}

/** Imports the runner's history the first time the personal link is opened. */
function SeedLoader({ query }: { query: URLSearchParams }) {
  const { reload } = useApp();
  const linkKey = query.get(SEED_PARAM);
  // Android app: the history ships inside the app and is imported once, on first launch.
  const [builtinKey, setBuiltinKey] = useState<string | null>(null);
  useEffect(() => {
    if (!isNative || !BUILTIN_HISTORY_KEY) return;
    void getMeta('seedImported').then((done) => {
      if (!done) setBuiltinKey(BUILTIN_HISTORY_KEY!);
    });
  }, []);
  const key = linkKey ?? builtinKey;
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<SeedResult | null>(null);
  const [error, setError] = useState('');
  const started = useRef(false);
  useEffect(() => {
    if (!key || started.current) return;
    started.current = true;
    setState('loading');
    importSeed(key)
      .then(async (r) => {
        await reload();
        setResult(r);
        setState(r.skipped ? 'idle' : 'done');
        // Keep the key out of the address bar and the browser history.
        if (linkKey) navigate('/', { replace: true });
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'Istoricul nu a putut fi încărcat.');
        setState('error');
      });
  }, [key, linkKey, reload]);

  if (state === 'loading') {
    return (
      <div className="fade-in fixed inset-0 z-[70] grid place-items-center bg-bg px-8 text-center">
        <div>
          <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-amber-soft border-t-amber" aria-hidden />
          <p className="num text-[1.7rem] font-semibold">Se încarcă istoricul tău…</p>
          <p className="mt-2 text-ink-2">Durează câteva secunde.</p>
        </div>
      </div>
    );
  }
  return (
    <>
      <Sheet
        open={state === 'done' && result != null}
        onClose={() => setState('idle')}
        title="Istoricul tău e aici"
        footer={
          <Button variant="primary" size="lg" className="w-full" onClick={() => setState('idle')}>
            Super!
          </Button>
        }
      >
        {result ? (
          <div className="text-[1.05rem] leading-relaxed text-ink-2">
            <p>
              Am încărcat <strong className="text-ink">{plural(result.workouts, 'alergare', 'alergări')}</strong>, adică{' '}
              <strong className="text-ink">{formatKm(result.totalKm, { decimals: 0 })} km</strong>
              {result.firstDate ? `, de pe ${formatDateLong(result.firstDate)} până azi` : ''}.
            </p>
            <p className="mt-3">Statisticile, recordurile și realizările sunt deja calculate. De acum, adaugă fiecare alergare nouă cu butonul „Adaugă alergare”.</p>
          </div>
        ) : null}
      </Sheet>
      <Sheet open={state === 'error'} onClose={() => setState('idle')} title="Istoricul nu s-a încărcat">
        <p className="pb-3 text-[1.02rem] leading-relaxed text-ink-2">{error}</p>
      </Sheet>
    </>
  );
}

export function App() {
  const { path, query } = useRoute();
  const { ready, loadError } = useApp();
  const entry = isDataEntryRoute(path);

  if (!ready) {
    return <div className="grid min-h-dvh place-items-center text-ink-3">Se încarcă…</div>;
  }
  if (loadError) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
        <div>
          <p className="num text-[1.6rem] font-semibold">Ceva nu a mers</p>
          <p className="mt-2 text-ink-2">{loadError}</p>
          <Button className="mt-6" variant="primary" onClick={() => window.location.reload()}>
            Reîncarcă
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {isNative ? null : <UpdateBanner hidden={entry} />}
      <SeedLoader query={query} />
      <main>
        <Screen path={path} query={query} />
      </main>
      <Toasts />
      {!entry ? (
        <nav
          aria-label="Navigare principală"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur"
        >
          <ul className="mx-auto flex max-w-xl">
            {NAV.map((n) => {
              const active = n.match(path);
              const Icon = n.icon;
              return (
                <li key={n.to} className="flex-1">
                  <button
                    type="button"
                    onClick={() => navigate(n.to, { replace: active })}
                    aria-current={active ? 'page' : undefined}
                    className={cx(
                      'flex min-h-[64px] w-full flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold',
                      active ? 'text-ink' : 'text-ink-3',
                    )}
                  >
                    <span className={cx('grid h-8 w-14 place-items-center rounded-full transition-colors', active && 'bg-amber-soft text-accent')}>
                      <Icon size={22} strokeWidth={active ? 2.4 : 2} />
                    </span>
                    {n.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
