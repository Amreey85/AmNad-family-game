import "@fontsource-variable/unbounded/index.css";
import "@fontsource-variable/nunito-sans/index.css";
import "./style.css";
import { music, sound } from "./audio.ts";
import { embedded, listen, tell, type Leader } from "./embed.ts";
import { getLang, setLang, t, type Key } from "./i18n.ts";
import { icon, mark, type IconName } from "./icons.ts";
import { LEVELS, LEVEL_IDS, UPGRADES, starsFor, type LevelId, type UpgradeId } from "./levels.ts";
import { PILOTS, TRAILS, type PilotId, type TrailId } from "./models.ts";
import { portraits } from "./portraits.ts";
import { bank, load, reached, save, store } from "./save.ts";
import { Sim, type SimEvent } from "./sim.ts";
import { View, type Marker } from "./view.ts";

type State = "home" | "run" | "paused" | "over" | "hangar" | "missions";

const ui = document.getElementById("ui")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let state: State = "home";
let view: View;
let sim: Sim;
let held = false;
let leaders: Partial<Record<LevelId, Leader>> = {};
let result: { level: LevelId; rank: number; record: boolean } | null = null;
let flight = { stars: 0, won: [] as ReturnType<typeof bank>["won"], best: false, sent: false };
let told = new Set<string>();
let overAt = 0;
let teach = 0;
let hudKey = "";

const $ = <T extends HTMLElement>(q: string) => ui.querySelector<T>(q);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const starRow = (n: number, cls = "stars") => `<span class="${cls}" role="img" aria-label="${t("starsOf", { n })}">${[0, 1, 2].map((i) => icon.star.replace("<svg", `<svg class="${i < n ? "on" : ""}"${cls === "big" && i < n ? ` style="animation-delay:${0.25 + i * 0.28}s"` : ""}`)).join("")}</span>`;
const powers = () => Object.fromEntries((Object.keys(UPGRADES) as UpgradeId[]).map((k) => [k, UPGRADES[k].secs[save.up[k]]])) as Record<UpgradeId, number>;
const logo = () => `<h1 class="logo"><span class="sr">Nova Dash</span><span class="w" aria-hidden="true">N${mark()}VA</span><span class="two" aria-hidden="true">DASH</span></h1>`;

// --- Screens --------------------------------------------------------------------------------------

function tools(withLang: boolean) {
  return `${withLang && !embedded ? `<button class="round" data-do="lang" aria-label="${t("language")}">${icon.lang}</button>` : ""}
    <button class="round" data-do="mute" aria-label="${t(save.muted ? "soundOn" : "soundOff")}">${icon[save.muted ? "mute" : "sound"]}</button>`;
}
const coinPill = () => `<span class="pill">${icon.coin}<span id="coins">${save.coins}</span><span class="sr">${t("coins")}</span></span>`;

function hintLine() {
  const id = save.level;
  const lead = leaders[id];
  const line = lead && !lead.me ? t("family", { name: esc(lead.name), n: lead.metres }) : save.best[id] ? t("best", { n: save.best[id]! }) : t("noBest");
  return `<span>${t(`${id}.hint`)}</span><span>${line}</span>`;
}

function home() {
  ui.innerHTML = `<section class="screen home">
    <div class="top">${embedded ? `<button class="round" data-do="close" aria-label="${t("close")}">${icon.x}</button>` : ""}${coinPill()}<span class="gap"></span>${tools(true)}</div>
    ${logo()}
    <div class="panel">
      <div class="levels" role="radiogroup" aria-label="${t("level")}">
        ${LEVEL_IDS.map((id) => `<button class="lv" role="radio" data-level="${id}" aria-checked="${id === save.level}" tabindex="${id === save.level ? 0 : -1}"><b>${t(id)}</b><small>${t(`${id}.age`)}</small>${starRow(starsFor(id, save.best[id] ?? 0))}</button>`).join("")}
      </div>
      <p class="hint" aria-live="polite">${hintLine()}</p>
      <button class="cta" data-do="play">${icon.play}${t("play")}</button>
      <div class="row">
        <button class="ghost" data-do="hangar">${icon.ship}${t("hangar")}</button>
        <button class="ghost" data-do="missions">${icon.target}${t("missions")}</button>
      </div>
    </div>
  </section>`;
}

