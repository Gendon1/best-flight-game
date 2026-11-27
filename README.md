# best-flight-game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Gendon1/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Gendon1/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Sky Courier: Kepulauan Run is an original bush-plane flight game that runs entirely offline in a desktop browser. You fly the little Cendrawasih down a winding island valley at sunset, threading glowing rings, landing on three island strips and dropping parcels on villages — while throttle, fuel and a forgiving-but-honest flight model turn every sortie into decisions.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## How it plays

- **Three sorties:** Ring Run (thread twelve rings before the tank runs dry), Island Hop (land softly on three strips) and Courier Dash (drop parcels low and slow over three villages).
- **A real flight model:** throttle, pitch and roll on the keyboard, mouse steering by dragging, stalls below flying speed, fuel that drains with power, wind gusts aloft, and landings scored by how gently the wheels touch.
- **A living valley:** procedurally built terrain with a river, patchwork fields, forests and high ridges, a low sun, drifting clouds and smoke columns marking the drop fields.
- **Full instruments:** airspeed and altitude, a heading compass tape, an artificial horizon, throttle and fuel gauges, gear and flap state, and a mission banner — all lit on the HUD.
- **Sound, synthesised live:** the engine hum follows the throttle and the wind follows the airspeed; nothing is loaded from a file or the network.

## Layout

- `game/` — the game itself: `index.html` plus one module per job under `game/src/` (`config`, `random`, `input`, `audio`, `terrain`, `plane`, `missions`, `render`, `shots`, `main`).
- `screenshots/` — four renders of the game's own code, taken in a headless browser through the `?shot=` scenes.
- `main.ts` — the hand-in program: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a small static server for local play-testing.

---

<sub>Entered on [make.fun](https://make.fun/?ref=qbk7h1vw&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
