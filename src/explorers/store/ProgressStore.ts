/**
 * Saves explorer progress locally in IndexedDB (with a localStorage fallback
 * when IndexedDB is unavailable, e.g. some private browsing modes).
 * Nothing ever leaves the device.
 */
import { defaultProgress, sanitizeProgress, type ExplorerProgress } from './progress';

const DB_NAME = 'little-explorers';
const STORE = 'kv';
const KEY = 'progress';
const LS_KEY = 'little-explorers.progress.v1';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class ProgressStore {
  data: ExplorerProgress = defaultProgress();
  backend: 'indexeddb' | 'localstorage' | 'memory' = 'memory';
  private db: IDBDatabase | null = null;
  private timer: number | null = null;
  private listeners = new Set<() => void>();

  async load(): Promise<ExplorerProgress> {
    this.db = await openDb();
    let raw: unknown = null;
    if (this.db) {
      this.backend = 'indexeddb';
      raw = await new Promise((resolve) => {
        try {
          const tx = this.db!.transaction(STORE, 'readonly');
          const r = tx.objectStore(STORE).get(KEY);
          r.onsuccess = () => resolve(r.result ?? null);
          r.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    if (!raw) {
      try {
        const s = localStorage.getItem(LS_KEY);
        if (s) raw = JSON.parse(s);
        if (!this.db) this.backend = 'localstorage';
      } catch {
        /* storage blocked */
      }
    }
    this.data = sanitizeProgress(raw);
    return this.data;
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Debounced save; call after every change. */
  save(): void {
    this.listeners.forEach((f) => f());
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), 250);
  }

  async flush(): Promise<void> {
    this.timer = null;
    const snapshot = JSON.parse(JSON.stringify(this.data)) as ExplorerProgress;
    if (this.db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = this.db!.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(snapshot, KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(snapshot));
    } catch {
      /* quota or blocked */
    }
  }

  async reset(): Promise<void> {
    const keep = this.data.settings;
    this.data = defaultProgress();
    this.data.settings = keep;
    this.save();
    await this.flush();
  }
}
