/**
 * Little Explorers World application shell. Owns the engine, audio, voice,
 * progress and offline layers, and moves the child between the install
 * screen, buddy picker, world map and worlds. Children navigate by pictures
 * and voice; grown-up controls sit behind the parental gate.
 */
import { AudioManager, type Sfx } from '../audio/AudioManager';
import { HEROES, HERO_ORDER } from '../characters/heroes';
import type { HeroId, Language } from '../core/types';
import { EngineHost } from '../engine/EngineHost';
import { setLanguage, t } from '../localization/i18n';
import { clear, h, icon } from '../ui/dom';
import { AbcWorld, type AbcMode } from './abc/AbcWorld';
import { LETTERS, letterInfo, voiceKeys } from './abc/letters';
import { PRAISE_KEYS } from './audio/lines';
import { VoiceBank } from './audio/VoiceBank';
import { EmbedBridge, embedConfig } from './embed/EmbedBridge';
import { HubScene } from './hub/HubScene';
import { OfflineManager } from './offline/OfflineManager';
import { ProgressStore } from './store/ProgressStore';
import { awardBadges, BADGES, type GameId } from './store/progress';
import { canvasArt, paintGarden, paintHunt, paintPicnic, pictureCanvas } from './ui/art';
import { ParentArea } from './ui/ParentArea';
import { badgeName, setUiLanguage, tx } from './ui/text';
import { worldDef, type WorldId } from './worlds/registry';

type Screen = 'boot' | 'buddy' | 'hub' | 'abc' | 'leaving';

export class ExplorersApp {
  readonly audio = new AudioManager();
  readonly voice: VoiceBank;
  readonly store = new ProgressStore();
  readonly offline = new OfflineManager();
  readonly host: EngineHost;
  private ui: HTMLElement;
  private layer: HTMLElement;
  private hudEl: HTMLElement;
  private toastEl: HTMLElement;
  private pill: HTMLElement;
  private parent: ParentArea;
  private hub: HubScene | null = null;
  private abc: AbcWorld | null = null;
  private screen: Screen = 'boot';
  private portraits: Partial<Record<HeroId, string>> = {};
  private sessionSeconds = 0;
  private onBreak = false;
  private firstBuddy = false;
  private praiseIdx = 0;
  private cardTimer = 0;
  private embed: EmbedBridge | null = null;
  private hostMuted = false;

  constructor(root: HTMLElement) {
    const canvas = h('canvas', { id: 'game', 'aria-label': 'Little Explorers World', tabindex: '0' }) as HTMLCanvasElement;
    this.ui = h('div', { id: 'ui', class: 'lew' });
    root.append(canvas, this.ui);
    this.host = new EngineHost(canvas);
    this.voice = new VoiceBank(this.audio);
    this.layer = h('div', { class: 'lew-layer' });
    this.hudEl = h('div', { class: 'lew-hud passthrough' });
    this.toastEl = h('div', { class: 'lew-toast hidden', 'aria-live': 'polite' });
    this.pill = h('div', { class: 'lew-pill', 'data-testid': 'offline-pill' });
    this.parent = new ParentArea({
      store: this.store,
      offline: this.offline,
      click: () => this.sfx('button'),
      settingsChanged: () => this.applySettings(),
      resetProgress: () => this.resetProgress(),
    });
    this.parent.onClose = () => this.setInteractive(true);
    this.ui.append(this.hudEl, this.layer, this.pill, this.toastEl, this.parent.root);
    this.offline.onChange(() => this.renderPill());
    void this.boot();
  }

  // ------------------------------------------------------------------ boot

