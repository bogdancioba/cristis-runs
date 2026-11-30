import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { computeAchievements, type AchievementState } from './lib/achievements';
import { getAllWorkouts, getSettings, purgeExpiredTrash, purgeWorkout, saveSettings } from './lib/db';
import { computeRecords, type AllRecords } from './lib/records';
import { moveToTrash, restoreFromTrash, saveWorkout } from './lib/repo';
import { activeWorkouts } from './lib/stats';
import { DEFAULT_SETTINGS, type Settings, type Workout } from './lib/types';
import { setNativeBarsDark } from './native';

export interface Toast {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'normal' | 'success' | 'error';
}

interface AppData {
  ready: boolean;
  loadError: string | null;
  /** Every record, including the trash. */
  all: Workout[];
  /** Active workouts — the only list statistics are ever computed from. */
  workouts: Workout[];
  trash: Workout[];
  settings: Settings;
  records: AllRecords;
  achievements: AchievementState[];
  persisted: boolean | null;
  save: (w: Workout) => Promise<Workout>;
  remove: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  purge: (id: string) => Promise<void>;
  updateSettings: (fn: (s: Settings) => Settings) => Promise<void>;
  reload: () => Promise<void>;
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
}

const Ctx = createContext<AppData | null>(null);

export function useApp(): AppData {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

function applyTheme(theme: Settings['theme']) {
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  setNativeBarsDark(dark);
  const meta = document.querySelectorAll('meta[name="theme-color"]');
  meta.forEach((m) => m.setAttribute('content', dark ? '#0f1d19' : '#edf2ee'));
  try {
    localStorage.setItem('cr-theme', theme);
  } catch {
    /* private mode */
  }
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [all, setAll] = useState<Workout[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);

  const reload = useCallback(async () => {
    const [ws, s] = await Promise.all([getAllWorkouts(), getSettings()]);
    setAll(ws);
    setSettings(s);
  }, []);

  const requestPersistence = useCallback(async () => {
    try {
      if (!navigator.storage?.persisted) return;
      let ok = await navigator.storage.persisted();
      if (!ok && navigator.storage.persist) ok = await navigator.storage.persist();
      setPersisted(ok);
    } catch {
      setPersisted(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await purgeExpiredTrash();
        await reload();
        setReady(true);
        void requestPersistence();
      } catch (e) {
        console.error(e);
        setLoadError('Baza de date locală nu a putut fi deschisă. Închide aplicația și deschide-o din nou.');
        setReady(true);
      }
    })();
  }, [reload, requestPersistence]);

  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = () => applyTheme('auto');
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [settings.theme]);

  const workouts = useMemo(() => activeWorkouts(all), [all]);
  const trash = useMemo(
    () => all.filter((w) => w.deletedAt).sort((a, b) => ((a.deletedAt ?? '') < (b.deletedAt ?? '') ? 1 : -1)),
    [all],
  );
  const records = useMemo(() => computeRecords(workouts), [workouts]);
  const achievements = useMemo(() => computeAchievements(workouts), [workouts]);

  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      toastSeq.current += 1;
      const id = toastSeq.current;
      setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
      window.setTimeout(() => dismissToast(id), t.onAction ? 7000 : 3500);
    },
    [dismissToast],
  );

  const save = useCallback(
    async (w: Workout) => {
      const saved = await saveWorkout(w);
      setAll((prev) => [...prev.filter((x) => x.id !== saved.id), saved]);
      void requestPersistence();
      return saved;
    },
    [requestPersistence],
  );

  const restore = useCallback(async (id: string) => {
    const w = await restoreFromTrash(id);
    if (w) setAll((prev) => [...prev.filter((x) => x.id !== id), w]);
  }, []);

  const remove = useCallback(
    async (id: string) => {
      const w = await moveToTrash(id);
      if (!w) return;
      setAll((prev) => [...prev.filter((x) => x.id !== id), w]);
      toast({ text: 'Mutată în coșul de gunoi.', actionLabel: 'Anulează', onAction: () => void restore(id) });
    },
    [restore, toast],
  );

  const purge = useCallback(async (id: string) => {
    await purgeWorkout(id);
    setAll((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const updateSettings = useCallback(async (fn: (s: Settings) => Settings) => {
    const next = fn(settingsRef.current);
    settingsRef.current = next;
    setSettings(next);
    await saveSettings(next);
  }, []);

  const value: AppData = {
    ready,
    loadError,
    all,
    workouts,
    trash,
    settings,
    records,
    achievements,
    persisted,
    save,
    remove,
    restore,
    purge,
    updateSettings,
    reload,
    toasts,
    toast,
    dismissToast,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
