import '@fontsource/titan-one/latin-400.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import './ui/styles.css';
import './explorers/ui/explorers.css';
import { App } from './core/App';
import { EngineHost } from './engine/EngineHost';
import { ExplorersApp } from './explorers/ExplorersApp';
import { t } from './localization/i18n';
import { preloadModels } from './characters/blenderRig';

const root = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

if (!EngineHost.isSupported()) {
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'overlay';
  el.innerHTML = `<div><h2>${t('error.webgl')}</h2></div>`;
  root.append(el);
} else {
  // Blender-made characters: fetch them first (cached offline); never block for long.
  void Promise.race([preloadModels(), new Promise((r) => setTimeout(r, 8000))]).then(start);
}

function start(): void {
  try {
    // Rescue Heroes City is the original Sheriff Labrador platformer.
    if (params.get('world') === 'rescue') {
      document.title = 'Rescue Heroes City';
      new App(root);
      // Keep offline caching alive when the child starts here.
      if ('serviceWorker' in navigator && (import.meta.env.PROD || params.has('sw'))) {
        void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined);
      }
    } else {
      new ExplorersApp(root);
    }
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="overlay"><div><h2>${t('error.webgl')}</h2></div></div>`;
  }
}
