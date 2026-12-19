import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { privateDefender } from '../challenge.js';

// Only the verified, self-contained operator release may be loaded here.
// Never accept a digest, source URL or executable code from a player.
const RELEASE_SHA256 = '6bb7b2db48656c2bd7ffcaa53be7315447ef729346ba587118705491285ccef4';

export async function loadRonin(secretFile) {
  let url;
  try {
    const encoded = readFileSync(secretFile, 'utf8').trim();
    const source = Buffer.from(encoded, 'base64url');
    if (source.toString('base64url') !== encoded ||
        createHash('sha256').update(source).digest('hex') !== RELEASE_SHA256) {
      throw new Error('Incorrect RONIN release');
    }
    // Bun loads the verified bytes in memory. The URL contains no source
    // text and the agent never writes a decoded module to disk.
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    return privateDefender(await import(url));
  } catch {
    // Do not print module source, the encoded secret or a loader stack.
    throw new Error('Cannot load RONIN. Check the complete AFL_RONIN_BUNDLE line in Dokploy Environment.');
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
