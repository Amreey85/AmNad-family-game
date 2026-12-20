# Little Explorers World: Design Pack (Phase 1)

**Bottom line.** Phase 1 ships a working, offline-first 3D game shell with an animated world map, a fully playable ABC Adventure (three mini-games, recorded narration, rewards, saved progress) and the original Sheriff Labrador platformer re-homed as *Rescue Heroes City*. Six further worlds are visible on the map and respond with a friendly "still being built" message. Everything below is either built (✅), decided but not built (🟡), or a recommendation (➡️).

---

## 1. Technical architecture

| Layer | Choice | Why |
|---|---|---|
| Rendering | **Babylon.js 8** (WebGL2, WebGPU-ready), deep imports | Already proven in the Stage 1 build; strong mobile performance; WebGPU path without rewrite. |
| Language / build | TypeScript (strict) + Vite 6 | Fast builds, tree-shaking, static output that any host or a wrapper (TWA/Capacitor) can serve. |
| App shell | Plain TS + DOM overlays (no React) | One fewer runtime to cache; UI is small and icon-led. ➡️ Revisit only if parent-area screens grow large. |
| Offline | Hand-written **Service Worker** + **Cache Storage**, build-time `asset-manifest.json` with **SHA-256** per file | Deterministic precache of every file; verifiable integrity; no third-party SW runtime. |
| Progress | **IndexedDB** (`little-explorers/kv`), localStorage fallback, sanitised on load | Survives restarts; never leaves the device. |
| Audio | Web Audio: procedural music/SFX + **bundled narration clips** (MP3, 64 kbps mono) | Natural voice offline; device TTS only as fallback. |

**Module map (`src/explorers/`)**

```
ExplorersApp.ts        shell: boot → buddy → map → worlds; HUD, stickers, break reminder, test hooks
hub/                   HubScene (3D island map), landmarks (one per world)
abc/                   AbcWorld (3D meadow + 3 games), letters (curriculum & adaptive rounds), pictures (26 illustrations)
audio/                 VoiceBank (clip player, chaining, ducking, fallback), lines (EN/BM scripts)
store/                 progress model + sanitiser + badges (pure, unit-tested), ProgressStore (IndexedDB)
offline/               OfflineManager (SW registration, install progress, online state, integrity check, repair)
worlds/                registry (8 worlds), kit (prop builders), stage (lights/look/shadows)
ui/                    ParentArea (gate + panel), Pointer (tap vs drag), art (button illustrations), text (EN/BM UI)
build/assetManifest.ts Vite plugin: hashes every dist file into asset-manifest.json
public/sw.js           precache, progress broadcast, cache-first fetch, versioned cleanup
```

Engine, characters (`src/characters`), animation (`src/animations/RigAnimator`), particles and audio synthesis are **shared** with Rescue Heroes City, so improvements land in both.

**Routing.** `/` → Little Explorers World. `/?world=rescue` → Rescue Heroes City (original platformer, now with a Home button back to the map). Same bundle, same cache.

**Adding a world** = one `WORLDS` entry + one landmark + one scene class implementing `enter()`, `render()`, `dispose()`. No rebuild of existing worlds.

## 2. Visual direction and art bible

- **Look:** "premium vinyl toy". Rounded primitives, glossy character material with fresnel rim light, warm key light + cool sky fill, ACES-style neutral tone-mapping, soft vignette, aerial haze. Vertex-coloured, merged meshes keep draw calls low on tablets.
- **Palette:** sky `#8FD3FF`, grass `#7AD86F`/`#62C766`, sand `#EED08A`; accents coral `#FF5D73`, sun `#FFD23F`, sky-blue `#3A86FF`, leaf `#2EC27E`, violet `#9B5DE5`; ink `#2A1E3B` for outlines and text strokes (never pure black).
- **Typography:** Titan One (display, letters), Baloo 2 (UI). Both bundled locally via @fontsource; no Google Fonts at runtime.
- **Motion rules:** nothing static. Idle breathing, blinks and fidgets on every character; landmarks bob or spin; clouds drift; camera breathes. Celebrations use squash-and-stretch hops, confetti and star bursts. `prefers-reduced-motion` is honoured in UI.
- **Child UI rules:** targets ≥ 64 px (most 90–200 px); icons, pictures and voice instead of words; one primary action per screen; grown-up controls small and gated.
- **World identity:** each world has its own landmark, colour, music and residents (see §4).

