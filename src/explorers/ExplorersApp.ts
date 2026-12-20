/**
 * Little Explorers World application shell. Owns the engine, audio, voice,
 * progress and offline layers, and moves the child between the install
 * screen, buddy picker, world map and worlds. Children navigate by pictures
 * and voice; grown-up controls sit behind the parental gate.
 */
import { AudioManager, type Sfx, type Song } from '../audio/AudioManager';
import { HEROES, HERO_ORDER } from '../characters/heroes';
import type { HeroId, Language } from '../core/types';
import { EngineHost } from '../engine/EngineHost';
import { setLanguage, t } from '../localization/i18n';
import { clear, h, icon } from '../ui/dom';
import { AbcWorld } from './abc/AbcWorld';
import { LETTERS, letterInfo, voiceKeys } from './abc/letters';
import { PRAISE_KEYS } from './audio/lines';
import { VoiceBank } from './audio/VoiceBank';
import { EmbedBridge, embedConfig } from './embed/EmbedBridge';
import { HubScene } from './hub/HubScene';
import { OfflineManager } from './offline/OfflineManager';
import { ProgressStore } from './store/ProgressStore';
import { awardBadges, BADGES, SAFARI_ANIMALS, type GameId } from './store/progress';
import { LaneWorld } from './lane/LaneWorld';
import { TraceGame } from './abc/TraceGame';
import { NumberWorld } from './numbers/NumberWorld';
import { SafariWorld } from './safari/SafariWorld';
import { OceanWorld } from './ocean/OceanWorld';
import { ArtWorld } from './art/ArtWorld';
import { MusicWorld } from './music/MusicWorld';
import { TownWorld } from './town/TownWorld';
import type { WorldHost, WorldScene } from './worlds/BaseWorld';
import { animalCanvas, canvasArt, paintBubbles, paintCount, paintGarden, paintHello, paintHide, paintHunt, paintLane, paintPicnic, paintTrace, paintShapes, paintSounds, paintVet, paintTeeth, paintBake, paintBed, paintSea, paintFish, paintClean, paintColour, paintMix, paintBuild, paintDrums, paintXylo, paintDance, pictureCanvas, type Painter } from './ui/art';
import { ParentArea } from './ui/ParentArea';
import { badgeName, gameName, setUiLanguage, tx, worldName } from './ui/text';
import { worldDef, type WorldId } from './worlds/registry';

/** Worlds that run as 3D scenes inside this app (Letter Lane is reached from ABC Adventure). */
type PlayId = 'abc' | 'numbers' | 'safari' | 'town' | 'lane' | 'ocean' | 'art' | 'music';
type Screen = 'boot' | 'buddy' | 'hub' | 'leaving' | PlayId;
const PLAY_IDS: PlayId[] = ['abc', 'numbers', 'safari', 'town', 'lane', 'ocean', 'art', 'music'];

interface PlayDef {
  song: Song;
  menuLine: string;
  colour: string;
  games: [GameId, Painter, string][];
  preload: string[];
}

