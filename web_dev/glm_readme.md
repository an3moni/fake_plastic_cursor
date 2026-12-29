# Bot — a human-flavoured "chase the teleporting box" bot

One file, no dependencies: `bot.js`. Works as a plain `<script>` (defines global
`Bot`) or via `require('./bot.js')`.

## Interface

```js
const bot = new Bot(harness);   // exactly the required signature
bot.enable();                   // bot starts chasing + clicking
bot.disable();                  // stops all timers and motion

// optional extras (constructor still accepts just the harness):
const bot2 = new Bot(harness, { seed: 1234 });            // reproducible run
const bot3 = new Bot(harness, { profile: { missChance: 0.15 } }); // knob overrides
```

Conforms to the harness contract: `canvasSizes()`, `targetSizes()`,
`targetPos()`, `getPos()`, `click() -> bool`, and relative `move(dx, dy)`.
All positions treated as top-left corners; the cursor is effectively a point.
Default canvas assumed 300x300 but read dynamically every tick (works with
any size, and with per-teleport target sizes).

## What it models (and where to tune it)

All knobs live in `BOT_DEFAULTS` at the top of `bot.js`; override any of them
through `{ profile: {...} }`.

| Human behaviour | Mechanism | Knobs |
|---|---|---|
| Reaction to a teleport | lognormal RT (~235 ms median) + slow tail (6%) + rare lapse (1.2%) | `rtMedian`, `rtSigma`, `rtSlow*`, `rtLapse*` |
| Movement time | Fitts' law `T = a + b·log2(D/W + 1)`, coefficients re-drawn with noise **every trial** | `fittsA`, `fittsB` (+Vars) |
| Velocity profile | minimum-jerk (bell-shaped: accelerate, then decelerate) — never constant speed | — |
| Ballistic + corrective phases | primary submovement undershoots ~5% (sometimes overshoots), then 1–2 short corrective submovements | `endErr*`, `lateralSd` |
| Not perfectly straight | gentle lateral bow + noise that scales with speed | `curveMaxFrac`, `moveNoiseFrac` |
| Never perfectly still | 8–12 Hz tremor + slow sway at rest and during holds | `tremorAmp`, `swayAmp` |
| Clicks not pixel-centred | Gaussian aim scatter inside the box + per-instance aim bias | `aimSigmaFrac`, `aimMargin` |
| Occasional missed click | ~5.5% of acquisitions: overshoot past the edge, click, "surprised" pause, re-correct, click | `missChance` |
| Click timing variety | quiet dwell before click; sometimes clicks on the fly (easy targets); mid-move hesitations | `dwellMean/Sd`, `flyChance`, `hesitateChance` |
| Session rhythm | slowly-varying AR(1) tempo; slower warm-up on first acquisitions | `tempoWobble`, `warmup*` |

Each seed is a different "person": tremor frequencies/phases, aim bias, and
all stochastic draws come from a seeded PRNG.

## Generating a dataset

```js
for (let i = 0; i < 200; i++) {
  const bot = new Bot(harness, { seed: 1000 + i });  // one seed ≈ one sample
  bot.enable();
  // ...record trajectories/clicks from your harness...
  bot.disable();
}
```

To control the *difficulty distribution* of your negative samples, also vary
profiles between runs, e.g. cautious people (`rtMedian: 320, fittsB: 190`),
sloppy clickers (`missChance: 0.15, aimSigmaFrac: 0.22`), twitchy players
(`fittsA: 70, fittsB: 110, dwellMean: 50`), tired sessions
(`tempoWobble: 0.15, rtSlowChance: 0.15`).

## Verified behaviour (mock harness, 300x300, 28x28 box)

- Hit-to-hit pace: ~1.0–1.3 s average (range across seeds 0.75–1.9 s), with
  trial-to-trial SD — not a metronome.
- Peak cursor speeds 450–1100 px/s; velocity profile confirmed bell-shaped
  (deciles: 15 13 34 222 480 655 649 436 156 40 px/s).
- Click points scatter around box centre (SD ≈ 2–8 px depending on box size).
- Intentional misses land just 3–5 px outside the box and are always followed
  by a short pause + corrective move + successful re-click.
- Never requests out-of-bounds moves, never emits NaN, `disable()` stops all
  motion within one frame.
- Identical behaviour with float or integer-snapped harness positions
  (it re-anchors on `getPos()` every segment).
- Keeps working when the hit test is stricter than expected (16 px box
  requiring 2 px inset): recovers by re-aiming at the centre.

## Quirks you should know

- It emits `move()` calls once per animation frame (~60 Hz in a browser) —
  that cadence is inherent to any in-page bot. All dynamics are computed from
  absolute time, so trajectories are identical at 30/60/144 Hz.
- `click()` return value: only an explicit `false` counts as a miss. If your
  harness returns `true`/`undefined` but doesn't teleport, the bot notices
  within ~170 ms and recovers; if clicks keep failing it re-aims dead-centre.
- If a teleport lands within 1 px of the old position, the bot treats it as
  "still there" (anti-jitter) and re-verifies instead of reacting.
- A watchdog tick keeps it alive at ~2.5 Hz if `requestAnimationFrame`
  stalls (hidden tab, headless host); in Node (no rAF) it uses `setTimeout`.
- Per-tick exceptions are caught and logged, never thrown into your page.
