import { useEffect, useState } from 'react';

/**
 * Tiny hash router. Hash URLs work on any static host and keep Android's back
 * button behaving naturally inside the installed app.
 */

export interface Route {
  path: string;
  query: URLSearchParams;
}

const EVENT = 'cr:navigate';

function parse(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(qs ?? '') };
}

function currentIdx(): number {
  const st = window.history.state as { idx?: number } | null;
  return st?.idx ?? 0;
}

export function initRouter(): void {
  if (window.history.state?.idx == null) window.history.replaceState({ idx: 0 }, '');
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  const url = `#${to}`;
  if (opts.replace) window.history.replaceState({ idx: currentIdx() }, '', url);
  else window.history.pushState({ idx: currentIdx() + 1 }, '', url);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo({ top: 0 });
}

/** Back inside the app if possible, otherwise go to the fallback screen. */
export function goBack(fallback = '/'): void {
  if (currentIdx() > 0) window.history.back();
  else navigate(fallback, { replace: true });
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const update = () => setRoute(parse());
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    window.addEventListener(EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
      window.removeEventListener(EVENT, update);
    };
  }, []);
  return route;
}

/** Match "/alergari/:id" style patterns. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}
