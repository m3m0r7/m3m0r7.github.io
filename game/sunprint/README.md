# Sunprint

A 3D browser game about focusing moving sunlight through a magnifying glass to cut patterns in paper.

## Play

- On a mouse, move the pointer over the paper to illuminate it. No click is required. Illumination stops when the pointer leaves the paper or canvas.
- On a touch screen, keep a finger on the paper and drag. Illumination stops on release or when the finger leaves the paper.
- Keyboard users can move the focus with the arrow keys and illuminate with Space.
- Cold paper needs preheating before it scorches. Heat spreads around the illuminated point, so tracing into a nearby area continues through warm paper; jumping to a distant area starts cold. Each location has permanent cutting progress and temporary warmth. Warmth fades over three seconds after illumination stops; cutting progress and completed holes remain.
- The sun moves from east to west. Irradiance is lower in the morning and evening, and moving clouds reduce it further. Irradiance directly controls heating and cutting speed. The focus drifts as the sun moves.
- Cut at least 70% of the target line with sufficient precision before the timer expires. Later patterns also require a stage-specific minimum for each facial feature or kanji section.
- Fresh holes on the target line receive GOOD, GREAT, or BEAUTIFUL judgments according to focus alignment and scorching. GREAT adds one coin and BEAUTIFUL adds two to a running judgment bonus, capped at 60 coins per cleared stage. Repeated exposure at one spot does not award more points. Moving off the line or interrupting exposure silently resets the combo; no MISS label appears.
- Cleared stages award coins for the stage, shape match, clean paper, remaining time, and judgment bonus. Coins buy lenses with different focus widths and power. Stage progress, coins, and owned lenses are saved in local storage.
- Eight lenses are available: starter, fine, warm, prism, needle, coral, comet, and eclipse. Each has its own focus, power, color, and 3D handle profile. Equipping a lens changes the handle immediately and persists after reload.
- The stage selection screen shows the selected stage's previous two completed attempts. Each row shows clear or failure, cut coverage, shape match, cleanliness, and coins actually credited. A finished judgment or timeout records an attempt; leaving or restarting midway does not. A third attempt replaces the oldest row.

The fifteen stages are circle, triangle, star, heart, flower, crescent moon, lightning bolt, ghost, cat, smile, wink, sunglasses face, heart eyes, pleading face, and the kanji 曦. The last five add longer lines and raise the required completion of each component. The pleading face is stage 14; the complex solar-themed kanji is the final stage. Patterns use vector paths so their shapes remain consistent across operating systems.

## Debug mode and saved progress

Press `d` 22 times within 12 seconds to enable debug mode. Held keys, modified keys, and text inputs do not count. This sets the coin balance to 999,999,999 and unlocks all 15 stages and lenses. The per-location hole and warmth meter appears only in debug mode.

Progress is stored under the local storage key `sunprint:progress:v1`, including coins, unlocked and selected stages, owned and equipped lenses, the debug flag, and up to two attempt records per stage. Debug mode remains active after a reload. Removing this key resets progress. Paper damage within an unfinished stage is not saved.

## Run and test

Serve the repository root over HTTP and open `/game/sunprint/`. The page loads Three.js from jsDelivr.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
node --test game/sunprint/tests/*.test.mjs
```
