/**
 * Plays recorded narration clips (bundled locally, cached for offline use).
 * Clips are chained so prompts like "Can you find the letter" + "B" sound
 * natural. Falls back to the device's speech voice when a clip is missing
 * or the language has no recordings yet.
 */
import type { AudioManager } from '../../audio/AudioManager';
import type { Language } from '../../core/types';
import { LINES } from './lines';

const RECORDED: Record<Language, boolean> = { en: true, ms: true };

export class VoiceBank {
  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private current: AudioBufferSourceNode | null = null;
  private token = 0;
  language: Language = 'en';
  /** Called with true while a line plays (drives talking animation). */
  onSpeaking: ((speaking: boolean, key: string) => void) | null = null;
  speaking = false;
  /** Last line requested; exposed for automated tests. */
  lastKeys: string[] = [];
  /** Counts of recorded clips played vs. device-voice fallbacks (for tests and the parent area). */
  stats = { clips: 0, fallbacks: 0 };

  constructor(private audio: AudioManager) {}

  private url(key: string): string {
    return `./voice/${this.language}/${key}.mp3`;
  }

  private load(key: string): Promise<AudioBuffer | null> {
    const id = `${this.language}/${key}`;
    if (this.buffers.has(id)) return Promise.resolve(this.buffers.get(id)!);
    const pending = this.loading.get(id);
    if (pending) return pending;
    const p = (async () => {
      const ctx = this.audio.context;
      if (!ctx || !RECORDED[this.language]) return null;
      try {
        const res = await fetch(this.url(key));
        if (!res.ok) throw new Error(String(res.status));
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(id, buf);
        return buf;
      } catch {
        this.buffers.set(id, null);
        return null;
      } finally {
        this.loading.delete(id);
      }
    })();
    this.loading.set(id, p);
    return p;
  }

  private effects = new Map<string, Promise<AudioBuffer | null>>();

  /** Play a recorded sound effect (e.g. an animal call) on the effects bus. Resolves when it ends. */
  async playEffect(url: string): Promise<void> {
    const ctx = this.audio.context;
    const out = this.audio.sfxOutput;
    if (!ctx || !out) return;
    let p = this.effects.get(url);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null);
      this.effects.set(url, p);
    }
    const buf = await p;
    if (!buf) return;
    await new Promise<void>((resolve) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      src.onended = () => resolve();
      src.start();
    });
  }

  /** Warm the cache for lines that will be needed soon. */
  preload(keys: string[]): void {
    if (!this.audio.context) return;
    keys.forEach((k) => void this.load(k));
  }

  stop(): void {
    this.token++;
    try {
      this.current?.stop();
    } catch {
      /* already stopped */
    }
    this.current = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.setSpeaking(false, '');
  }

  private setSpeaking(on: boolean, key: string): void {
    if (this.speaking === on) return;
    this.speaking = on;
    this.audio.duck(on);
    this.onSpeaking?.(on, key);
  }

  /** Say one or more lines in order. Resolves when finished or interrupted. */
  async say(keys: string | string[], opts: { gap?: number } = {}): Promise<void> {
    const list = Array.isArray(keys) ? keys : [keys];
    this.stop();
    const my = this.token;
    this.lastKeys = list;
    for (let i = 0; i < list.length; i++) {
      if (my !== this.token) return;
      const key = list[i];
      const buf = await this.load(key);
      if (my !== this.token) return;
      this.setSpeaking(true, key);
      if (buf) {
        this.stats.clips++;
        await this.playBuffer(buf, my);
      } else {
        this.stats.fallbacks++;
        await this.speakFallback(key, my);
      }
      if (my !== this.token) return;
      if (i < list.length - 1) await new Promise((r) => setTimeout(r, (opts.gap ?? 0.12) * 1000));
    }
    if (my === this.token) this.setSpeaking(false, '');
  }

  private playBuffer(buf: AudioBuffer, my: number): Promise<void> {
    const ctx = this.audio.context;
    const out = this.audio.voiceOutput;
    if (!ctx || !out) return Promise.resolve();
    return new Promise((resolve) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      this.current = src;
      const done = () => {
        if (this.current === src) this.current = null;
        resolve();
      };
      src.onended = done;
      // Safety net if onended never fires (suspended context).
      setTimeout(done, buf.duration * 1000 + 400);
      if (my === this.token) src.start();
      else done();
    });
  }

  private speakFallback(key: string, my: number): Promise<void> {
    const text = LINES[this.language][key] ?? LINES.en[key];
    if (!text || typeof speechSynthesis === 'undefined') return new Promise((r) => setTimeout(r, 300));
    return new Promise((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = this.language === 'ms' ? 'ms-MY' : 'en-GB';
        u.rate = 0.9;
        u.pitch = 1.2;
        const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(this.language === 'ms' ? 'ms' : 'en'));
        const pick = voices.find((v) => /female|natural|google/i.test(v.name)) ?? voices[0];
        if (pick) u.voice = pick;
        const t = setTimeout(resolve, Math.max(1500, text.length * 90));
        u.onend = () => {
          clearTimeout(t);
          resolve();
        };
        u.onerror = () => {
          clearTimeout(t);
          resolve();
        };
        if (my === this.token) speechSynthesis.speak(u);
        else resolve();
      } catch {
        resolve();
      }
    });
  }
}
