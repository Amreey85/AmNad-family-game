# Nova Dash

A 3D rocket game for the whole family. Hold to fly, let go to glide down, dodge the zappers and collect coins through four worlds. Plays in English and Bahasa Malaysia, held upright or sideways.

## Levels

| Level | For | What changes |
| --- | --- | --- |
| Little Pilot | Ages 3 to 5 | Slow, 5 hearts, coins drift to you, and a co-pilot nudges the ship away from most zappers while the child is playing |
| Explorer | Ages 6 to 8 | Faster, 3 hearts, comets with a long warning |
| Captain | Ages 9 to 12 | 2 hearts, comets, spinning zappers and light beams |
| Legend | Teens and grown-ups | Full speed, 1 heart |

Every number behind a level is in `src/levels.ts`.

## Run it

```bash
npm install
npm run dev      # play while you edit
npm test         # bots fly every level
npm run build    # dist/, runs from any folder
```

The tests prove there is always a way through the zappers on every level, that three stars can be reached, and that the levels get harder in order.

## Files

| File | What it does |
| --- | --- |
| `src/sim.ts` | The rules, with no graphics |
| `src/levels.ts` | Difficulty and upgrade prices |
| `src/models.ts` | Ship, pilots, power-ups and scenery, all built in code |
| `src/view.ts` | Worlds, camera and effects (three.js) |
| `src/main.ts`, `src/style.css` | Screens and controls |
| `src/audio.ts` | Sound effects and music, made in the browser |
| `src/save.ts` | Coins, missions and best distances, kept on the device |
| `src/embed.ts` | Messages to and from the app that hosts the game |

## Inside another app

Open `index.html?embed=1` in a same-site frame. The game sends `nova:ready`, `nova:score` and `nova:close`; the host replies with `nova:init`, `nova:set` and `nova:result`. The shapes are in `src/embed.ts`.
