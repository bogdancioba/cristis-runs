import { backupFileName, segmentsToCsv, workoutsToCsv } from './lib/backup';
import { getAllWorkouts } from './lib/db';
import { exportBackup, recordBackupDone } from './lib/repo';

export type DeliveryResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

export function canShareFiles(): boolean {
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

export async function deliverFile(blob: Blob, name: string, method: 'share' | 'download'): Promise<DeliveryResult> {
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
  if (res === 'shared' || res === 'downloaded') await recordBackupDone(now);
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
