# Clutch Circuit

A 90-second reaction-and-routing mini game built for live event screens and phones. Packets race along three tracks to three cores. Tap a junction to flip its route (up, straight, down) before a packet crosses. Shape must match shape: circle, triangle, square. Colour is never the only signal.

- One screen, one verb: route the signal. Readable from 10 metres, one-thumb playable, instant restart.
- 20-second rounds, speed and spawn rate rise each round, three lives, combo scoring.
- Touch, mouse and keyboard (keys 1–6, space to pause). Pause on blur. WebAudio sound, no audio assets.
- Local top-10 leaderboard with initials. No account, no tracking, works offline after load.
- Zero dependencies. Pure logic in `src/logic.js`, canvas rendering in `src/game.js`.

## Run

    npm start        # serves on http://localhost:5173
    npm test         # unit tests for the game logic

Built for the Cloud9 × JetBrains hackathon, Event Mini Game category. Original name, art and code. MIT licence.

Live demo: https://clutch-circuit.pages.dev (23/23 unit tests, re-verified 29 Dec 2026)

## How to play

1. A packet (circle, triangle or square) enters on the left. Its shape names its core on the right.
2. Tap a junction, or press keys 1-6, to cycle its route: straight, up, down. A dashed preview shows where a set junction sends the next packet.
3. Correct core builds your combo (10 points, rising to 80 per packet). Wrong core costs one of three lives.
4. Rounds last 20 seconds. Speed and spawn rate rise each round. The run ends at 90 seconds or zero lives. Enter initials for the local top 10.

## Design choices

- Shape and colour both code every packet and core, so colour is never the only signal.
- Pure, DOM-free logic in `src/logic.js` with 23 unit tests (`npm test`). Rendering, sound and input live in `src/game.js`.
- No dependencies, no build step, no accounts, no tracking. Scores stay in `localStorage` on the device.
- A service worker caches the game after first load, so an event screen keeps running if venue Wi-Fi drops. Pause fires automatically when the tab loses focus.
- WebAudio beeps need no audio assets. Reduced-motion settings disable shake and particles.

## Screenshots

- `screenshot-desktop.png`, `screenshot-gameplay.png`, `screenshot-mobile.png`