function hud() {
  hudKey = "";
  const goals = LEVELS[save.level].stars;
  ui.innerHTML = `<div class="flash"></div><section class="screen hud">
    <div class="top"><span class="dist"><span id="m">0</span><small>m</small></span><span class="pill">${icon.coin}<span id="c">0</span></span><span class="gap"></span>
      <button class="round" data-do="pause" aria-label="${t("pause")}">${icon.pause}</button></div>
    <div class="hearts" role="img"></div><div class="powers"></div>
    <div class="goal" aria-hidden="true"><i></i>${goals.map((g) => icon.star.replace("<svg", `<svg data-g="${g}" style="left:${(g / goals[2]) * 100 - (g === goals[2] ? 3 : 0)}%"`)).join("")}</div>
  </section>`;
}

function sheet(kind: State) {
  if (kind === "paused")
    return `<div class="sheet mid" role="dialog" aria-modal="true" aria-label="${t("paused")}"><h2>${t("paused")}</h2><p class="note" style="margin-top:6px">${t(save.level)} · ${sim.metres} m</p>
      <button class="cta" data-do="resume">${icon.play}${t("resume")}</button>
      <div class="row"><button class="ghost" data-do="play">${icon.again}${t("again")}</button><button class="ghost" data-do="home">${icon.home}${t("home")}</button></div>
      <div class="row"><button class="ghost" data-do="mute">${icon[save.muted ? "mute" : "sound"]}${t(save.muted ? "soundOn" : "soundOff")}</button></div></div>`;
  if (kind === "over") {
    const s = sim.stats;
    const next = LEVELS[save.level].stars[flight.stars];
    const badge = result?.record ? t("newFamily") : flight.best ? t("newBest") : "";
    return `<div class="sheet" role="dialog" aria-modal="true" aria-label="${t(`over${flight.stars}` as Key)}">
      ${starRow(flight.stars, "big")}
      <h2>${t(`over${flight.stars}` as Key)}</h2>
      ${badge ? `<p class="badge">${badge}</p>` : ""}
      <dl class="facts"><div><dt>${t("distance")}</dt><dd>${s.dist} m</dd></div><div><dt>${t("coinsWon")}</dt><dd>${s.coins}</dd></div>${result ? `<div><dt>${t("rank")}</dt><dd>#${result.rank}</dd></div>` : `<div><dt>${t("yourBest")}</dt><dd>${save.best[save.level] ?? 0} m</dd></div>`}</dl>
      ${flight.won.map((m) => `<p class="wonm">${icon.check}<span>${t(`m.${m.id}`, { n: m.goal })}</span><b>+${m.prize}</b></p>`).join("")}
      <p class="note">${next ? t("next", { n: next - s.dist }) : t("allStars")}</p>
      <button class="cta" data-do="play">${icon.again}${t("again")}</button>
      <div class="row"><button class="ghost" data-do="home">${icon.home}${t("home")}</button><button class="ghost" data-do="hangar">${icon.ship}${t("hangar")}</button></div></div>`;
  }
  const head = (title: string) => `<div class="head"><button class="round" data-do="home" aria-label="${t("back")}">${icon.back}</button><h2>${title}</h2>${coinPill()}</div>`;
  if (kind === "missions")
    return `<div class="sheet" role="dialog" aria-modal="true" aria-label="${t("missions")}">${head(t("missions"))}<div class="scroll"><p class="note" style="text-align:left">${t("missionsHint")}</p>
      ${save.missions.map((m) => `<div class="mis"><p><span>${t(`m.${m.id}`, { n: m.goal })}</span><span class="price">${icon.coin}${m.prize}</span></p><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${m.goal}" aria-valuenow="${m.have}"><i style="width:${(m.have / m.goal) * 100}%"></i></div></div>`).join("")}</div></div>`;
  const pics = portraits();
  const tag = (cost: number, own: boolean, on: boolean) => `<span class="price">${on ? icon.check + t("chosen") : own ? "&nbsp;" : icon.coin + cost}</span>`;
  const label = (name: string, cost: number, own: boolean) => (own ? t("pickA", { name }) : t("buy", { name, n: cost }));
  return `<div class="sheet" role="dialog" aria-modal="true" aria-label="${t("hangar")}">${head(t("hangar"))}<div class="scroll">
    <h3>${t("pilots")}</h3><div class="shop">${PILOTS.map((p) => {
      const own = save.pilots.includes(p.id);
      return `<button class="item ${!own && p.cost > save.coins ? "far" : ""}" data-pilot="${p.id}" aria-pressed="${save.pilot === p.id}" aria-label="${label(t(p.id), p.cost, own)}"><img src="${pics[p.id]}" alt="">${t(p.id)}${tag(p.cost, own, save.pilot === p.id)}</button>`;
    }).join("")}</div>
    <h3>${t("ships")}</h3><div class="shop">${TRAILS.map((p) => {
      const own = save.trails.includes(p.id);
      const paint = p.id === "rainbow" ? `conic-gradient(${[...p.trail, p.trail[0]].join(",")})` : p.trail[0];
      return `<button class="item ${!own && p.cost > save.coins ? "far" : ""}" data-trail="${p.id}" aria-pressed="${save.trail === p.id}" aria-label="${label(t(p.id), p.cost, own)}"><span class="sw" style="background:${paint}"></span>${t(p.id)}${tag(p.cost, own, save.trail === p.id)}</button>`;
    }).join("")}</div>
    <h3>${t("power")}</h3>${(Object.keys(UPGRADES) as UpgradeId[]).map((k) => {
      const step = save.up[k];
      const cost = UPGRADES[k].cost[step];
      return `<button class="up ${cost > save.coins ? "far" : ""}" data-up="${k}" ${cost === undefined ? "disabled" : ""}>${icon[k as IconName]}<span>${t(`up.${k}`)}<small>${t("lasts", { n: UPGRADES[k].secs[step] })}</small><span class="steps">${UPGRADES[k].cost.map((_, i) => `<i class="${i < step ? "on" : ""}"></i>`).join("")}</span></span><span class="price" style="flex:none">${cost === undefined ? t("max") : icon.coin + cost}</span></button>`;
    }).join("")}</div></div>`;
}

function show(next: State) {
  state = next;
  ui.querySelector(".sheetwrap")?.remove();
  if (next === "home") {
    view.shot = "home";
    home();
    music.play("menu");
  } else if (next === "run") {
    view.shot = "run";
    music.play("run");
  } else {
    if (next === "hangar" || next === "missions") {
      view.shot = "home";
      ui.innerHTML = "";
      music.play("menu");
    }
    if (next === "over") ui.innerHTML = "";
    const w = document.createElement("section");
    w.className = "screen sheetwrap";
    w.innerHTML = sheet(next);
    ui.appendChild(w);
    if (next === "paused") {
      $(".teach")?.remove();
      music.play(null);
      sound.thrust(0, false);
    }
  }
  const focus = $<HTMLButtonElement>(".sheet .cta, .head .round");
  focus?.focus({ preventScroll: true });
}

// --- Playing --------------------------------------------------------------------------------------

function start() {
  sim = new Sim(save.level, powers());
  view.clear();
  held = false;
  told = new Set();
  result = null;
  teach = save.flights < 3 || save.level === "tiny" ? 1 : 0;
  const goals = LEVELS[save.level].stars;
  const marks: Marker[] = goals.map((g, i) => ({ metres: g, name: "★".repeat(i + 1), sub: `${g} m`, color: "#ffc93d" }));
  const best = save.best[save.level] ?? 0;
  const lead = leaders[save.level];
  if (best > 40) marks.push({ metres: best, name: t("yourBest"), sub: `${best} m` });
  if (lead && !lead.me && lead.metres > 40) marks.push({ metres: lead.metres, name: lead.name, sub: `${lead.metres} m`, color: "#f0357f" });
  // Banners that would overlap: keep the more personal one.
  view.setMarkers(marks.filter((m, i) => !marks.some((o, j) => j > i && Math.abs(o.metres - m.metres) < 12)));
  hud();
  show("run");
}

function pop(text: string, x = sim.x, y = sim.y + 1.4) {
  const p = view.toPage(x, y);
  const el = document.createElement("span");
  el.className = "pop";
  el.textContent = text;
  el.style.left = `${Math.max(90, Math.min(innerWidth - 90, p.x))}px`;
  el.style.top = `${Math.max(120, p.y)}px`;
  ui.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}
function toast(text: string) {
  $(".toast")?.remove();
  const el = document.createElement("p");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  ui.appendChild(el);
  setTimeout(() => el.remove(), 2300);
}
const buzz = (ms: number | number[]) => navigator.userActivation?.hasBeenActive !== false && navigator.vibrate?.(ms);

function on(e: SimEvent) {
  switch (e.t) {
    case "coin":
      sound.coin(e.streak);
      view.burst(e.x, e.y, 3, ["#ffd863", "#fff3c4"], 3.5, 0.09, 2, 0.4);
      break;
    case "pickup":
      if (e.kind === "heart") sound.heart();
      else if (e.kind === "turbo") sound.turbo();
      else sound.power();
      if (e.kind !== "box") pop(t(e.kind));
      view.burst(e.x, e.y, 22, ["#ffffff", "#ffc93d", "#5ce1c6", "#ff7d9c"], 7);
      if (e.kind === "turbo") view.kick(1);
      buzz(12);
      break;
    case "ride":
      pop(t(e.ride));
      if (e.ride === "buggy") hint(t("jump"));
      break;
    case "jump":
      sound.jump();
      view.burst(sim.x, sim.y - 0.4, 6, ["#ffffff", "#dfe6ff"], 3, 0.12, 4, 0.4);
      break;
    case "land":
      view.burst(sim.x - 0.3, 0.15, 5, ["#ffffff"], 2.4, 0.1, 3, 0.35);
      break;
    case "smash":
      sound.smash();
      pop(t("smash"), e.x, e.y);
      view.burst(e.x, e.y, 26, ["#ff3d5a", "#ffffff", "#ffc93d"], 10, 0.17);
      view.kick(0.7);
      break;
    case "near":
      sound.near();
      pop(t("near"));
      break;
    case "hurt":
      if (e.saved) {
        sound.saved();
        pop(t("phew"));
        view.burst(sim.x, sim.y, 30, ["#7fe9ff", "#ffffff"], 9, 0.15);
      } else {
        sound.hurt();
        if (!sim.over) pop(t("ouch"));
        const f = $(".flash");
        if (f && !reduced.matches) (f.classList.remove("go"), void f.offsetWidth, f.classList.add("go"));
        view.burst(sim.x, sim.y, 26, ["#ff3d5a", "#ffc93d", "#ffffff"], 8, 0.15);
      }
      view.kick(1.2);
      buzz(30);
      break;
    case "comet-warn":
    case "laser-warn":
      sound.warn();
      break;
    case "comet-fly":
      sound.whoosh();
      break;
    case "laser-fire":
      sound.beam();
      view.kick(0.4);
      break;
    case "world":
      sound.world();
      toast(t(`world${e.world}` as Key));
      break;
    case "over":
      finish();
      break;
  }
}

function hint(text: string) {
  $(".teach")?.remove();
  const el = document.createElement("p");
  el.className = "teach";
  el.innerHTML = `<span class="finger" aria-hidden="true"></span>${text}`;
  ui.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function finish() {
  const s = sim.stats;
  const { won, before } = bank(save.level, s);
  flight = { stars: starsFor(save.level, s.dist), won, best: before > 0 && s.dist > before, sent: true };
  tell({ type: "nova:score", level: save.level, metres: s.dist, coins: s.coins, seconds: Math.round(sim.time), stars: flight.stars });
  view.shot = "over";
  music.play(null);
  sound.thrust(0, false);
  sound.over();
  buzz([40, 60, 40]);
  overAt = performance.now() + (reduced.matches ? 300 : 1250);
}

function tickHud() {
  const m = $("#m");
  if (!m) return;
  m.textContent = String(sim.metres);
  $("#c")!.textContent = String(sim.stats.coins);
  const goals = LEVELS[save.level].stars;
  $(".goal i")!.style.setProperty("--k", String(Math.min(1, sim.metres / goals[2])));
  const got = starsFor(save.level, sim.metres);
  const live = (["turbo", "magnet", "double"] as const).filter((k) => sim[k] > 0);
  const key = `${sim.hearts}|${got}|${live}`;
  const max = powers();
  if (key !== hudKey) {
    if (hudKey && got > Number(hudKey.split("|")[1])) {
      sound.star(got);
      view.burst(sim.x, sim.y, 40, ["#ffc93d", "#ffffff", "#ff7d9c", "#5ce1c6"], 10, 0.16);
    }
    hudKey = key;
    const h = $(".hearts")!;
    h.setAttribute("aria-label", t("hearts", { n: sim.hearts }));
    h.innerHTML = Array.from({ length: sim.level.hearts }, (_, i) => icon.heart.replace("<svg", `<svg class="${i < sim.hearts ? "" : "off"}"`)).join("");
    ui.querySelectorAll(".goal svg").forEach((s, i) => s.classList.toggle("on", i < got));
    $(".powers")!.innerHTML = live.map((k) => `<span class="pw" data-k="${k}">${icon[k]}<i></i></span>`).join("");
  }
  for (const k of live) $(`[data-k="${k}"] i`)?.style.setProperty("--k", String(Math.min(1, sim[k] / max[k])));
  for (const x of reached(sim.stats))
    if (!told.has(x.id)) {
      told.add(x.id);
      toast(t("mission", { n: x.prize }));
      sound.heart();
    }
}

// --- Input ----------------------------------------------------------------------------------------

function act(what: string) {
  sound.unlock();
  sound.tap();
  if (what === "play") start();
  else if (what === "pause") pause();
  else if (what === "resume") {
    held = false;
    sim.safe = Math.max(sim.safe, 1.2);
    show("run");
  } else if (what === "home" || what === "hangar" || what === "missions") {
    if (state === "paused" && !sim.over) bank(save.level, sim.stats);
    if (state !== "home" && state !== "hangar" && state !== "missions") {
      sim = new Sim(save.level);
      view.clear();
      view.setMarkers([]);
    }
    show(what);
  } else if (what === "close") tell({ type: "nova:close" });
  else if (what === "mute") {
    save.muted = !save.muted;
    sound.mute(save.muted);
    store();
    show(state);
  } else if (what === "lang") {
    save.lang = getLang() === "en" ? "ms" : "en";
    setLang(save.lang);
    store();
    show(state);
  }
}
const pause = () => state === "run" && !sim.over && show("paused");

function choose(id: LevelId) {
  save.level = id;
  store();
  sound.unlock();
  sound.tap();
  ui.querySelectorAll<HTMLElement>(".lv").forEach((b) => {
    b.setAttribute("aria-checked", String(b.dataset.level === id));
    b.tabIndex = b.dataset.level === id ? 0 : -1;
  });
  $(".hint")!.innerHTML = hintLine();
  view.burst(sim.x, 2.4, 14, view.trail, 5, 0.12, 2, 0.6);
}

function shop(b: HTMLElement) {
  const { pilot, trail, up } = b.dataset;
  const cost = pilot ? PILOTS.find((p) => p.id === pilot)!.cost : trail ? TRAILS.find((p) => p.id === trail)!.cost : UPGRADES[up as UpgradeId].cost[save.up[up as UpgradeId]];
  const own = pilot ? save.pilots.includes(pilot as PilotId) : trail ? save.trails.includes(trail as TrailId) : false;
  const name = t((up ? `up.${up}` : (pilot ?? trail)) as Key);
  if (!own) {
    if (save.coins < cost) {
      sound.near();
      return toast(t("need", { n: cost - save.coins }));
    }
    save.coins -= cost;
    if (pilot) save.pilots.push(pilot as PilotId);
    else if (trail) save.trails.push(trail as TrailId);
    else save.up[up as UpgradeId]++;
    sound.power();
  } else sound.tap();
  if (pilot) save.pilot = pilot as PilotId;
  if (trail) save.trail = trail as TrailId;
  store();
  view.setHero(save.pilot, save.trail);
  view.burst(sim.x, 2.4, 24, view.trail, 7);
  const top = $(".scroll")?.scrollTop ?? 0;
  show("hangar");
  $(".scroll")!.scrollTop = top;
  ui.querySelector<HTMLElement>(pilot ? `[data-pilot="${pilot}"]` : trail ? `[data-trail="${trail}"]` : `[data-up="${up}"]`)?.focus({ preventScroll: true });
  if (!own) toast(t("bought", { name }));
}

ui.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button");
  if (!b) return;
  if (b.dataset.do) act(b.dataset.do);
  else if (b.dataset.level) choose(b.dataset.level as LevelId);
  else if (b.dataset.pilot || b.dataset.trail || b.dataset.up) shop(b);
});

let drag: number | null = null;
const stageEl = document.getElementById("stage")!;
stageEl.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  sound.unlock();
  if (state === "run") held = true;
  else drag = e.clientX;
});
addEventListener("pointermove", (e) => {
  if (drag === null) return;
  view.spin += (e.clientX - drag) * 0.012;
  drag = e.clientX;
});
for (const n of ["pointerup", "pointercancel", "blur"] as const)
  addEventListener(n, () => {
    held = false;
    drag = null;
  });
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => {
  if (state === "run" && (e.code === "Space" || e.code === "ArrowUp")) {
    e.preventDefault();
    if (!e.repeat) held = true;
  } else if (e.code === "Escape" || e.code === "KeyP") {
    if (state === "run") pause();
    else if (state === "paused") act("resume");
    else if (state === "home") embedded && tell({ type: "nova:close" });
    else act("home");
  } else if (state === "home" && e.code.startsWith("Arrow") && (e.target as HTMLElement).dataset?.level) {
    e.preventDefault();
    const i = LEVEL_IDS.indexOf(save.level) + (e.code === "ArrowRight" || e.code === "ArrowDown" ? 1 : 3);
    choose(LEVEL_IDS[i % 4]);
    $(`[data-level="${save.level}"]`)?.focus();
  }
});
addEventListener("keyup", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") held = false;
});
document.addEventListener("visibilitychange", () => document.hidden && pause());

// --- The loop -------------------------------------------------------------------------------------

let last = 0;
let time = 0;
const STEP = 1 / 120;
let bankT = 0;
function loop(now: number) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(raw, 0.05);
  if (state === "paused") return;
  time += dt;
  if (state === "run" && !sim.over) {
    bankT += dt;
    while (bankT >= STEP && !sim.over) {
      sim.step(STEP, held);
      bankT -= STEP;
      const ev = sim.events;
      if (ev.length) {
        sim.events = [];
        ev.forEach(on);
      }
    }
    sound.thrust(sim.turbo > 0 ? 1 : held && sim.ride !== "buggy" ? 1 : 0.12, sim.turbo > 0);
    tickHud();
    if (teach && sim.time > 0.5) {
      teach = 0;
      hint(t("hold"));
    }
  } else if (state === "run" && sim.over && now > overAt) {
    show("over");
    if (flight.stars) sound.win();
    for (let i = 0; i < flight.stars; i++) setTimeout(() => sound.star(i), 300 + i * 280);
  }
  view.frame(dt, raw, time, sim, held && state === "run");
}

// --- Go -------------------------------------------------------------------------------------------

function boot() {
  load();
  setLang(save.lang ?? (navigator.language.startsWith("ms") ? "ms" : "en"));
  try {
    view = new View(stageEl);
  } catch {
    ui.innerHTML = `<section class="screen"><p class="err">${t("noWebgl")}</p></section>`;
    tell({ type: "nova:ready" });
    return;
  }
  view.calm = reduced.matches;
  reduced.addEventListener("change", () => (view.calm = reduced.matches));
  view.setHero(save.pilot, save.trail);
  sound.mute(save.muted);
  sim = new Sim(save.level);
  show("home");
  // Sign faces are drawn with the display font, so fetch it before the first flight.
  void document.fonts.load('800 40px "Unbounded Variable"');
  listen((m) => {
    if (m.type === "nova:init") {
      if (m.player) load(m.player);
      leaders = m.leaders ?? leaders;
    }
    if (m.type === "nova:init" || m.type === "nova:insets") {
      for (const [k, v] of Object.entries(m.insets ?? {})) document.documentElement.style.setProperty(`--${k}`, `${Number(v) || 0}px`);
      document.documentElement.classList.toggle("notch", Number(m.insets?.t) > 20);
    }
    if (m.type === "nova:init") {
      view.setHero(save.pilot, save.trail);
    }
    if (m.type === "nova:init" || m.type === "nova:set") {
      if (m.lang) setLang(m.lang);
      if (typeof m.muted === "boolean") sound.mute((save.muted = m.muted));
      if (state === "home") show("home");
    }
    if (m.type === "nova:result") {
      if (m.leader) leaders[m.level] = m.leader;
      if (state === "over" || sim.over) {
        result = m;
        if (state === "over") show("over");
      }
    }
  });
  last = performance.now();
  requestAnimationFrame(loop);
  tell({ type: "nova:ready" });
}
boot();
if (import.meta.env.DEV || import.meta.env.MODE === "single") Object.assign(window, { nova: { get sim() { return sim; }, get view() { return view; }, get state() { return state; }, press: (h: boolean) => (held = h), start } });
