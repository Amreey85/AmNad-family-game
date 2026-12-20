/**
 * Embedding bridge for host apps (e.g. AmNad) that show Little Explorers World
 * inside an <iframe> or WebView.
 *
 * Child-safety rules this module keeps:
 * - It never sends anything unless a host origin is known (the `host` URL
 *   parameter, or the embedding page's origin from document.referrer). It never
 *   posts to "*".
 * - It only accepts commands from that same origin and from the parent window.
 * - It sends progress counts only (stars, letters, play time): no names,
 *   identifiers or anything typed by a child.
 *
 * Pure helpers are exported for unit tests; the class wires them to `window`.
 */
import type { Language } from '../../core/types';

export const EMBED_PROTOCOL = 1;

export interface EmbedConfig {
  /** Running inside an iframe/WebView, or `?embed=1` was given. */
  enabled: boolean;
  /** The only origin we talk to; null means stay silent. */
  hostOrigin: string | null;
}

export interface EmbedSnapshot {
  screen: string;
  language: Language;
  stars: number;
  lettersFound: number;
  rounds: number;
  /** Whole minutes played in total (minutes, so state is not re-sent every second). */
  playMinutes: number;
}

export type EmbedCommand =
  | { type: 'lew:set-language'; language: Language }
  | { type: 'lew:set-muted'; muted: boolean }
  | { type: 'lew:get-state' };

/** Normalise "https://app.example.com/path" to "https://app.example.com"; reject anything else. */
export function toOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' && u.protocol !== 'http:' && u.protocol !== 'capacitor:' && u.protocol !== 'app:') return null;
    if (u.protocol === 'capacitor:' || u.protocol === 'app:') return u.host ? `${u.protocol}//${u.host}` : null;
    if (u.origin === 'null') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function embedConfig(search: string, inFrame: boolean, referrer: string): EmbedConfig {
  const p = new URLSearchParams(search);
  const flag = p.get('embed');
  const enabled = flag === '1' || flag === 'true' || (inFrame && flag !== '0');
  if (!enabled) return { enabled: false, hostOrigin: null };
  return { enabled, hostOrigin: toOrigin(p.get('host')) ?? toOrigin(referrer) };
}

/** Validate an incoming message; returns null for anything we do not accept. */
export function parseCommand(data: unknown): EmbedCommand | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  switch (d.type) {
    case 'lew:set-language':
      return d.language === 'en' || d.language === 'ms' ? { type: 'lew:set-language', language: d.language } : null;
    case 'lew:set-muted':
      return typeof d.muted === 'boolean' ? { type: 'lew:set-muted', muted: d.muted } : null;
    case 'lew:get-state':
      return { type: 'lew:get-state' };
    default:
      return null;
  }
}

export interface EmbedHandlers {
  snapshot: () => EmbedSnapshot;
  setLanguage: (lang: Language) => void;
  setMuted: (muted: boolean) => void;
}

export class EmbedBridge {
  private last = '';
  private target: Window | null;

  constructor(
    readonly config: EmbedConfig,
    private handlers: EmbedHandlers,
  ) {
    this.target = config.enabled && window.parent !== window ? window.parent : null;
    if (!config.enabled) return;
    document.documentElement.classList.add('lew-embedded');
    window.addEventListener('message', (e: MessageEvent) => {
      if (!this.config.hostOrigin || e.origin !== this.config.hostOrigin) return;
      if (this.target && e.source !== this.target) return;
      const cmd = parseCommand(e.data);
      if (!cmd) return;
      if (cmd.type === 'lew:set-language') this.handlers.setLanguage(cmd.language);
      else if (cmd.type === 'lew:set-muted') this.handlers.setMuted(cmd.muted);
      this.send('lew:state', this.handlers.snapshot(), true);
    });
  }

  get active(): boolean {
    return !!(this.config.enabled && this.config.hostOrigin && this.target);
  }

  ready(): void {
    this.send('lew:ready', { protocol: EMBED_PROTOCOL, ...this.handlers.snapshot() }, true);
  }

  /** Call often (e.g. every second): only posts when something changed. */
  sync(): void {
    this.send('lew:state', this.handlers.snapshot(), false);
  }

  private send(type: string, payload: object, force: boolean): void {
    if (!this.active) return;
    const body = JSON.stringify(payload);
    if (!force && type === 'lew:state' && body === this.last) return;
    if (type === 'lew:state' || type === 'lew:ready') this.last = body;
    try {
      this.target!.postMessage({ type, ...payload }, this.config.hostOrigin!);
    } catch {
      /* host went away */
    }
  }
}