## 3. Original character bible

All characters are original. Reference material from Cocobi, Labrador and Super Rescue Team informed quality and energy only; no designs, names, voices, music or logos are reproduced.

| Character | Role | Look | Personality | Voice / sound |
|---|---|---|---|---|
| **Sheriff Biscuit** | Buddy (selectable) | Honey dog, cowboy hat, red scarf | Brave and kind | Warm, encouraging |
| **Officer Pepper** | Buddy (selectable) | Grey dog, green cap | Quick and clever | Bright, playful |
| **Cadet Poppy** | Buddy (selectable) | White pup, pink ears, beret | Cheerful helper | Sing-song, giggly |
| **Professor Hoot** | ABC Adventure teacher | Brown owl, mortarboard, round glasses | Patient, curious, loves letters | Narrator (Luna voice), "hoot hoot" |
| **Bun-Bun** | Picnic host (ABC) | White bunny, flower behind ear | Hungry, grateful, gentle | "Yum yum!", munch |
| **Dottie Duck** | Pond friend (ABC) | Yellow duck, green cap | Friendly, splashy | "Quack quack!" |
| **Kitty & Mama Cat** | Rescue Heroes City | Orange kitten, cream mother cat | Rescued friend, thankful parent | Meows |

Every character has idle, walk, run, hop, wave, interact and celebrate animations, blinking eyes, springy ears/tails and a tap reaction. ➡️ Phase 3: facial expression set (happy/surprised/curious/excited), outfit customisation, lip-sync visemes.

## 4. Game-world structure

| # | World | Status | Landmark | Learning focus | Residents (planned) |
|---|---|---|---|---|---|
| 1 | ABC Adventure | ✅ Playable | Giant ABC blocks | Letters, phonics, vocabulary, listening | Hoot, Bun-Bun, Dottie |
| 2 | Number Kingdom | 🟡 On map | Purple castle | Counting 1–20, shapes, colours, sorting | King Count (owl), Twin Bears |
| 3 | Animal Safari | 🟡 On map | Acacia + giraffe | Animals, sounds, habitats | Gigi Giraffe |
| 4 | Rescue Heroes City | ✅ Playable | Rescue station | Helping, kindness, movement | Biscuit, Pepper, Poppy, Kitty |
| 5 | Ocean Discovery | 🟡 On map | Lighthouse + boat | Sea life, weather | Captain Shelly (turtle) |
| 6 | Little Town | 🟡 On map | Houses + zebra crossing | Community helpers, road safety, life skills | Nurse Nina, Baker Bo |
| 7 | Creative Art Studio | 🟡 On map | Easel + palette | Colouring, drawing, shapes | Pip the Painter |
| 8 | Music and Dance World | 🟡 On map | Stage + drum | Rhythm, singing, movement | Melody Mouse |

**ABC Adventure (built):**
- *Letter Garden* (free exploration): 26 tappable 3D letter blocks; tap → hop, sparkle, phonics clip ("B! buh, buh, ball!"), picture card, sticker + gold star.
- *Balloon Hunt* (listening): "Can you find the letter …" → pop the right balloon. 5 questions per round.
- *Bun-Bun's Picnic* (phonics → vocabulary): drag the picture that starts with the letter into the basket (tap also works). 4 questions per round.
- **Adaptive difficulty:** 2 → 3 → 3 lowercase → 4 mixed-case choices as rounds are completed; targets the least-practised letters; avoids b/d, p/q look-alikes at the easiest level.
- **Never punitive:** wrong answer → gentle wobble, "Hmm, not that one. Let's try together!", the phonics hint, and after two misses the right answer glows. Every round earns ≥ 1 star.

