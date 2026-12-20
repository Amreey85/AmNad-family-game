/**
 * Parental gate (simple sum with picture-free choices) and the parent area:
 * progress, language, volumes, worlds, break reminder, offline status and
 * file integrity check, and progress reset.
 */
import type { Language, QualityMode } from '../../core/types';
import { clear, h, icon } from '../../ui/dom';
import { LETTERS } from '../abc/letters';
import type { OfflineManager } from '../offline/OfflineManager';
import type { ProgressStore } from '../store/ProgressStore';
import { BADGES, PLAYTIME_OPTIONS } from '../store/progress';
import { WORLDS } from '../worlds/registry';
import { badgeName, tx, uiLanguage } from './text';

export interface ParentHost {
  store: ProgressStore;
  offline: OfflineManager;
  click(): void;
  settingsChanged(): void;
  resetProgress(): Promise<void>;
}

type Tab = 'progress' | 'settings' | 'worlds' | 'offline';

export class ParentArea {
  readonly root: HTMLElement;
  private tab: Tab = 'progress';
  private body!: HTMLElement;
  onClose: (() => void) | null = null;

  constructor(private host: ParentHost) {
    this.root = h('div', { class: 'lew-modal hidden', role: 'dialog', 'aria-modal': 'true', 'data-testid': 'parent-modal' });
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    clear(this.root);
    this.onClose?.();
  }

  /** Show the gate; on success run `then` (defaults to opening the parent area). */
  gate(then?: () => void): void {
    this.root.classList.remove('hidden');
    const a = 3 + Math.floor(Math.random() * 6);
    const b = 4 + Math.floor(Math.random() * 6);
    const answer = a + b;
    const opts = new Set<number>([answer]);
    while (opts.size < 4) opts.add(answer + Math.floor(Math.random() * 9) - 4);
    const choices = [...opts].sort(() => Math.random() - 0.5);
    const msg = h('p', { class: 'gate-msg' });
    const close = this.closeBtn();
    clear(this.root);
    this.root.append(
      h('div', { class: 'lew-panel gate' },
        close,
        h('h2', {}, icon('lock'), ' ', tx('gateTitle')),
        h('p', {}, tx('gateAsk')),
        h('div', { class: 'gate-q', 'data-testid': 'gate-q', 'data-answer': String(answer) }, `${a} + ${b} = ?`),
        h('div', { class: 'gate-choices' }, ...choices.map((n) => {
          const btn = h('button', { class: 'btn', 'data-testid': `gate-${n}` }, String(n));
          btn.addEventListener('click', () => {
            this.host.click();
            if (n === answer) {
              if (then) {
                this.close();
                then();
              } else this.panel();
            } else {
              msg.textContent = tx('gateWrong');
              setTimeout(() => this.gate(then), 900);
            }
          });
          return btn;
        })),
        msg,
      ),
    );
  }

  private closeBtn(): HTMLElement {
    const c = h('button', { class: 'icon-btn close', 'aria-label': tx('close'), 'data-testid': 'parent-close' }, icon('close'));
    c.addEventListener('click', () => {
      this.host.click();
      this.close();
    });
    return c;
  }

  panel(tab: Tab = this.tab): void {
    this.tab = tab;
    clear(this.root);
    this.root.classList.remove('hidden');
    const tabs: [Tab, string][] = [['progress', tx('tabProgress')], ['settings', tx('tabSettings')], ['worlds', tx('tabWorlds')], ['offline', tx('tabOffline')]];
    this.body = h('div', { class: 'parent-body' });
    this.root.append(
      h('div', { class: 'lew-panel parent' },
        this.closeBtn(),
        h('h2', {}, tx('parentArea')),
        h('div', { class: 'tabs', role: 'tablist' }, ...tabs.map(([id, label]) => {
          const b = h('button', { class: `tab ${id === tab ? 'on' : ''}`, role: 'tab', 'data-testid': `tab-${id}` }, label);
          b.addEventListener('click', () => {
            this.host.click();
            this.panel(id);
          });
          return b;
        })),
        this.body,
        h('p', { class: 'privacy' }, tx('privacy')),
      ),
    );
    if (tab === 'progress') this.renderProgress();
    else if (tab === 'settings') this.renderSettings();
    else if (tab === 'worlds') this.renderWorlds();
    else this.renderOffline();
  }

