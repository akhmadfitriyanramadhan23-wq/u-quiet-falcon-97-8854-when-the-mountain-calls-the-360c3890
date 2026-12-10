# Emberfall Pass — When the Mountain Calls

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/akhmadfitriyanramadhan23-wq/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/akhmadfitriyanramadhan23-wq/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Emberfall Pass — an ASCII roguelike: cross nine seeded mountain regions as @, read the carved clue, gather gear that gates the dangers, and bring the quest home through a pass that changes behind you.

## The pass

One seed builds one mountain: nine named regions — Pine Gate, Hollow Stair, Ember Shelf, Frostbite Crossing, Hod's Rest, the Rope Cut, the Frozen Chapel, the Grey Veil and the Ashen Shrine — connected by rock-walled passages, each with its own terrain and danger. The seed also sets exactly one quest: recover the Ember Relic, break the curse of the Ninth Bell, or drive out Ghor the Hollow Beast. A carved stone in Hollow Stair tells the truth about where to go and what to bring; trust it.

## How to play

- **Move:** hjkl, arrow keys, or the numpad (yubn for diagonals). Every step is one turn.
- **Wait:** `.` or Space — catch your breath, restore stamina.
- **Use:** `E` — trade with Hod, pray at a shrine, ring the bell.
- **Ember flask:** `F` — burns any foe, and burns Ghor twice as hard (the carving says so).
- **Warmth tonic:** `T` — +40 warmth. **Shard lure:** `X` — drop a glinting lure; nearby foes walk toward it, even onto a trap.
- **Bump** into a foe to strike it. **Pause:** `P`. **New seed:** `R` after a run ends.

## Gear that gates danger

- **Ember Lantern** (Ember Shelf) — burns the fog away, shows hidden spike traps, warms the cold.
- **Frostbite Boots** (Frostbite Crossing) — grip the frozen stream; without them you slide.
- **Rope of Nine Knots** (the Rope Cut) — the only way across the chasm to the south.
- **Warding Charm** (Frozen Chapel) — stills the bell-curse and steadies you against Ghor's roar.

## Systems that bite each other

Warmth falls as you climb (1–3 per turn, worse higher up); cold hands miss more often, and at zero warmth you freeze. Campfires and tonics warm you; the shrine trades 8 shards for health and warmth. Stamina pays for every strike — walk freely, but rest between blows. Ember-shards buy flasks, tonics and a stronger heart from Hod. Kills pay XP; levels pay max HP and damage. Five foes patrol the pass — Crag Wolf, Frost Imp, Stone Bat, Mountain Brigand and Ghor himself — each with a bark and a readable intent, so every ordinary encounter is a choice: strike, burn, lure, or step away.

Finish the quest and the pass changes behind you: rockfalls collapse old passages, fog rolls in, new foes move in — but a goat-track opens as a shortcut. Walk home to Pine Gate to win. Die, and the mountain reports your cause, your region, your loot and your score.

All art is original ASCII drawn in code; there are no external assets. Sound is a small WebAudio synth, also in code.

## Run it

No build step, no network: everything the game loads is a file under `game/`. Serve it and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly from any static server. `?seed=N` fixes the pass; `?shot=cover|quest|return|end&seed=N` stages a screenshot scene.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=yd8r37m9&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
