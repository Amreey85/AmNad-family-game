import type { LevelId } from "./levels.ts";

// The link to the app that hosts the game in a frame. Alone, the game simply plays without it.
// Messages only ever go to, and come from, the page that framed it, on the same site.

export type Leader = { name: string; metres: number; me: boolean };
export type HostMsg =
  | { type: "nova:init"; lang?: "en" | "ms"; muted?: boolean; player?: string; insets?: Partial<Record<"t" | "r" | "b" | "l", number>>; leaders?: Partial<Record<LevelId, Leader>> }
  | { type: "nova:insets"; insets: Partial<Record<"t" | "r" | "b" | "l", number>> }
  | { type: "nova:set"; lang?: "en" | "ms"; muted?: boolean }
  | { type: "nova:result"; level: LevelId; rank: number; record: boolean; leader?: Leader };
export type GameMsg =
  | { type: "nova:ready" }
  | { type: "nova:close" }
  | { type: "nova:score"; level: LevelId; metres: number; coins: number; seconds: number; stars: number };

const params = new URLSearchParams(location.search);
export const embedded = (params.has("embed") || location.hash === "#embed") && window.parent !== window;
// A preview file opened from disk has no origin to name.
const target = location.origin === "null" || location.protocol === "file:" ? "*" : location.origin;

export function tell(m: GameMsg) {
  if (embedded) window.parent.postMessage(m, target);
}
export function listen(fn: (m: HostMsg) => void) {
  if (!embedded) return;
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || (target !== "*" && e.origin !== target)) return;
    if (typeof e.data?.type === "string" && e.data.type.startsWith("nova:")) fn(e.data as HostMsg);
  });
}
