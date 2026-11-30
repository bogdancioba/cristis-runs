import { backupFileName, segmentsToCsv, workoutsToCsv } from './lib/backup';
import { getAllWorkouts } from './lib/db';
import { exportBackup, recordBackupDone } from './lib/repo';
import { isNative } from './native';

/** 'saved' = written to Documents/CristisRuns in the Android app. */
export type DeliveryResult = 'shared' | 'downloaded' | 'saved' | 'cancelled' | 'failed';

export const NATIVE_SAVE_FOLDER = 'Documente › CristisRuns';

export function canShareFiles(): boolean {
  if (isNative) return true;
  try {
    const f = new File(['{}'], 'test.json', { type: 'application/json' });
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
  } catch {
    return false;
  }
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Android app: save into the phone's Documents folder, or open Android's share sheet (Drive, e-mail, WhatsApp…). */
async function deliverNative(blob: Blob, name: string, method: 'share' | 'download'): Promise<DeliveryResult> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const data = await blob.text();
  if (method === 'download') {
    const write = () => Filesystem.writeFile({ path: `CristisRuns/${name}`, data, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
    try {
      await write();
      return 'saved';
    } catch {
      try {
        // Android 10 and older need the storage permission for the Documents folder.
        const perm = await Filesystem.requestPermissions();
        if (perm.publicStorage === 'granted') {
          await write();
          return 'saved';
        }
      } catch {
        /* fall back to the share sheet */
      }
    }
  }
  try {
    const file = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
    const { Share } = await import('@capacitor/share');
    await Share.share({ title: 'Backup Cristis Runs', files: [file.uri], dialogTitle: 'Trimite backup-ul' });
    return 'shared';
  } catch (e) {
    return /cancel/i.test(String((e as Error)?.message ?? e)) ? 'cancelled' : 'failed';
  }
}

export async function deliverFile(blob: Blob, name: string, method: 'share' | 'download'): Promise<DeliveryResult> {
  if (isNative) return deliverNative(blob, name, method);
  if (method === 'share' && canShareFiles()) {
    try {
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      await navigator.share({ files: [file], title: 'Backup Cristis Runs', text: 'Backup Cristis Runs' });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // Some apps reject the share target: fall back to a normal download.
    }
  }
  try {
    download(blob, name);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** Full JSON backup (the one that can be restored). Records the backup time for the reminder. */
export async function runJsonBackup(method: 'share' | 'download', includePhotos: boolean): Promise<DeliveryResult> {
  const now = new Date();
  const backup = await exportBackup(includePhotos, now);
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const res = await deliverFile(blob, backupFileName(now), method);
  if (res === 'shared' || res === 'downloaded' || res === 'saved') await recordBackupDone(now);
  return res;
}

export async function runCsvExport(which: 'workouts' | 'segments', method: 'share' | 'download'): Promise<DeliveryResult> {
  const ws = await getAllWorkouts();
  const now = new Date();
  const text = which === 'workouts' ? workoutsToCsv(ws) : segmentsToCsv(ws);
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const name = backupFileName(now, 'csv').replace('backup', which === 'workouts' ? 'alergari' : 'intervale');
  return deliverFile(blob, name, method);
}
