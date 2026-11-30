import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** True inside the installed Android app (Capacitor), false on the website / PWA. */
export const isNative = Capacitor.isNativePlatform();

/**
 * Key for the history file bundled in the Android app. Only set when the APK is built
 * (private build); the public website build never contains it.
 */
export const BUILTIN_HISTORY_KEY: string | undefined = import.meta.env.VITE_HISTORY_KEY || undefined;

export function setNativeBarsDark(dark: boolean): void {
  if (!isNative) return;
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
}
