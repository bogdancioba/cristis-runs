// Encrypts a Cristis Runs backup (JSON) into public/istoric.bin for the one-time history import.
// usage: node scripts/encrypt-seed.mjs <backup.json> <key-base64url> [out]
// The key is never stored in the repo: it only goes into the personal link (#/?istoric=<key>).
import { createCipheriv, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const [input, keyB64, out = 'public/istoric.bin'] = process.argv.slice(2);
if (!input || !keyB64) {
  console.error('usage: node scripts/encrypt-seed.mjs <backup.json> <key-base64url> [out]');
  process.exit(1);
}
const key = Buffer.from(keyB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
if (key.length !== 32) throw new Error('key must be 32 bytes');
const plain = gzipSync(readFileSync(input), { level: 9 });
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, iv);
const body = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
writeFileSync(out, Buffer.concat([iv, body]));
console.log(`wrote ${out}: ${body.length + 12} bytes (gzip ${plain.length})`);