## 5. Development roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 Foundation | Architecture, original cast, visual direction, home/map, offline infrastructure, parent area | ✅ This PR |
| 2 Core worlds | ABC ✅; Number Kingdom, Animal Safari next; Rescue Heroes City Stage 2+ | ➡️ Next: Number Kingdom (counting garden, shape sorter, count-the-ducks) |
| 3 Character & animation | Facial expressions, lip-sync, outfits, more reactions, recorded character voices | 🟡 |
| 4 Learning & rewards | Progression per area, sticker album per world, toy collection, accessories | 🟡 (stickers, stars, badges ✅) |
| 5 Offline validation | Installed-PWA tests on target Android tablet; storage-pressure tests | 🟡 (headless offline restart ✅) |
| 6 Polish | Performance tuning per device tier, transitions, sound design, BM recorded narration | 🟡 |

## 6. Offline asset strategy

1. **Build:** Vite emits hashed assets; `build/assetManifest.ts` lists every file in `dist` with size and SHA-256 → `asset-manifest.json` (Phase 1 package: **124 files, ≈ 3.7 MB**).
2. **Install:** the Service Worker downloads the whole manifest in batches of 8, broadcasting progress to the install screen; partial installs resume on retry.
3. **Activate:** the completed version is recorded in a `lew-meta` cache; older `lew-*` caches are deleted only after a newer one is complete.
4. **Runtime:** same-origin requests are cache-first; navigations fall back to the cached shell; no external CDNs, fonts, APIs or analytics.
5. **Integrity:** the parent area re-hashes every cached file against the manifest and offers *Repair* (re-download) when online.
6. **Indicator:** a small status pill shows *Saving for offline n%*, *Ready to play offline*, or *Playing offline*.
7. **Progress:** IndexedDB, flushed on hide/close; corrupted data is sanitised, never crashes the game.
8. **Verified:** automated test installs, cuts the network, restarts the app, plays ABC and Rescue Heroes City from cache, and confirms progress and recorded narration (see test report).

➡️ Budget guard: keep the full package under ~40 MB through Phase 2 (one recorded-voice set per language ≈ 2 MB; glTF models Draco/Meshopt-compressed; KTX2 textures).

## 7. Tools and assets

| Need | Tool / source | Status |
|---|---|---|
| 3D engine | Babylon.js 8.56 | ✅ |
| Build / test | Vite 6, TypeScript 5.9, Vitest 3, Playwright (Chromium) | ✅ |
| Narration (EN) | ElevenLabs, "Luna – Children's Storyteller", multilingual v2; split with ffmpeg | ✅ 108 clips, 1.7 MB |
| Narration (BM) | ElevenLabs multilingual v2 with a Malaysian-friendly voice, or a local voice artist | ➡️ Needed; device TTS is the interim fallback |
| Fonts | Titan One, Baloo 2 (OFL) via @fontsource | ✅ bundled |
| Characters & props | Procedural (code-built) | ✅ |
| Higher-fidelity models | Blender → glTF 2.0 (Draco/Meshopt), KTX2 textures | ➡️ Phase 3 |
| Music | Procedural Web Audio now; ➡️ commission or licence loopable world themes | 🟡 |
| Android distribution | PWA install now; ➡️ Trusted Web Activity (Bubblewrap) for Play Store / kiosk | 🟡 |
| Target devices for QA | Mid-range Android tablet (e.g. 4 GB RAM, Chrome), older phone, laptop | ➡️ Amry to confirm device |

## 8. Child safety and privacy

No ads, purchases, chat, social, external links, accounts, analytics or data collection. All progress stays on the device. Parent area behind an arithmetic gate. Break reminder (default 20 min) pauses play until a grown-up resumes it. Gentle audio levels; no frightening content. Cultural note: "P is for panda" (replacing pig) for a Malaysian Muslim family context.

## 9. Known limitations (honest status)

- Bahasa Malaysia uses the device's speech voice until recorded BM clips are added.
- Six worlds are placeholders on the map (they speak and wiggle, but have no content yet).
- Characters are procedural "toy" models; no facial expression blend shapes or lip-sync yet.
- Automated tests run in headless Chromium with software rendering; a real-device pass on the family tablet is still required.
