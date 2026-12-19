/**
 * Vite plugin: after the build, list every file in dist with its size and
 * SHA-256 hash in asset-manifest.json. The service worker precaches exactly
 * this list, and the in-game integrity check verifies cached copies against it.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function assetManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'little-explorers-asset-manifest',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const skip = new Set(['asset-manifest.json', 'sw.js']);
      const files = walk(outDir)
        .map((p) => ({ p, rel: relative(outDir, p).split(sep).join('/') }))
        .filter(({ rel }) => !skip.has(rel) && !rel.endsWith('.map'))
        .map(({ p, rel }) => {
          const buf = readFileSync(p);
          return { url: `./${rel}`, size: buf.length, sha256: createHash('sha256').update(buf).digest('hex') };
        })
        .sort((a, b) => a.url.localeCompare(b.url));
      const version = createHash('sha256').update(files.map((f) => f.url + f.sha256).join('|')).digest('hex').slice(0, 12);
      const totalBytes = files.reduce((a, f) => a + f.size, 0);
      writeFileSync(join(outDir, 'asset-manifest.json'), JSON.stringify({ version, totalBytes, files }, null, 1));
    },
  };
}
