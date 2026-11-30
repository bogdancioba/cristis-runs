/**
 * One-time import of the runner's existing history.
 *
 * The history ships with the site as `istoric.bin`, encrypted with AES-256-GCM
 * (gzip'd backup JSON). The key is NOT on the site: it travels only in the link
 * given to the runner (`#/?istoric=<key>`), so the public site alone reveals nothing.
 * Opening that link imports the history into the phone's database (merge, stable ids → never duplicates).
 */
import { parseBackup } from './lib/backup';
import { getMeta, setMeta } from './lib/db';
import { importBackup, type ImportResult } from './lib/repo';

export const SEED_PARAM = 'istoric';
const SEED_URL = './istoric.bin';

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface SeedResult {
  skipped: boolean;
  import: ImportResult | null;
  workouts: number;
  firstDate: string | null;
  totalKm: number;
}

export async function importSeed(key: string): Promise<SeedResult> {
  const res = await fetch(SEED_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('Fișierul cu istoricul nu a putut fi descărcat. Verifică internetul și deschide din nou linkul.');
  const buf = new Uint8Array(await res.arrayBuffer());
  let plain: ArrayBuffer;
  try {
    const cryptoKey = await crypto.subtle.importKey('raw', b64urlToBytes(key), 'AES-GCM', false, ['decrypt']);
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, cryptoKey, buf.slice(12));
  } catch {
    throw new Error('Linkul nu este complet. Deschide din nou linkul primit, exact cum a fost trimis.');
  }
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new Error(parsed.error);

  const active = parsed.backup.workouts.filter((w) => !w.deletedAt);
  const summary = {
    workouts: active.length,
    firstDate: active.map((w) => w.date).sort()[0] ?? null,
    totalKm: active.reduce((a, w) => a + w.distanceKm, 0),
  };
  const done = await getMeta<{ exportedAt: string }>('seedImported');
  if (done?.exportedAt === parsed.backup.exportedAt) return { skipped: true, import: null, ...summary };

  const result = await importBackup(parsed.backup, 'merge');
  await setMeta('seedImported', { exportedAt: parsed.backup.exportedAt, at: new Date().toISOString() });
  return { skipped: false, import: result, ...summary };
}
