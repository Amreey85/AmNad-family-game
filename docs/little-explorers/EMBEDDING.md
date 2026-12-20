# Adding Little Explorers World to AmNad

**Recommendation:** embed the built game as-is (an `<iframe>` on web, a WebView in a native shell). It is a self-contained offline PWA, so AmNad does not need to bundle Babylon.js or the game code. Host it on its own path or subdomain, for example `https://amnad.app/kids/`, so its service worker and saved progress stay separate from the rest of AmNad.

## 1. Build and host

```bash
npm ci
npm run build          # output in dist/ (about 7.5 MB, 246 files, incl. 3D models and 216 voice clips)
```

Upload `dist/` to any static host. Everything (fonts, models, audio) is local; the game makes no calls to outside servers.

## 2. Embed

```html
<iframe
  src="https://amnad.app/kids/?embed=1&host=https://amnad.app"
  allow="autoplay; fullscreen"
  style="border:0; width:100%; height:100%;"
  title="Little Explorers World"></iframe>
```

| Parameter | Meaning |
|---|---|
| `embed=1` | Turns on embed mode. It is also on automatically inside any iframe (`embed=0` turns it off). |
| `host=<origin>` | The only origin the game will talk to. If omitted, the embedding page's origin (from the referrer) is used. With neither, the game stays silent. It never posts to `*`. |
| `quality=low\|high` | Optional: force rendering quality (default: automatic). |

Native shells: Capacitor's `capacitor://localhost` and `app://` origins are accepted as `host`.

## 3. Messages

Game to AmNad (`window.parent.postMessage`, origin-locked):

| `type` | When | Fields |
|---|---|---|
| `lew:ready` | Once, after the start screen loads | `protocol` (1), `screen`, `language`, `stars`, `lettersFound`, `rounds`, `playMinutes` |
| `lew:state` | When any field changes (checked each second), and after every command | same fields |

AmNad to game (only accepted from the `host` origin and the parent window):

| `type` | Fields | Effect |
|---|---|---|
| `lew:set-language` | `language: 'en' \| 'ms'` | Switches narration and text; saved |
| `lew:set-muted` | `muted: boolean` | Mutes all sound while AmNad needs quiet (not saved) |
| `lew:get-state` | none | Replies with `lew:state` |

Anything else is ignored. The game never sends names or identifiers: only counts.

```js
const frame = document.querySelector('iframe');
window.addEventListener('message', (e) => {
  if (e.origin !== 'https://amnad.app') return; // the game's origin
  if (e.data?.type === 'lew:state') console.log('Stars:', e.data.stars);
});
frame.contentWindow.postMessage({ type: 'lew:set-language', language: 'ms' }, 'https://amnad.app');
```

## 4. Child-safety notes

- No ads, purchases, chat or outside links. The only navigation is between the game's own worlds.
- Progress stays on the device (IndexedDB). AmNad receives counts only.
- The parent area (settings, reset, language, playtime) stays behind the game's own parental gate.

## 5. 3D characters as files

The six characters were modelled in Blender (headless, `tools/blender/cast.py`) and are also exported as `.glb` (vertex-coloured, about 17k to 23k triangles each) for reuse in AmNad's own screens:
`biscuit.glb`, `pepper.glb`, `poppy.glb`, `hoot.glb`, `bunbun.glb`, `dottie.glb`.

Regenerate: `pip install bpy && python3 tools/blender/cast.py` (GLBs land in `build/blender-out/glb/`, game models in `public/models/`).

## 6. Screen sizes

Tablet-first, and tested on iPhone 13 (portrait and landscape), iPad (portrait and landscape) and Galaxy Tab S4 landscape: `npm run build && npx vite preview --port 4176 & npm run shots:devices`. On upright screens the 3D camera keeps the 4:3 landscape width in view, so no world landmarks fall off the sides.
