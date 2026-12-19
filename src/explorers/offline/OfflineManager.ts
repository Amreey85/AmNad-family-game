/**
 * Offline-first support on the page side: registers the service worker,
 * reports install progress, tracks connectivity and verifies every cached
 * file against the SHA-256 hashes in asset-manifest.json.
 */

export interface ManifestFile {
  url: string;
  size: number;
  sha256: string;
}

export interface AssetManifest {
  version: string;
  totalBytes: number;
  files: ManifestFile[];
}

export type ReadyState = 'unsupported' | 'dev' | 'installing' | 'ready' | 'error';

export interface IntegrityReport {
  checked: number;
  total: number;
  missing: string[];
  corrupt: string[];
  ok: boolean;
  version: string | null;
}

const PREFIX = 'lew-';
const META = 'lew-meta';

export class OfflineManager {
  state: ReadyState = 'unsupported';
  progress = { done: 0, total: 0 };
  version: string | null = null;
  online = typeof navigator === 'undefined' ? true : navigator.onLine;
  lastReport: IntegrityReport | null = null;
  private listeners = new Set<() => void>();

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((f) => f());
  }

  /** Start offline support. Resolves quickly; progress arrives through onChange. */
  async start(): Promise<void> {
    window.addEventListener('online', () => {
      this.online = true;
      this.emit();
    });
    window.addEventListener('offline', () => {
      this.online = false;
      this.emit();
    });
    const params = new URLSearchParams(location.search);
    const wantSw = import.meta.env.PROD || params.has('sw');
    if (!('serviceWorker' in navigator) || !('caches' in window)) {
      this.state = 'unsupported';
      this.emit();
      return;
    }
    if (!wantSw) {
      this.state = 'dev';
      this.emit();
      return;
    }
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
      const m = e.data as { type?: string; done?: number; total?: number; version?: string };
      if (m?.type === 'sw-progress') {
        this.progress = { done: m.done ?? 0, total: m.total ?? 0 };
        if (this.state !== 'ready') this.state = 'installing';
        this.emit();
      } else if (m?.type === 'sw-installed' || m?.type === 'sw-activated') {
        void this.refreshReady();
      }
    });
    this.version = await this.currentVersion();
    if (this.version) {
      this.state = 'ready';
      this.emit();
    } else {
      this.state = 'installing';
      this.emit();
    }
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // Check for a newer game package in the background when online.
      if (this.online) void reg.update().catch(() => undefined);
    } catch {
      if (!this.version) {
        this.state = 'error';
        this.emit();
      }
    }
  }

  private async refreshReady(): Promise<void> {
    const v = await this.currentVersion();
    if (v) {
      this.version = v;
      this.state = 'ready';
      this.progress = { done: this.progress.total || this.progress.done, total: this.progress.total };
      this.emit();
    }
  }

  async currentVersion(): Promise<string | null> {
    try {
      const meta = await caches.open(META);
      const r = await meta.match('./current');
      return r ? await r.text() : null;
    } catch {
      return null;
    }
  }

  /** Read the cached manifest and confirm each file exists and matches its hash. */
  async checkIntegrity(onStep?: (checked: number, total: number) => void): Promise<IntegrityReport> {
    const version = await this.currentVersion();
    const empty: IntegrityReport = { checked: 0, total: 0, missing: [], corrupt: [], ok: false, version };
    if (!version || !('caches' in window) || !crypto?.subtle) {
      this.lastReport = empty;
      return empty;
    }
    const cache = await caches.open(PREFIX + version);
    const mres = await cache.match('./asset-manifest.json');
    if (!mres) {
      this.lastReport = { ...empty, missing: ['asset-manifest.json'] };
      return this.lastReport;
    }
    const manifest = (await mres.json()) as AssetManifest;
    const report: IntegrityReport = { checked: 0, total: manifest.files.length, missing: [], corrupt: [], ok: true, version };
    // Hash a few files at a time: much quicker on tablets, still gentle on memory.
    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < manifest.files.length) {
        const f = manifest.files[next++];
        const hit = await cache.match(f.url);
        if (!hit) report.missing.push(f.url);
        else if ((await sha256Hex(await hit.arrayBuffer())) !== f.sha256) report.corrupt.push(f.url);
        report.checked++;
        onStep?.(report.checked, report.total);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    report.ok = report.missing.length === 0 && report.corrupt.length === 0;
    this.lastReport = report;
    return report;
  }

  /** Re-download any missing or damaged files (needs a connection). */
  async repair(report: IntegrityReport): Promise<boolean> {
    if (!report.version || !this.online) return false;
    const cache = await caches.open(PREFIX + report.version);
    try {
      for (const url of [...report.missing, ...report.corrupt]) {
        const r = await fetch(url, { cache: 'reload' });
        if (!r.ok) return false;
        await cache.put(url, r);
      }
      return true;
    } catch {
      return false;
    }
  }
}

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
