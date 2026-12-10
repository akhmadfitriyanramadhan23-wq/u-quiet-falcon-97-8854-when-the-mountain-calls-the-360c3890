// Enemies: spawning, intents and the one-turn AI. Each kind has a pattern
// a player can read and play around: the wolf lunges every third turn, the
// imp throws frost bolts at range, the bat flits at random, the brigand
// blocks every other turn, and the beast mauls — and can frighten the
// charmless into losing a turn.
import { ENEMIES } from './config.js';
import { regionRect } from './map.js';
import { randInt, randPick, shuffle } from './rng.js';

let enemyId = 1;

/** Make one enemy of `kind` at (x, y). */
export function makeEnemy(kind, x, y) {
  const def = ENEMIES[kind];
  return {
    id: enemyId += 1, kind, x, y,
    glyph: def.glyph, name: def.name,
    hp: def.hp, maxHp: def.hp, dmg: def.dmg, xp: def.xp, range: def.range,
    intent: def.intent, bark: def.bark,
    turn: 0, blocking: false, lured: 0, noticed: false,
  };
}

/** Spawn the pass's enemies: wolves, imps, bats and brigands spread over the
 *  regions, plus Ghor in the Ashen Shrine when the quest is the beast. */
export function spawnEnemies(rng, tiles, questKind) {
  const enemies = [];
  const free = (region) => {
    const r = regionRect(region);
    for (let i = 0; i < 80; i += 1) {
      const x = randInt(rng, r.x0 + 1, r.x1 - 1);
      const y = randInt(rng, r.y0 + 1, r.y1 - 1);
      const t = tiles[y][x];
      if (t === '.' || t === ',') return { x, y };
    }
    return null;
  };
  const plan = [
    ['wolf', 2], ['wolf', 4], ['wolf', 6], ['wolf', 8],
    ['imp', 5], ['imp', 7], ['imp', 8],
    ['bat', 3], ['bat', 6], ['bat', 9],
    ['brigand', 5], ['brigand', 7],
  ];
  for (const [kind, region] of plan) {
    const spot = free(region);
    if (spot) enemies.push(makeEnemy(kind, spot.x, spot.y));
  }
  if (questKind === 'beast') {
    const spot = free(9);
    if (spot) enemies.push(makeEnemy('beast', spot.x, spot.y));
  } else {
    const spot = free(9);
    if (spot) enemies.push(makeEnemy('brigand', spot.x, spot.y));
  }
  return enemies;
}

function chebyshev(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * One enemy's turn. `ctx` carries the shared helpers: canStep(x, y) for the
 * enemy, the player, the rng, the log and the lure. Returns an event string
 * for the log, or null.
 */
export function enemyTurn(e, ctx) {
  e.turn += 1;
  const p = ctx.player;
  const d = chebyshev(e, p);
  const inRange = d <= e.range;

  if (!e.noticed && inRange) {
    e.noticed = true;
    ctx.log(e.bark);
  }
  if (!inRange) return null;

  // A lured enemy walks toward the bait instead of the player.
  const target = ctx.lure && e.lured > 0 ? ctx.lure : p;
  if (e.lured > 0) e.lured -= 1;

  // The imp throws a frost bolt from range instead of closing in.
  if (e.kind === 'imp' && d >= 2 && d <= 4) {
    ctx.hurtPlayer(e.dmg, 'frost bolt', e);
    p.warmth = Math.max(0, p.warmth - 6);
    return `${e.name} hurls a frost bolt! -${e.dmg} HP, -6 warmth.`;
  }

  // Adjacent: attack (the brigand blocks every other turn instead).
  if (d <= 1) {
    if (e.kind === 'brigand' && e.turn % 2 === 0) {
      e.blocking = true;
      return `${e.name} raises his shield — he will block the next blow.`;
    }
    e.blocking = false;
    let dmg = e.dmg;
    if (e.kind === 'beast' && !ctx.gear.charm && ctx.rng() < 0.25) {
      ctx.player.stunned = 1;
      return `Ghor's roar freezes your blood — you FLINCH and lose your next turn!`;
    }
    if (e.kind === 'wolf' && e.turn % 3 === 0) dmg += 2;
    ctx.hurtPlayer(dmg, e.name, e);
    const extra = e.kind === 'wolf' && e.turn % 3 === 0 ? ' (lunging bite!)' : '';
    return `${e.name} hits you for ${dmg}.${extra}`;
  }

  // Step toward the target: the wolf lunges two steps every third turn, the
  // bat flits at random half the time, the rest close in one step.
  let steps = 1;
  if (e.kind === 'wolf' && e.turn % 3 === 0) steps = 2;
  for (let s = 0; s < steps; s += 1) {
    let dx = 0;
    let dy = 0;
    if (e.kind === 'bat' && ctx.rng() < 0.5) {
      dx = randPick(ctx.rng, [-1, 0, 1]);
      dy = randPick(ctx.rng, [-1, 0, 1]);
    } else {
      dx = Math.sign(target.x - e.x);
      dy = Math.sign(target.y - e.y);
    }
    const options = shuffle(ctx.rng, [
      { x: e.x + dx, y: e.y + dy },
      { x: e.x + dx, y: e.y },
      { x: e.x, y: e.y + dy },
    ]);
    let moved = false;
    for (const o of options) {
      if (ctx.canStep(o.x, o.y, e)) {
        e.x = o.x;
        e.y = o.y;
        moved = true;
        break;
      }
    }
    if (!moved) break;
    // A lured enemy that steps onto the bait triggers any trap there.
    if (ctx.lure && e.x === ctx.lure.x && e.y === ctx.lure.y && ctx.tileAt(e.x, e.y) === '^') {
      e.hp -= 8;
      ctx.log(`${e.name} steps on the hidden trap by your lure! -8 HP.`);
      if (e.hp <= 0) ctx.killEnemy(e, 'trap');
      break;
    }
  }
  return null;
}
