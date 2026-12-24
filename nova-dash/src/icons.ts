// One family of rounded line icons, plus the brand mark.
const svg = (d: string, fill = false) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
export const icon = {
  play: svg('<path d="M7 4.6c0-1.3 1.4-2 2.5-1.4l11 6.9c1 .7 1 2.1 0 2.8l-11 6.9C8.4 20.5 7 19.7 7 18.4z"/>', true),
  pause: svg('<rect x="5.5" y="4" width="4.6" height="16" rx="1.8"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.8"/>', true),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  home: svg('<path d="M4 11l8-7 8 7v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM10 20v-5h4v5"/>'),
  again: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4.2h4.2"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16.5 9.5l5 5M21.5 9.5l-5 5"/>'),
  lang: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'),
  ship: svg('<path d="M12 3c3.5 2.5 4.8 6 4.3 10.5H7.7C7.2 9 8.5 5.5 12 3zM7.7 11L5 14.5v3l3-1.5M16.3 11l2.7 3.5v3L16 16M10.5 17l1.5 4 1.5-4"/><circle cx="12" cy="9.5" r="1.2"/>'),
  target: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.010"/>'),
  heart: svg('<path d="M12 20.3C5.5 15.5 3 12.2 3 8.8 3 6 5.1 4 7.6 4c1.8 0 3.4 1 4.4 2.6C13 5 14.6 4 16.4 4 18.9 4 21 6 21 8.8c0 3.4-2.5 6.7-9 11.5z"/>', true),
  star: svg('<path d="M12 2.6c.5 0 .9.3 1.1.7l2.3 4.9 5.3.7c1 .1 1.4 1.3.7 2l-3.9 3.7 1 5.3c.2 1-.8 1.7-1.7 1.2L12 18.5l-4.8 2.6c-.9.5-1.9-.2-1.7-1.2l1-5.3-3.9-3.7c-.7-.7-.3-1.9.7-2l5.3-.7 2.3-4.9c.2-.4.6-.7 1.1-.7z"/>', true),
  coin: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffb81f"/><circle cx="12" cy="12" r="7.6" fill="#ffd863"/><path d="M12 6.8l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#d98500"/></svg>',
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  magnet: svg('<path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4"/>'),
  double: svg('<circle cx="9" cy="9.5" r="5.5"/><path d="M15.5 8.5a5.5 5.5 0 1 1-6.8 7.2"/>'),
  turbo: svg('<path d="M13 3L5.5 13.5H11L10 21l8-11h-5.6z"/>', true),
  shield: svg('<path d="M12 3l7.5 2.5V11c0 5-3 8.2-7.5 10-4.5-1.8-7.5-5-7.5-10V5.5z"/>'),
};
export type IconName = keyof typeof icon;

/** The mark: a star caught mid-dash. One circle, one star, three speed lines. */
export const mark = (body = "#ff6b35", star = "#ffffff") =>
  `<svg viewBox="0 0 96 64" aria-hidden="true"><g fill="${body}"><circle cx="64" cy="32" r="30"/><rect x="8" y="9" width="42" height="10" rx="5"/><rect x="0" y="27" width="42" height="10" rx="5"/><rect x="14" y="45" width="38" height="10" rx="5"/></g><path fill="${star}" d="M66 11c1.6 0 2.6 1.1 3.1 3.1 2.2 9 5.7 12.6 14.7 14.8 2 .5 3.2 1.5 3.2 3.1s-1.2 2.6-3.2 3.1c-9 2.2-12.5 5.8-14.7 14.8-.5 2-1.5 3.1-3.1 3.1s-2.6-1.1-3.1-3.1c-2.2-9-5.7-12.6-14.7-14.8-2-.5-3.2-1.5-3.2-3.1s1.2-2.6 3.2-3.1c9-2.2 12.5-5.8 14.7-14.8.5-2 1.5-3.1 3.1-3.1z"/></svg>`;