  private renderProgress(): void {
    const p = this.host.store.data;
    const rounds = Object.values(p.games).reduce((n, g) => n + g.rounds, 0);
    const weakest = [...LETTERS].sort((a, b) => (p.mastery[a.upper] ?? 0) - (p.mastery[b.upper] ?? 0)).slice(0, 6).map((l) => l.upper);
    this.body.append(
      h('div', { class: 'stat-grid' },
        stat(tx('lettersFound'), `${p.lettersFound.length} / 26`, 'progress-letters'),
        stat(tx('starsEarned'), String(p.stars)),
        stat(tx('roundsPlayed'), String(rounds)),
        stat(tx('playTime'), `${Math.round(p.playSeconds / 60)} ${tx('minutes')}`),
      ),
      h('div', { class: 'letter-strip' }, ...LETTERS.map((l) => h('span', { class: p.lettersFound.includes(l.upper) ? 'on' : '', style: p.lettersFound.includes(l.upper) ? `background:${l.colour}` : '' }, l.upper))),
      h('h3', {}, tx('practising')),
      h('p', { class: 'muted' }, weakest.join('  ')),
      h('h3', {}, tx('badges')),
      h('div', { class: 'badge-row' }, ...BADGES.map((b) => h('span', { class: `badge-chip ${p.badges.includes(b.id) ? 'on' : ''}` }, icon(p.badges.includes(b.id) ? 'medal' : 'lock'), badgeName(b.id)))),
    );
    const reset = h('button', { class: 'btn pink small', 'data-testid': 'reset' }, icon('replay'), tx('reset'));
    reset.addEventListener('click', () => {
      this.host.click();
      const yes = h('button', { class: 'btn pink small', 'data-testid': 'reset-yes' }, tx('yes'));
      const no = h('button', { class: 'btn small' }, tx('cancel'));
      const box = h('div', { class: 'confirm' }, h('p', {}, tx('resetConfirm')), h('div', { class: 'menu-row' }, no, yes));
      reset.replaceWith(box);
      no.addEventListener('click', () => this.panel('progress'));
      yes.addEventListener('click', async () => {
        await this.host.resetProgress();
        this.panel('progress');
        this.body.prepend(h('p', { class: 'ok' }, tx('resetDone')));
      });
    });
    this.body.append(reset);
  }

  private renderSettings(): void {
    const s = this.host.store.data.settings;
    const save = () => {
      this.host.store.save();
      this.host.settingsChanged();
    };
    const langRow = segmented<Language>([['en', 'English'], ['ms', 'Bahasa Malaysia']], s.language, (v) => {
      s.language = v;
      save();
      this.panel('settings');
    }, 'lang');
    const qualityRow = segmented<QualityMode>([['auto', tx('auto')], ['high', tx('high')], ['low', tx('low')]], s.quality, (v) => {
      s.quality = v;
      save();
    }, 'quality');
    const reminder = h('select', { 'data-testid': 'playtime' }) as HTMLSelectElement;
    for (const m of PLAYTIME_OPTIONS) {
      const o = h('option', { value: String(m) }, m === 0 ? tx('off') : tx('everyMins', { n: m }));
      if (m === s.playtimeMinutes) o.selected = true;
      reminder.append(o);
    }
    reminder.addEventListener('change', () => {
      s.playtimeMinutes = Number(reminder.value);
      save();
    });
    this.body.append(
      row(tx('language'), langRow),
      ...(uiLanguage() === 'ms' ? [h('p', { class: 'muted' }, tx('voiceNote'))] : []),
      row(tx('music'), slider(s.music, (v) => { s.music = v; save(); }, 'music')),
      row(tx('sounds'), slider(s.sfx, (v) => { s.sfx = v; save(); }, 'sfx')),
      row(tx('voice'), slider(s.voice, (v) => { s.voice = v; save(); }, 'voice')),
      row(tx('reminder'), reminder),
      row(tx('graphics'), qualityRow),
    );
  }

