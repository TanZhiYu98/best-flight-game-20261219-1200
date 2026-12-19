# Tidewing Express — Thread 144 rings and land 6 bush planes on 12 island routes in 60 missions

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/TanZhiYu98/best-flight-game-20261219-1200/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/TanZhiYu98/best-flight-game-20261219-1200/reward.svg)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/c/best-flight-game-20261219-1200).

Tidewing Express is a coastal mail run in a chase view. You fly a twin-engine bush plane down a jade channel
between enamel-poster cliffs, thread twelve mint rings, make the delivery the contract asks for, and put the
plane down on a short island strip with the wind trying to push you off it. Everything is Canvas 2D, plain
static files, original art drawn in code, synthesised sound, no network and no libraries.

## How to play

1. On the dispatch board pick a **route** (12), a **contract** (5), a **plane** (6) and a **mode** (3), then press **Fly**.
2. Follow the mint ring. Inside 32 m of its centre scores 100, inside 12 m adds 50. Clipping the rim (32–39 m) costs
   25% hull and four clips end the sortie. Missing wide scores nothing.
3. Do the job (below), then land: on the strip, centre line within 36 m, speed from the plane's stall speed + 2 m/s
   to 187 km/h, sink 4 m/s or less, wings within 12°, heading within 8°, not stalled.
4. A win scores 500 plus 2 points per percent of fuel left, and 200 more for a precision Short strip touchdown.

| Contract | You win by |
|---|---|
| Ring mail | clearing at least 9 of 12 rings, then landing |
| Cargo drop | pressing Space at depots 5 and 9 inside the last 140 m, within 40 m sideways, 40–85 m high, 223 km/h or slower |
| Short strip | touching down within 70 m of the aim bars, 10 m of the centre line, sinking 3.2 m/s or less |
| Canyon run | hitting 3 of rings 4–7 at 65 m or lower and 180 km/h or faster |
| Sea rescue | pressing Space over rafts 4 and 8 inside the last 140 m, within 32 m sideways, 25–55 m high, 173 km/h or slower |

Modes: **Dispatch** is the contract flown on a tank. **Sprint** swaps the contract for 8 rings and a safe landing inside
80 seconds. **Practice** has unlimited fuel and no quota.

Each plane flies differently: the Tern is the all-rounder, the Skiff is slow and nimble, the Petrel is fast and thirsty,
the Parcel is heavy and frugal, the Swift is quick and unforgiving, the Heron glides long on a big wing. Six weather
types set the crosswind between −5 and +6 m/s (positive pushes you right), and it eases to zero over the 800 m between
gate 12 and the threshold.

## Controls

| Input | Action |
|---|---|
| Left / Right or A / D | bank and turn |
| Up / Down | climb / dive |
| W / S | throttle up / down |
| Space or right click | release cargo or throw a lifeline |
| Mouse drag | steer: ±120 px from where you pressed maps to full stick, up climbs, release centres |
| Mouse wheel | ±5 throttle points per notch |
| P | pause, H help, M mute, R retry, B back to the board, Esc back out, Enter launch / next / retry |

On the board, Up / Down choose a row, Left / Right change it, Enter flies, and every dot, arrow and button also takes a click.

## Run it

```
node serve.ts            # serves game/ on http://127.0.0.1:8080 (pass a port as the first argument)
node --test tests/flight.test.js
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`game/index.html` also opens from any static file server. Needs Node 22.18 or later for the `.ts` programs, and a
desktop Chrome for the game. `main.ts` copies `game/` and `screenshots/` and writes `dossier.json` with the kit's
vendored `buildDossier`.

## Screenshots

`shots.json` lists the four captures. Each is a real render of the game's own painter at 1280×800, seed 417, from a
staged but ordinary game state, reproducible by loading `game/index.html` with the query string shown:

| File | Query |
|---|---|
| `screenshots/1-approach.jpg` | `?shot=gull&seed=417` — Gull Ferry, gate 12 ahead after eleven centred rings |
| `screenshots/2-atlas.jpg` | `?shot=atlas&seed=417` — the dispatch board |
| `screenshots/3-rescue.jpg` | `?shot=rescue&seed=417` — Spray Sound in rain, lifeline thrown to raft 4 |
| `screenshots/4-home.jpg` | `?shot=home&seed=417` — Pearl Reach landing resolved |

## Layout

| File | One job |
|---|---|
| `game/src/missions.js` | route, plane, weather, contract and mode tables; `makeCourse` |
| `game/src/terrain.js` | channel centre, crosswind, shore height shared by collision and drawing |
| `game/src/flight.js` | fixed-step kinematics, stall, fuel, landing check |
| `game/src/sortie.js` | rings, delivery sites, crash and touchdown resolution, scoring, goal text |
| `game/src/scene.js` | the approach view: sky, ridges, cliffs, landmarks, runway, rings, effects |
| `game/src/aircraft.js` | the six aircraft silhouettes |
| `game/src/instruments.js` | the flight HUD |
| `game/src/dispatch.js` | dispatch board, pause, help and result screens |
| `game/src/input.js`, `audio.js`, `shots.js`, `main.js` | controls, synthesised sound, capture states, loop and UI flow |
| `main.ts`, `serve.ts`, `vendor/makefun-game.ts` | hand-in program, local server, the kit's dossier library |

`window.render_game_to_text()` returns the current state as JSON and `window.advanceTime(ms)` steps the simulation
by whole 1/60 s ticks, for automated play.

Licensed under MIT.