const PLAY: Record<PlayId, PlayDef> = {
  abc: {
    song: 'abc',
    menuLine: 'abc_menu',
    colour: '#FF5D73',
    games: [['garden', paintGarden, '#FF5D73'], ['hunt', paintHunt, '#3A86FF'], ['picnic', paintPicnic, '#2EC27E'], ['lane', paintLane, '#FF9F1C'], ['trace', paintTrace, '#9B5DE5']],
    preload: ['abc_intro', 'abc_menu', 'trace_intro', 'trace_big', 'trace_small', 'garden_intro', 'hunt_intro', 'feed_intro', 'hunt_prompt', 'feed_prompt', 'try_again'],
  },
  numbers: {
    song: 'numbers',
    menuLine: 'numbers_menu',
    colour: '#9B5DE5',
    games: [['count', paintCount, '#FF7EB6'], ['shapes', paintShapes, '#FFC233'], ['pop', paintBubbles, '#3A86FF']],
    preload: ['numbers_intro', 'numbers_menu', 'count_intro', 'shapes_intro', 'pop_intro', 'pop_prompt', 'momo_yum', 'try_again', 'num_1', 'num_2', 'num_3', 'num_4', 'num_5'],
  },
  safari: {
    song: 'safari',
    menuLine: 'safari_menu',
    colour: '#FF9F1C',
    games: [['hello', paintHello, '#FF9F1C'], ['sounds', paintSounds, '#2EC27E'], ['hide', paintHide, '#9B5DE5']],
    preload: ['safari_intro', 'safari_menu', 'hello_intro', 'sounds_intro', 'sounds_prompt', 'hide_intro', 'hide_prompt', 'peek_found', 'animal_new', 'try_again'],
  },
  town: {
    song: 'town',
    menuLine: 'town_menu',
    colour: '#2EC27E',
    games: [['vet', paintVet, '#FF5D73'], ['teeth', paintTeeth, '#3A86FF'], ['bake', paintBake, '#FF9F1C'], ['bed', paintBed, '#9B5DE5']],
    preload: ['town_intro', 'town_menu', 'vet_intro', 'vet_better', 'teeth_intro', 'teeth_rinse', 'bake_intro', 'bake_flour', 'bed_intro', 'bed_bath', 'try_again', 'num_1', 'num_2', 'num_3'],
  },
  lane: {
    song: 'lane',
    menuLine: 'lane_prompt',
    colour: '#FF9F1C',
    games: [],
    preload: ['lane_intro', 'lane_hint', 'lane_prompt', 'lane_miss', 'try_again'],
  },
  ocean: {
    song: 'ocean',
    menuLine: 'ocean_menu',
    colour: '#06B6D4',
    games: [['sea', paintSea, '#FF6F5E'], ['fish', paintFish, '#3A86FF'], ['clean', paintClean, '#2EC27E']],
    preload: ['ocean_intro', 'ocean_menu', 'sea_intro', 'fish_intro', 'fish_prompt', 'clean_intro', 'clean_more', 'try_again', 'num_1', 'num_2', 'num_3'],
  },
  art: {
    song: 'art',
    menuLine: 'art_menu',
    colour: '#FF6FB5',
    games: [['colour', paintColour, '#FF6FB5'], ['mix', paintMix, '#FF9F1C'], ['build', paintBuild, '#9B5DE5']],
    preload: ['art_intro', 'art_menu', 'colour_intro', 'mix_intro', 'mix_same', 'build_intro', 'build_find', 'try_again'],
  },
  music: {
    song: 'music',
    menuLine: 'music_menu',
    colour: '#FFC233',
    games: [['drums', paintDrums, '#FF5D73'], ['xylo', paintXylo, '#3A86FF'], ['dance', paintDance, '#9B5DE5']],
    preload: ['music_intro', 'music_menu', 'drums_intro', 'drums_listen', 'drums_turn', 'drums_again', 'xylo_intro', 'dance_intro', 'dance_jump', 'dance_spin', 'dance_wave', 'dance_clap'],
  },
};
const isPlay = (s: string): s is PlayId => (PLAY_IDS as string[]).includes(s);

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
  private worlds: Partial<Record<PlayId, WorldScene>> = {};
  private trace: TraceGame | null = null;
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
      const w = this.active;
      if (w) w.render();
      else this.hub?.render();
      this.host.sampleFps();
    });
    this.portraits = await this.hub.portraits();
    this.voice.onSpeaking = (on) => {
      const w = this.active;
      if (w) w.speaking = on;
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
        h('div', { class: 'boot-rainbow', 'aria-hidden': 'true' }, ...['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'].map((c, i) => h('i', { style: `--c:${c};--i:${i}` }))),
        h('div', { class: 'boot-sparkles', 'aria-hidden': 'true' }, ...Array.from({ length: 14 }, (_, i) => h('i', { style: `--x:${(i * 37) % 100}%;--y:${(i * 53) % 90}%;--i:${i}` }))),
        // A parade of bubbles, one per world, floating up around the title.
        h('div', { class: 'boot-parade', 'aria-hidden': 'true' }, ...([paintGarden, paintCount, paintHello, paintFish, paintBake, paintColour, paintDrums, paintDance] as Painter[]).map((p, i) =>
          h('span', { class: 'bubble', style: `--i:${i};--x:${6 + i * 12.4}%` }, canvasArt(p, 120)))),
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
      void this.playSting().then(() => {
        if (this.firstBuddy) this.showBuddyPicker(true);
        else this.toHub(true);
      });
    });
    scr.querySelector('.boot-status')?.before(play);
    scr.querySelector('.boot-status')?.before(this.languagePicker());
    this.firstBuddy = this.store.data.worldVisits.hub === undefined;
    this.renderPill();
  }

  /**
   * Four-second opening sting (rendered with Remotion, see tools/remotion-sting)
   * between Play and the buddy picker / map. Silent, tap anywhere to skip,
   * skipped for reduced motion and automated tests, cached by the service worker.
   */
  private playSting(): Promise<void> {
    const params = new URLSearchParams(location.search);
    if (params.has('test') || params.has('nosting') || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    return new Promise((resolve) => {
      const video = h('video', { class: 'sting-video', muted: '', playsinline: '', autoplay: '', preload: 'auto', 'aria-hidden': 'true' }) as HTMLVideoElement;
      video.muted = true;
      video.playsInline = true;
      video.src = './intro/sting.mp4';
      const wrap = h('div', { class: 'sting', 'data-testid': 'sting', role: 'presentation' }, video);
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        window.clearTimeout(guard);
        wrap.classList.add('out');
        window.setTimeout(() => wrap.remove(), 300);
        resolve();
      };
      // Never hold a child on a stalled video: give up after 6 s, or straight away on an error.
      const guard = window.setTimeout(finish, 6000);
      video.addEventListener('ended', finish);
      video.addEventListener('error', finish);
      wrap.addEventListener('pointerdown', finish);
      this.layer.append(wrap);
      void video.play().catch(finish);
    });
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
    if (this.active) this.worldHud(this.active.mode);
  }

  private document(): void {
    document.documentElement.lang = this.store.data.settings.language === 'ms' ? 'ms' : 'en';
    document.title = tx('title');
  }

  private async resetProgress(): Promise<void> {
    await this.store.reset();
    const wasIn = isPlay(this.screen);
    Object.values(this.worlds).forEach((w) => w?.dispose());
    this.worlds = {};
    if (wasIn) this.toHub(false);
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
    if (document.hidden || this.onBreak || (this.screen !== 'hub' && !isPlay(this.screen))) return;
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
        Object.values(this.worlds).forEach((w) => w?.setBuddy(id));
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
    Object.values(this.worlds).forEach((w) => w && (w.enabled = false));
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
    for (const id of PLAY_IDS) {
      const w = this.worlds[id];
      if (w) w.enabled = on && this.screen === id && !this.trace;
    }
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
    this.worldCard(id);
  }

  /** Short world descriptions shown (and spoken) on the intro card. */
  private static readonly DESC: Record<WorldId, { en: string; ms: string }> = {
    abc: { en: 'Find letters, pop balloons and learn to write.', ms: 'Cari huruf, pecahkan belon dan belajar menulis.' },
    numbers: { en: 'Count, sort shapes and pop number bubbles.', ms: 'Kira, susun bentuk dan pecahkan buih nombor.' },
    safari: { en: 'Meet the animals and hear their sounds.', ms: 'Berkenalan dengan haiwan dan dengar bunyi mereka.' },
    rescue: { en: 'Run, jump and rescue the kittens.', ms: 'Lari, lompat dan selamatkan anak kucing.' },
    ocean: { en: 'Meet sea friends, find fish and clean the beach.', ms: 'Jumpa kawan laut, cari ikan dan bersihkan pantai.' },
    town: { en: 'Be a pet doctor, brush teeth, bake and get ready for bed.', ms: 'Jadi doktor haiwan, gosok gigi, buat kek dan bersedia tidur.' },
    art: { en: 'Colour pictures, mix paints and build with shapes.', ms: 'Warnakan gambar, campur cat dan bina dengan bentuk.' },
    music: { en: 'Play the drums, the xylophone and dance!', ms: 'Main dram, zilofon dan menari!' },
  };

  /** Animated intro card: what a world is about, spoken aloud, with a big Go button. */
  private worldCard(id: WorldId): void {
    this.closeWorldCard(false);
    const w = worldDef(id);
    const lang = this.store.data.settings.language;
    const play = isPlay(id) ? PLAY[id] : null;
    const tiles: HTMLElement[] = play
      ? play.games.map(([g, painter, c], i) => h('div', { class: 'wc-tile', style: `--c:${c};--i:${i}` }, canvasArt(painter, 150), h('span', {}, gameName(g))))
      : (['biscuit', 'pepper', 'poppy'] as HeroId[]).map((hid, i) => {
          const src = this.portraits[hid];
          return h('div', { class: 'wc-tile', style: `--c:${w.colour};--i:${i}` }, src ? h('img', { src, alt: '' }) : icon('paw'));
        });
    const stars = play ? play.games.reduce((a, [g]) => a + (this.store.data.games[g]?.stars ?? 0), 0) : 0;
    const name = worldName(id);
    // Letters bounce in one by one; words never break mid-word on small screens.
    let li = 0;
    const letters = name.split(' ').map((word) => h('span', { class: 'wd' }, ...[...word].map((ch) => h('span', { class: 'ch', style: `--i:${li++}` }, ch))));
    const go = h('button', { class: 'wc-go', 'data-testid': 'world-go', 'aria-label': tx('tapToPlay') }, icon('play'));
    const close = h('button', { class: 'wc-close', 'data-testid': 'world-card-close', 'aria-label': tx('close') }, icon('close'));
    const card = h('div', { class: 'world-card', style: `--c:${w.colour}`, role: 'dialog', 'aria-label': name, 'data-testid': 'world-card', 'data-world': id },
      h('div', { class: 'wc-rays' }),
      close,
      h('h2', { class: 'wc-name' }, ...letters),
      h('p', { class: 'wc-desc' }, ExplorersApp.DESC[id][lang === 'ms' ? 'ms' : 'en']),
      h('div', { class: 'wc-tiles' }, ...tiles),
      h('div', { class: 'wc-foot' }, stars ? h('span', { class: 'wc-stars' }, icon('star'), String(stars)) : null, go),
    );
    const scrim = h('div', { class: 'world-card-scrim', 'data-testid': 'world-card-scrim' }, card);
    scrim.addEventListener('click', (e) => {
      if (e.target === scrim) this.closeWorldCard(true);
    });
    close.addEventListener('click', () => this.closeWorldCard(true));
    go.addEventListener('click', () => {
      if (this.screen !== 'hub') return;
      this.sfx('button');
      void this.say('lets_go');
      this.closeWorldCard(false);
      void this.goWorld(id);
    });
    this.hudEl.append(scrim);
    this.hub?.focus(id);
    this.voice.stop();
    void this.say(`desc_${id}`);
  }

  private closeWorldCard(sound: boolean): void {
    const old = this.hudEl.querySelector<HTMLElement>('.world-card-scrim');
    if (!old) return;
    if (sound) {
      this.sfx('soft');
      this.voice.stop();
    }
    this.hub?.focus(null);
    old.classList.add('out');
    old.style.pointerEvents = 'none';
    window.setTimeout(() => old.remove(), 260);
  }

  private async goWorld(id: WorldId): Promise<void> {
    if (this.screen !== 'hub') return;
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
    if (isPlay(id)) this.enterWorld(id);
  }

  private transition(on: boolean): void {
    let t = this.ui.querySelector<HTMLElement>('.lew-wipe');
    if (!t) {
      t = h('div', { class: 'lew-wipe' }, h('span', { class: 'puff p1' }), h('span', { class: 'puff p2' }), h('span', { class: 'puff p3' }));
      this.ui.append(t);
    }
    t.classList.toggle('on', on);
  }

  // ------------------------------------------------------------------ worlds

  private get active(): WorldScene | null {
    return isPlay(this.screen) ? this.worlds[this.screen] ?? null : null;
  }

  private worldHost(): WorldHost {
    return {
      say: (k, g) => this.say(k, g),
      sfx: (s) => this.sfx(s),
      praise: () => this.say(PRAISE_KEYS[this.praiseIdx++ % PRAISE_KEYS.length]),
      roundsDone: (g) => this.store.data.games[g].rounds,
      roundDone: (g, s) => this.roundDone(g, s),
      onModeChange: (m) => this.worldHud(m),
      bigNumber: (n, c) => this.bigNumber(n, c),
      animalMet: (id) => this.animalMet(id),
      hasMet: (id) => this.store.data.animalsMet.includes(id),
      effect: (url) => (this.onBreak ? Promise.resolve() : this.voice.playEffect(url)),
      drum: (i) => this.audio.drum(i),
      xylo: (n) => this.audio.xylo(n),
      music: (on) => this.audio.playMusic(on ? (isPlay(this.screen) ? PLAY[this.screen].song : 'world') : null),
    };
  }

  private createWorld(id: PlayId): WorldScene {
    const buddy = this.store.data.buddy;
    if (id === 'numbers') return new NumberWorld(this.host, this.worldHost(), buddy);
    if (id === 'safari') return new SafariWorld(this.host, this.worldHost(), buddy);
    if (id === 'town') return new TownWorld(this.host, this.worldHost(), buddy);
    if (id === 'lane') return new LaneWorld(this.host, this.worldHost(), buddy);
    if (id === 'ocean') return new OceanWorld(this.host, this.worldHost(), buddy);
    if (id === 'art') return new ArtWorld(this.host, this.worldHost(), buddy);
    if (id === 'music') return new MusicWorld(this.host, this.worldHost(), buddy);
    return new AbcWorld(this.host, {
      ...this.worldHost(),
      letterFound: (l) => this.letterFound(l),
      isFound: (l) => this.store.data.lettersFound.includes(l),
      correct: (l) => {
        this.store.data.mastery[l] = (this.store.data.mastery[l] ?? 0) + 1;
        this.store.save();
      },
      mastery: () => this.store.data.mastery,
      showLetterCard: (l) => this.letterCard(l),
      onModeChange: (m) => this.worldHud(m),
    }, buddy);
  }

  /** Enter a playable world (creating its scene on first visit). */
  private enterWorld(id: PlayId): void {
    const visits = this.store.data.worldVisits[id] ?? 0;
    const first = !this.worlds[id] && visits <= 1;
    let w = this.worlds[id];
    if (!w) {
      w = this.createWorld(id);
      this.worlds[id] = w;
      this.voice.preload([...PLAY[id].preload, ...PRAISE_KEYS]);
    }
    this.screen = id;
    this.setInteractive(true);
    if (this.hub) this.hub.enabled = false;
    this.audio.playMusic(PLAY[id].song);
    setTimeout(() => this.transition(false), 250);
    if (id !== 'lane') this.titleCard(id);
    void w.enter(first);
  }

  /** Letter Lane is a game of ABC Adventure that runs in its own scene. */
  private switchWorld(id: PlayId): void {
    this.voice.stop();
    this.closeTrace();
    clear(this.layer);
    clear(this.hudEl);
    this.transition(true);
    const from = this.active;
    if (from) from.enabled = false;
    setTimeout(() => {
      if (id === 'lane') {
        this.store.data.worldVisits.lane = (this.store.data.worldVisits.lane ?? 0) + 1;
        this.store.save();
        this.enterWorld('lane');
        return;
      }
      if (from) from.setMode('menu');
      this.screen = id;
      this.setInteractive(true);
      this.audio.playMusic(PLAY[id].song);
      const w = this.worlds[id];
      if (w) {
        w.setMode('menu');
        this.worldHud('menu');
      } else this.enterWorld(id);
      setTimeout(() => this.transition(false), 200);
      void this.say('choose_game');
    }, 380);
  }

  private backToGames(): void {
    this.voice.stop();
    this.closeTrace();
    if (this.screen === 'lane') return this.switchWorld('abc');
    this.active?.setMode('menu');
    void this.say('choose_game');
  }

  private worldHud(mode: string): void {
    const id = this.screen;
    if (!isPlay(id)) return;
    clear(this.hudEl);
    clear(this.layer);
    const home = h('button', { class: 'icon-btn big-round home', 'aria-label': 'Home', 'data-testid': 'home' }, icon('home'));
    home.addEventListener('click', () => {
      this.sfx('button');
      this.leaveWorld();
    });
    const ear = h('button', { class: 'icon-btn big-round ear', 'aria-label': 'Say it again', 'data-testid': 'repeat' }, icon('sound'));
    ear.addEventListener('click', () => {
      this.sfx('button');
      if (this.trace) this.trace.repeatPrompt();
      else this.active?.repeatPrompt();
    });
    const left = h('div', { class: 'hud-left' }, home);
    if (mode !== 'menu') {
      const back = h('button', { class: 'icon-btn big-round back', 'aria-label': 'Games', 'data-testid': 'games' }, icon('left'));
      back.addEventListener('click', () => {
        this.sfx('button');
        this.backToGames();
      });
      left.append(back);
    }
    const stars = h('div', { class: 'star-pill', 'data-testid': 'stars' }, icon('star'), String(this.store.data.stars));
    this.hudEl.append(h('div', { class: 'hud-top' }, left, h('div', { class: 'hud-right' }, stars, ear, this.parentButton())));
    const games = PLAY[id].games;
    if (mode === 'menu' && games.length) {
      const dock = h('div', { class: `game-dock n${games.length}`, 'data-testid': 'game-dock' }, ...games.map(([gid, paint, colour]) => {
        const b = h('button', { class: 'game-card', style: `--c:${colour}`, 'aria-label': gameName(gid), 'data-testid': `game-${gid}` }, canvasArt(paint, 180));
        const rec = this.store.data.games[gid];
        const count = gid === 'garden' ? this.store.data.lettersFound.length : gid === 'hello' ? this.store.data.animalsMet.length : rec.stars;
        if (count > 0) b.append(h('span', { class: 'mini-stars' }, icon(gid === 'hello' ? 'paw' : 'star'), String(count)));
        b.addEventListener('click', () => {
          this.sfx('whoosh');
          if (gid === 'lane') this.switchWorld('lane');
          else if (gid === 'trace') this.openTrace();
          else void this.active?.startGame(gid);
        });
        return b;
      }));
      this.layer.append(dock);
    }
  }

  private leaveWorld(): void {
    this.voice.stop();
    this.closeTrace();
    this.transition(true);
    setTimeout(() => {
      for (const w of Object.values(this.worlds)) {
        if (!w) continue;
        w.enabled = false;
        w.setMode('menu');
      }
      this.toHub(false);
      setTimeout(() => this.transition(false), 200);
    }, 380);
  }

  // ------------------------------------------------------------------ letter tracing

  /** Letter Tracing runs as a canvas overlay on top of ABC Adventure. */
  private openTrace(): void {
    this.closeTrace();
    const w = this.active;
    if (w) w.enabled = false;
    this.worldHud('trace');
    const game = new TraceGame({
      say: (k, g) => this.say(k, g),
      sfx: (s) => this.sfx(s),
      traced: () => this.store.data.traced,
      letterTraced: (l) => {
        const p = this.store.data;
        if (!p.traced.includes(l)) p.traced.push(l);
        this.letterFound(l);
        this.checkBadges();
        this.store.save();
      },
      finish: (stars) => {
        this.closeTrace();
        this.roundDone('trace', stars);
      },
    });
    this.trace = game;
    this.layer.append(game.el);
    game.start();
  }

  private closeTrace(): void {
    if (!this.trace) return;
    this.trace.close();
    this.trace = null;
    const w = this.active;
    if (w && !this.parent.open && !this.onBreak) w.enabled = true;
  }

  // ------------------------------------------------------------------ motion graphics

  /** Animated world title card: bouncing letters over a turning sunburst. */
  private titleCard(id: PlayId): void {
    if (id === 'lane') return;
    this.ui.querySelector('.world-title')?.remove();
    const name = worldName(id);
    // Letters bounce in one by one; words never break mid-word on small screens.
    let li = 0;
    const letters = name.split(' ').map((word) => h('span', { class: 'wd' }, ...[...word].map((ch) => h('span', { class: 'ch', style: `--i:${li++}` }, ch))));
    const card = h('div', { class: 'world-title', style: `--c:${PLAY[id].colour}`, 'data-testid': 'world-title', 'aria-hidden': 'true' },
      h('div', { class: 'burst' }),
      h('div', { class: 'ribbon' }, ...letters),
    );
    this.ui.append(card);
    window.setTimeout(() => card.classList.add('out'), 2600);
    window.setTimeout(() => card.remove(), 3200);
  }

  /** Big counted number with a ring burst and the same number of dots. */
  private bigNumber(n: number, colour = '#FF7EB6'): void {
    this.ui.querySelectorAll('.big-num').forEach((e) => e.remove());
    const dots = n <= 10 ? h('div', { class: 'dots' }, ...Array.from({ length: n }, (_, i) => h('i', { style: `--i:${i}` }))) : null;
    const el = h('div', { class: 'big-num', style: `--c:${colour}`, 'data-testid': 'big-num', 'aria-hidden': 'true' },
      h('span', { class: 'ring' }),
      h('b', {}, String(n)),
      dots,
    );
    this.ui.append(el);
    window.setTimeout(() => el.remove(), 1300);
  }

  private animalMet(id: string): boolean {
    const p = this.store.data;
    if (p.animalsMet.includes(id) || !SAFARI_ANIMALS.includes(id)) return false;
    p.animalsMet.push(id);
    this.checkBadges();
    this.store.save();
    return true;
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
      if (game === 'trace') this.openTrace();
      else void this.active?.startGame(game);
    });
    const menu = h('button', { class: 'btn primary big', 'aria-label': 'Games', 'data-testid': 'more-games' }, icon('star'), icon('play'));
    menu.addEventListener('click', () => {
      this.sfx('button');
      wrap.remove();
      this.backToGames();
    });
    wrap.append(h('div', { class: 'complete-burst', 'aria-hidden': 'true' }), row, h('div', { class: 'menu-row' }, again, menu));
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
    const animals = h('div', { class: 'animal-shelf', 'data-testid': 'animal-shelf' }, ...SAFARI_ANIMALS.map((id) => {
      const met = p.animalsMet.includes(id);
      const cell = h('button', { class: `sticker animal ${met ? 'found' : ''}`, 'data-testid': `animal-sticker-${id}`, 'aria-label': met ? id : '?' },
        met ? animalCanvas(id, 96) : h('span', { class: 'q' }, '?'));
      cell.addEventListener('click', () => {
        this.sfx(met ? 'pop' : 'soft');
        if (met) void this.say(`animal_${id}`);
      });
      return cell;
    }));
    const badges = h('div', { class: 'badge-shelf' }, ...BADGES.map((b) => h('span', { class: `shelf-badge ${p.badges.includes(b.id) ? 'on' : ''}`, title: badgeName(b.id) }, icon(p.badges.includes(b.id) ? 'medal' : 'lock'))));
    const close = h('button', { class: 'icon-btn close', 'aria-label': tx('close'), 'data-testid': 'stickers-close' }, icon('close'));
    const wrap = h('div', { class: 'lew-screen book', 'data-screen': 'stickers' }, h('div', { class: 'book-panel' }, close, h('div', { class: 'book-head' }, icon('star'), h('b', {}, `${p.lettersFound.length} / 26`)), grid, animals, badges));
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
        this.audio.playMusic(isPlay(this.screen) ? PLAY[this.screen].song : 'world');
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
        abc: this.worlds.abc?.debug() ?? null,
        abcMoving: this.worlds.abc?.cameraMoving ?? false,
        world: this.active?.debug() ?? null,
        trace: this.trace?.debug() ?? null,
        worldMoving: this.active?.cameraMoving ?? false,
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