  private renderWorlds(): void {
    const s = this.host.store.data.settings;
    this.body.append(h('p', { class: 'muted' }, tx('worldsHelp')));
    for (const w of WORLDS) {
      const cb = h('input', { type: 'checkbox', 'data-testid': `world-${w.id}` }) as HTMLInputElement;
      cb.checked = !s.hiddenWorlds.includes(w.id);
      cb.addEventListener('change', () => {
        s.hiddenWorlds = cb.checked ? s.hiddenWorlds.filter((x) => x !== w.id) : [...s.hiddenWorlds, w.id];
        this.host.store.save();
        this.host.settingsChanged();
      });
      this.body.append(
        h('label', { class: 'world-row' },
          h('span', { class: 'dot', style: `background:${w.colour}` }),
          h('span', { class: 'wname' }, w.name[uiLanguage()]),
          h('span', { class: `tag ${w.status}` }, w.status === 'play' ? tx('open') : tx('soon')),
          cb,
        ),
      );
    }
  }

  private renderOffline(): void {
    const o = this.host.offline;
    const status =
      o.state === 'ready' ? tx('offlineReady')
        : o.state === 'installing' ? `${tx('offlineDownloading')} ${o.progress.total ? Math.round((o.progress.done / o.progress.total) * 100) : 0}%`
          : o.state === 'dev' ? tx('offlineDev')
            : o.state === 'error' ? tx('offlineError')
              : tx('offlineUnsupported');
    const result = h('p', { class: 'muted', 'data-testid': 'integrity-result' });
    const check = h('button', { class: 'btn blue small', 'data-testid': 'check-files' }, icon('sparkle'), tx('checkFiles'));
    check.addEventListener('click', async () => {
      this.host.click();
      check.setAttribute('disabled', '');
      const r = await o.checkIntegrity((a, b) => (result.textContent = tx('checking', { a, b })));
      check.removeAttribute('disabled');
      if (!r.version) {
        result.textContent = status;
        return;
      }
      if (r.ok) {
        result.textContent = tx('allGood', { n: r.total });
        result.className = 'ok';
      } else {
        result.textContent = tx('problems', { m: r.missing.length, c: r.corrupt.length });
        result.className = 'warn';
        const fix = h('button', { class: 'btn small', 'data-testid': 'repair' }, tx('repair'));
        fix.addEventListener('click', async () => {
          const ok = await o.repair(r);
          result.textContent = ok ? tx('repaired') : tx('repairFailed');
        });
        result.append(' ', fix);
      }
    });
    this.body.append(
      row(tx('offlineStatus'), h('span', { 'data-testid': 'offline-status' }, status)),
      row(tx('version'), h('span', {}, o.version ?? '—')),
      row(tx('storage'), h('span', {}, this.host.store.backend === 'indexeddb' ? 'IndexedDB' : this.host.store.backend === 'localstorage' ? 'localStorage' : 'memory')),
      check,
      result,
    );
  }
}

function stat(label: string, value: string, testid?: string): HTMLElement {
  return h('div', { class: 'stat' }, h('div', { class: 'v', 'data-testid': testid }, value), h('div', { class: 'l' }, label));
}

function row(label: string, control: HTMLElement): HTMLElement {
  return h('div', { class: 'set-row' }, h('span', { class: 'l' }, label), control);
}

function slider(v: number, on: (v: number) => void, id: string): HTMLElement {
  const s = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(v), 'data-testid': `vol-${id}` }) as HTMLInputElement;
  s.addEventListener('input', () => on(Number(s.value)));
  return s;
}

function segmented<T extends string>(opts: [T, string][], cur: T, on: (v: T) => void, id: string): HTMLElement {
  const wrap = h('div', { class: 'seg' });
  for (const [v, label] of opts) {
    const b = h('button', { class: v === cur ? 'on' : '', 'data-testid': `${id}-${v}` }, label);
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      on(v);
    });
    wrap.append(b);
  }
  return wrap;
}