  private async boot(): Promise<void> {
    this.bootScreen();
    const forced = new URLSearchParams(location.search).get('quality');
    const [progress] = await Promise.all([this.store.load(), this.fontsReady()]);
    this.host.setMode(forced === 'low' || forced === 'high' ? forced : progress.settings.quality);
    this.applySettings();
    void this.offline.start();
    this.hub = new HubScene(this.host, progress.buddy, progress.settings.hiddenWorlds);
    this.hub.enabled = false;
    this.hub.onPick = (id) => this.pickWorld(id);
    this.host.engine.runRenderLoop(() => {
      if (this.screen === 'abc' && this.abc) this.abc.render();
      else this.hub?.render();
      this.host.sampleFps();
    });
    this.portraits = await this.hub.portraits();
    this.voice.onSpeaking = (on) => {
      if (this.abc) this.abc.speaking = on;
    };
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.voice.stop();
        this.audio.suspend();
        void this.store.flush();
      } else this.audio.resume();
    });
    window.addEventListener('pagehide', () => void this.store.flush());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    window.setInterval(() => this.tick(), 1000);
    this.startEmbed();
    this.exposeTestHooks();
    this.bootReady();
  }

  private async fontsReady(): Promise<void> {
    try {
      await Promise.race([
        Promise.all([document.fonts.load('40px "Titan One"'), document.fonts.load('700 20px "Baloo 2"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch {
      /* fonts are optional */
    }
  }

  private bootScreen(): void {
    clear(this.layer);
    const title = h('h1', { class: 'lew-title', 'aria-label': tx('title') }, ...tx('title').split(' ').map((w, wi) =>
      h('span', { class: 'word' }, ...[...w].map((ch, ci) => {
        const el = h('span', { class: `ltr c${(wi * 3 + ci) % 5}` }, ch);
        el.style.setProperty('--i', String(wi * 8 + ci));
        return el;
      })),
    ));
    this.layer.append(
      h('div', { class: 'lew-screen boot', 'data-screen': 'boot' },
        h('div', { class: 'boot-sky' }, h('span', { class: 'cloud c1' }), h('span', { class: 'cloud c2' }), h('span', { class: 'cloud c3' })),
        h('div', { class: 'boot-logo' }, canvasArt(paintGarden, 220), title),
        h('div', { class: 'boot-status', 'data-testid': 'boot-status' }, h('div', { class: 'bar' }, h('i', {})), h('span', { class: 'txt' }, tx('preparing'))),
      ),
    );
  }

  private bootReady(): void {
    const scr = this.layer.querySelector('.boot');
    if (!scr) return;
    const play = h('button', { class: 'btn primary big play-btn', 'aria-label': tx('tapToPlay'), 'data-testid': 'play' }, icon('play'));
    play.addEventListener('click', () => {
      this.audio.unlock();
      this.sfx('button');
      if (this.firstBuddy) this.showBuddyPicker(true);
      else this.toHub(true);
    });
    scr.querySelector('.boot-status')?.before(play);
    scr.querySelector('.boot-status')?.before(this.languagePicker());
    this.firstBuddy = this.store.data.worldVisits.hub === undefined;
    this.renderPill();
  }

  /** Big English / Bahasa Malaysia choice on the start screen; the choice speaks itself. */
  private languagePicker(): HTMLElement {
    const opts: Array<[Language, string, string]> = [
      ['en', 'English', '🇬🇧'],
      ['ms', 'Bahasa Malaysia', '🇲🇾'],
    ];
    const wrap = h('div', { class: 'lang-pick', role: 'radiogroup', 'aria-label': 'Language / Bahasa' });
    const paint = (): void => {
      for (const b of wrap.querySelectorAll<HTMLElement>('button')) {
        const on = b.dataset.lang === this.store.data.settings.language;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      }
    };
    for (const [code, label, flag] of opts) {
      const b = h('button', { class: 'lang-btn', role: 'radio', 'data-lang': code, 'data-testid': `lang-pick-${code}` },
        h('span', { class: 'flag', 'aria-hidden': 'true' }, flag), h('span', { class: 'lbl' }, label));
      b.addEventListener('click', () => {
        this.audio.unlock();
        this.sfx('button');
        this.store.data.settings.language = code;
        this.store.save();
        this.applySettings();
        this.retitleBoot();
        paint();
        void this.say('welcome');
      });
      wrap.append(b);
    }
    paint();
    return wrap;
  }

  private retitleBoot(): void {
    for (const b of this.layer.querySelectorAll<HTMLElement>('.lang-btn')) {
      const on = b.dataset.lang === this.store.data.settings.language;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
    const old = this.layer.querySelector('.boot .lew-title');
    if (!old) return;
    const t = tx('title');
    old.setAttribute('aria-label', t);
    clear(old as HTMLElement);
    t.split(' ').forEach((w, wi) => {
      old.append(h('span', { class: 'word' }, ...[...w].map((ch, ci) => {
        const el = h('span', { class: `ltr c${(wi * 3 + ci) % 5}` }, ch);
        el.style.setProperty('--i', String(wi * 8 + ci));
        return el;
      })));
    });
    const play = this.layer.querySelector('[data-testid=play]');
    play?.setAttribute('aria-label', tx('tapToPlay'));
  }

  // ------------------------------------------------------------------ settings & progress

  private applySettings(): void {
    const s = this.store.data.settings;
    setUiLanguage(s.language);
    setLanguage(s.language);
    this.voice.language = s.language;
    this.audio.setVolumes(this.hostMuted ? 0 : s.music, this.hostMuted ? 0 : s.sfx);
    this.audio.setVoiceVolume(this.hostMuted ? 0 : s.voice);
    this.hub?.setHidden(s.hiddenWorlds);
    this.document();
    this.renderPill();
    if (this.screen === 'hub') this.hubHud();
    if (this.screen === 'abc' && this.abc) this.abcHud(this.abc.mode);
  }

  private document(): void {
    document.documentElement.lang = this.store.data.settings.language === 'ms' ? 'ms' : 'en';
    document.title = tx('title');
  }

  private async resetProgress(): Promise<void> {
    await this.store.reset();
    this.abc?.dispose();
    this.abc = null;
    if (this.screen === 'abc') this.toHub(false);
  }

  private sfx(s: Sfx): void {
    this.audio.play(s);
  }

  private say(keys: string | string[], gap?: number): Promise<void> {
    if (this.onBreak) return Promise.resolve();
    return this.voice.say(keys, { gap });
  }

  private tick(): void {
    this.embed?.sync();
    if (document.hidden || this.onBreak || (this.screen !== 'hub' && this.screen !== 'abc')) return;
    this.store.data.playSeconds++;
    this.sessionSeconds++;
    if (this.store.data.playSeconds % 15 === 0) this.store.save();
    const limit = this.store.data.settings.playtimeMinutes * 60;
    if (limit > 0 && this.sessionSeconds >= limit && !this.parent.open) this.showBreak();
  }

  private renderPill(): void {
    const o = this.offline;
    clear(this.pill);
    let cls = '';
    let label = '';
    if (!o.online) {
      cls = o.state === 'ready' ? 'good' : 'warn';
      label = o.state === 'ready' ? tx('playingOffline') : tx('noConnection');
    } else if (o.state === 'installing') {
      cls = 'busy';
      label = `${tx('offlineDownloading')} ${o.progress.total ? Math.round((o.progress.done / o.progress.total) * 100) : 0}%`;
    } else if (o.state === 'ready') {
      cls = 'ready';
      label = tx('offlineReady');
    } else {
      cls = 'hidden';
    }
    this.pill.className = `lew-pill ${cls}`;
    this.pill.setAttribute('data-state', `${o.state}${o.online ? '' : '-offline'}`);
    this.pill.append(h('span', { class: 'dot' }), h('span', { class: 'label' }, label));
    const bootTxt = this.layer.querySelector('.boot-status .txt');
    const bar = this.layer.querySelector<HTMLElement>('.boot-status .bar i');
    if (bootTxt) {
      bootTxt.textContent =
        o.state === 'ready' ? tx('offlineReady')
          : o.state === 'installing' ? label
            : o.state === 'dev' ? tx('offlineDev')
              : o.state === 'error' ? tx('offlineError')
                : o.state === 'unsupported' ? tx('offlineUnsupported') : tx('preparing');
      if (bar) bar.style.width = o.state === 'ready' ? '100%' : o.progress.total ? `${Math.round((o.progress.done / o.progress.total) * 100)}%` : '8%';
    }
  }

  // ------------------------------------------------------------------ buddy picker

  private showBuddyPicker(first: boolean): void {
    this.screen = first ? 'buddy' : this.screen;
    this.setInteractive(false);
    const wrap = h('div', { class: 'lew-screen buddy', 'data-screen': 'buddy' });
    const cards = HERO_ORDER.map((id) => {
      const d = HEROES[id];
      const img = this.portraits[id] ? h('img', { src: this.portraits[id]!, alt: '', draggable: 'false' }) : h('div', { class: 'ph', style: `background:${d.card}` });
      const card = h('button', { class: `buddy-card ${this.store.data.buddy === id ? 'selected' : ''}`, 'aria-label': t(d.nameKey), 'data-testid': `buddy-${id}` }, img, h('span', { class: 'name' }, t(d.nameKey)));
      card.style.background = d.card;
      card.addEventListener('click', () => {
        this.sfx('chime');
        this.store.data.buddy = id;
        this.store.save();
        this.hub?.setBuddy(id);
        this.abc?.setBuddy(id);
        this.hub?.cheerBuddy();
        wrap.remove();
        this.setInteractive(true);
        if (first) this.toHub(true);
        else this.hubHud();
      });
      return card;
    });
    wrap.append(h('div', { class: 'buddy-row' }, ...cards));
    if (!first) {
      const close = h('button', { class: 'icon-btn close', 'aria-label': tx('close') }, icon('close'));
      close.addEventListener('click', () => {
        wrap.remove();
        this.setInteractive(true);
      });
      wrap.append(close);
    }
    clear(this.layer);
    this.layer.append(wrap);
    void this.say('pick_buddy');
  }

  // ------------------------------------------------------------------ hub

  private toHub(greet: boolean): void {
    this.screen = 'hub';
    this.voice.stop();
    clear(this.layer);
    if (this.abc) this.abc.enabled = false;
    if (this.hub) {
      this.hub.enabled = true;
      this.hub.reset();
    }
    this.store.data.worldVisits.hub = (this.store.data.worldVisits.hub ?? 0) + 1;
    this.store.save();
    this.audio.playMusic('world');
    this.hubHud();
    if (greet) void this.say('welcome');
    else void this.say('back_home');
  }

  private hubHud(): void {
    clear(this.hudEl);
    const parentBtn = this.parentButton();
    const stickers = h('button', { class: 'icon-btn big-round sticker', 'aria-label': 'Stickers', 'data-testid': 'stickers' }, icon('star'), h('b', {}, String(this.store.data.lettersFound.length)));
    stickers.addEventListener('click', () => {
      this.sfx('button');
      this.stickerBook();
    });
    const buddyImg = this.portraits[this.store.data.buddy];
    const buddy = h('button', { class: 'icon-btn big-round buddy-btn', 'aria-label': 'Friends', 'data-testid': 'buddy-switch' }, buddyImg ? h('img', { src: buddyImg, alt: '' }) : icon('paw'));
    buddy.addEventListener('click', () => {
      this.sfx('button');
      this.showBuddyPicker(false);
    });
    this.hudEl.append(
      h('div', { class: 'hud-top' }, h('div', { class: 'hud-left' }, parentBtn), h('div', { class: 'hud-right' }, stickers, buddy)),
    );
  }

  private parentButton(): HTMLElement {
    // Small and tucked away: grown-ups find it, toddlers rarely do (and the gate stops them).
    const b = h('button', { class: 'parent-btn', 'aria-label': tx('grownUps'), 'data-testid': 'parent' }, icon('settings'), h('span', {}, tx('grownUps')));
    b.addEventListener('click', () => {
      this.sfx('button');
      this.voice.stop();
      this.setInteractive(false);
      this.parent.gate();
    });
    return b;
  }

  private setInteractive(on: boolean): void {
    if (this.hub) this.hub.enabled = on && this.screen === 'hub';
    if (this.abc) this.abc.enabled = on && this.screen === 'abc';
  }

  private async pickWorld(id: WorldId | 'buddy'): Promise<void> {
    if (this.screen !== 'hub') return;
    if (id === 'buddy') {
      this.sfx('boing');
      return;
    }
    const w = worldDef(id);
    this.sfx('whoosh');
    if (w.status === 'soon') {
      void this.say('coming_soon');
      return;
    }
    this.screen = 'leaving';
    this.setInteractive(false);
    clear(this.hudEl);
    this.store.data.worldVisits[id] = (this.store.data.worldVisits[id] ?? 0) + 1;
    this.store.save();
    if (id === 'rescue') {
      void this.say('rescue_go');
      await this.hub?.flyTo(id);
      await this.store.flush();
      this.transition(true);
      const q = new URLSearchParams(location.search);
      q.set('world', 'rescue');
      setTimeout(() => location.assign(`./?${q.toString()}`), 450);
      return;
    }
    await this.hub?.flyTo(id);
    this.transition(true);
    await new Promise((r) => setTimeout(r, 350));
    this.enterAbc();
  }

  private transition(on: boolean): void {
    let t = this.ui.querySelector<HTMLElement>('.lew-wipe');
    if (!t) {
      t = h('div', { class: 'lew-wipe' }, h('span', { class: 'puff p1' }), h('span', { class: 'puff p2' }), h('span', { class: 'puff p3' }));
      this.ui.append(t);
    }
    t.classList.toggle('on', on);
  }

  // ------------------------------------------------------------------ ABC world

  private enterAbc(): void {
    const first = !this.abc && (this.store.data.worldVisits.abc ?? 0) <= 1;
    if (!this.abc) {
      this.abc = new AbcWorld(this.host, {
        say: (k, g) => this.say(k, g),
        sfx: (s) => this.sfx(s),
        praise: () => this.say(PRAISE_KEYS[this.praiseIdx++ % PRAISE_KEYS.length]),
        letterFound: (l) => this.letterFound(l),
        isFound: (l) => this.store.data.lettersFound.includes(l),
        correct: (l) => {
          this.store.data.mastery[l] = (this.store.data.mastery[l] ?? 0) + 1;
          this.store.save();
        },
        roundsDone: (g) => this.store.data.games[g].rounds,
        mastery: () => this.store.data.mastery,
        roundDone: (g, s) => this.roundDone(g, s),
        showLetterCard: (l) => this.letterCard(l),
        onModeChange: (m) => this.abcHud(m),
      }, this.store.data.buddy);
      this.voice.preload(['abc_intro', 'abc_menu', 'garden_intro', 'hunt_intro', 'feed_intro', 'hunt_prompt', 'feed_prompt', 'try_again', ...PRAISE_KEYS]);
    }
    this.screen = 'abc';
    this.abc.enabled = true;
    if (this.hub) this.hub.enabled = false;
    this.audio.playMusic('abc');
    setTimeout(() => this.transition(false), 250);
    void this.abc.enter(first);
  }

  private abcHud(mode: AbcMode): void {
    if (this.screen !== 'abc') return;
    clear(this.hudEl);
    clear(this.layer);
    const home = h('button', { class: 'icon-btn big-round home', 'aria-label': 'Home', 'data-testid': 'home' }, icon('home'));
    home.addEventListener('click', () => {
      this.sfx('button');
      this.leaveAbc();
    });
    const ear = h('button', { class: 'icon-btn big-round ear', 'aria-label': 'Say it again', 'data-testid': 'repeat' }, icon('sound'));
    ear.addEventListener('click', () => {
      this.sfx('button');
      this.abc?.repeatPrompt();
    });
    const left = h('div', { class: 'hud-left' }, home);
    if (mode !== 'menu') {
      const back = h('button', { class: 'icon-btn big-round back', 'aria-label': 'Games', 'data-testid': 'games' }, icon('left'));
      back.addEventListener('click', () => {
        this.sfx('button');
        this.voice.stop();
        this.abc?.setMode('menu');
        void this.say('choose_game');
      });
      left.append(back);
    }
    const stars = h('div', { class: 'star-pill', 'data-testid': 'stars' }, icon('star'), String(this.store.data.stars));
    this.hudEl.append(h('div', { class: 'hud-top' }, left, h('div', { class: 'hud-right' }, stars, ear, this.parentButton())));
    if (mode === 'menu') {
      const games: [GameId, (c: CanvasRenderingContext2D, s: number) => void, string][] = [
        ['garden', paintGarden, '#FF5D73'],
        ['hunt', paintHunt, '#3A86FF'],
        ['picnic', paintPicnic, '#2EC27E'],
      ];
      const dock = h('div', { class: 'game-dock' }, ...games.map(([id, paint, colour]) => {
        const b = h('button', { class: 'game-card', style: `--c:${colour}`, 'aria-label': tx(id), 'data-testid': `game-${id}` }, canvasArt(paint, 180));
        const rec = this.store.data.games[id];
        if (rec.rounds > 0 || (id === 'garden' && this.store.data.lettersFound.length)) {
          b.append(h('span', { class: 'mini-stars' }, icon('star'), String(id === 'garden' ? this.store.data.lettersFound.length : rec.stars)));
        }
        b.addEventListener('click', () => {
          this.sfx('whoosh');
          void this.abc?.startGame(id);
        });
        return b;
      }));
      this.layer.append(dock);
    }
  }

  private leaveAbc(): void {
    this.voice.stop();
    this.transition(true);
    setTimeout(() => {
      if (this.abc) {
        this.abc.enabled = false;
        this.abc.setMode('menu');
      }
      this.toHub(false);
      setTimeout(() => this.transition(false), 200);
    }, 380);
  }

  private letterFound(l: string): boolean {
    const p = this.store.data;
    if (p.lettersFound.includes(l)) return false;
    p.lettersFound.push(l);
    this.checkBadges();
    this.store.save();
    if (p.lettersFound.length === 26) {
      setTimeout(() => void this.say('all_letters'), 2600);
    }
    return true;
  }

  private checkBadges(): void {
    const fresh = awardBadges(this.store.data);
    if (fresh.length) {
      setTimeout(() => {
        this.sfx('badge');
        this.toast(fresh.map((b) => badgeName(b)).join(' · '), 'medal');
      }, 1200);
    }
  }

  private toast(text: string, ic: 'medal' | 'star' = 'star'): void {
    clear(this.toastEl);
    this.toastEl.append(icon(ic), h('span', {}, text));
    this.toastEl.classList.remove('hidden');
    this.toastEl.classList.remove('pop');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('pop');
    window.setTimeout(() => this.toastEl.classList.add('hidden'), 3200);
  }

  private letterCard(l: string): void {
    const info = letterInfo(l);
    this.layer.querySelector('.letter-card')?.remove();
    const card = h('button', { class: 'letter-card', style: `--c:${info.colour}`, 'data-testid': 'letter-card', 'aria-label': `${info.upper} ${info.lower} ${info.word}` },
      h('div', { class: 'glyphs' }, h('span', { class: 'up' }, info.upper), h('span', { class: 'lo' }, info.lower)),
      pictureCanvas(info.word, 220),
    );
    card.addEventListener('click', () => {
      this.sfx('pop');
      void this.say(voiceKeys.word(l));
    });
    this.layer.append(card);
    window.clearTimeout(this.cardTimer);
    this.cardTimer = window.setTimeout(() => card.classList.add('out'), 4200);
    window.setTimeout(() => {
      if (card.classList.contains('out')) card.remove();
    }, 4700);
  }

  private roundDone(game: GameId, stars: number): void {
    const p = this.store.data;
    p.games[game].rounds++;
    p.games[game].stars += stars;
    p.stars += stars;
    this.store.save();
    this.checkBadges();
    const wrap = h('div', { class: 'lew-screen complete', 'data-screen': 'complete', 'data-testid': 'round-complete' });
    const row = h('div', { class: 'big-stars' }, ...[0, 1, 2].map((i) => {
      const s = h('span', { class: `bs ${i < stars ? 'on' : ''}` }, icon('star'));
      s.style.setProperty('--d', `${0.3 + i * 0.35}s`);
      return s;
    }));
    const again = h('button', { class: 'btn green big', 'aria-label': 'Play again', 'data-testid': 'again' }, icon('replay'));
    again.addEventListener('click', () => {
      this.sfx('button');
      wrap.remove();
      void this.abc?.startGame(game);
    });
    const menu = h('button', { class: 'btn primary big', 'aria-label': 'Games', 'data-testid': 'more-games' }, icon('star'), icon('play'));
    menu.addEventListener('click', () => {
      this.sfx('button');
      wrap.remove();
      this.abc?.setMode('menu');
      void this.say('choose_game');
    });
    wrap.append(row, h('div', { class: 'menu-row' }, again, menu));
    setTimeout(() => {
      this.layer.append(wrap);
      [0, 1, 2].forEach((i) => i < stars && setTimeout(() => this.sfx('star'), 300 + i * 350));
      void this.say('round_done');
      const s = this.hudEl.querySelector('[data-testid="stars"]');
      if (s) s.lastChild!.textContent = String(p.stars);
    }, 900);
  }

  // ------------------------------------------------------------------ sticker book & break

  private stickerBook(): void {
    this.setInteractive(false);
    const p = this.store.data;
    const grid = h('div', { class: 'sticker-grid' }, ...LETTERS.map((l) => {
      const found = p.lettersFound.includes(l.upper);
      const cell = h('button', { class: `sticker ${found ? 'found' : ''}`, style: `--c:${l.colour}`, 'data-testid': `sticker-${l.upper}`, 'aria-label': found ? `${l.upper} ${l.word}` : '?' },
        found ? pictureCanvas(l.word, 120) : h('span', { class: 'q' }, '?'),
        h('span', { class: 'gl' }, found ? `${l.upper}${l.lower}` : l.upper),
      );
      cell.addEventListener('click', () => {
        if (found) {
          this.sfx('pop');
          void this.say(voiceKeys.phonic(l.upper));
        } else {
          this.sfx('soft');
          void this.say(voiceKeys.name(l.upper));
        }
      });
      return cell;
    }));
    const badges = h('div', { class: 'badge-shelf' }, ...BADGES.map((b) => h('span', { class: `shelf-badge ${p.badges.includes(b.id) ? 'on' : ''}`, title: badgeName(b.id) }, icon(p.badges.includes(b.id) ? 'medal' : 'lock'))));
    const close = h('button', { class: 'icon-btn close', 'aria-label': tx('close'), 'data-testid': 'stickers-close' }, icon('close'));
    const wrap = h('div', { class: 'lew-screen book', 'data-screen': 'stickers' }, h('div', { class: 'book-panel' }, close, h('div', { class: 'book-head' }, icon('star'), h('b', {}, `${p.lettersFound.length} / 26`)), grid, badges));
    close.addEventListener('click', () => {
      this.sfx('button');
      wrap.remove();
      this.setInteractive(true);
    });
    this.layer.append(wrap);
  }

  private showBreak(): void {
    this.onBreak = false;
    void this.voice.say('break_time');
    this.onBreak = true;
    this.setInteractive(false);
    this.audio.playMusic(null);
    const cont = h('button', { class: 'btn small', 'data-testid': 'break-continue' }, icon('lock'), tx('breakContinue'));
    const wrap = h('div', { class: 'lew-screen break', 'data-screen': 'break', 'data-testid': 'break' },
      h('div', { class: 'moon' }, h('span', { class: 'z z1' }, 'z'), h('span', { class: 'z z2' }, 'z'), h('span', { class: 'z z3' }, 'Z')),
      this.portraits[this.store.data.buddy] ? h('img', { class: 'sleepy', src: this.portraits[this.store.data.buddy]!, alt: '' }) : null,
      h('h2', {}, tx('breakTitle')),
      cont,
    );
    cont.addEventListener('click', () => {
      this.parent.gate(() => {
        this.onBreak = false;
        this.sessionSeconds = 0;
        wrap.remove();
        this.setInteractive(true);
        this.audio.playMusic(this.screen === 'abc' ? 'abc' : 'world');
      });
    });
    this.ui.append(wrap);
  }

  // ------------------------------------------------------------------ embedding (AmNad and other host apps)

  private startEmbed(): void {
    let inFrame = false;
    try {
      inFrame = window.self !== window.top;
    } catch {
      inFrame = true;
    }
    const cfg = embedConfig(location.search, inFrame, document.referrer);
    if (!cfg.enabled) return;
    this.embed = new EmbedBridge(cfg, {
      snapshot: () => {
        const d = this.store.data;
        return {
          screen: this.screen,
          language: d.settings.language,
          stars: d.stars,
          lettersFound: d.lettersFound.length,
          rounds: Object.values(d.games).reduce((a, g) => a + g.rounds, 0),
          playMinutes: Math.floor(d.playSeconds / 60),
        };
      },
      setLanguage: (lang) => {
        this.store.data.settings.language = lang;
        this.store.save();
        this.applySettings();
        if (this.screen === 'boot') this.retitleBoot();
      },
      setMuted: (muted) => {
        this.hostMuted = muted;
        if (muted) this.voice.stop();
        this.applySettings();
      },
    });
    this.embed.ready();
  }

  // ------------------------------------------------------------------ tests

  private exposeTestHooks(): void {
    const params = new URLSearchParams(location.search);
    if (!params.has('test') && !import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__LEW__ = {
      state: () => ({
        screen: this.screen,
        abc: this.abc?.debug() ?? null,
        abcMoving: this.abc?.cameraMoving ?? false,
        progress: this.store.data,
        backend: this.store.backend,
        offline: { state: this.offline.state, online: this.offline.online, version: this.offline.version, progress: this.offline.progress },
        voice: { lastKeys: this.voice.lastKeys, speaking: this.voice.speaking, ...this.voice.stats },
        quality: this.host.quality,
        onBreak: this.onBreak,
        embed: this.embed ? { active: this.embed.active, host: this.embed.config.hostOrigin } : null,
      }),
      hubPoint: (id: WorldId | 'buddy') => this.hub?.screenPoint(id) ?? null,
      integrity: () => this.offline.checkIntegrity(),
      flush: () => this.store.flush(),
      forceBreak: () => this.showBreak(),
    };
  }
}
