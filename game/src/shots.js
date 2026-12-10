// The screenshot scenes behind ?shot=cover|quest|return|end. Each one plays
// the real rules forward from a fresh run, steered by a small autopilot that
// re-plans a breadth-first path every turn (the same passability the player
// lives by), picks up gear and shards, reads the clue, trades with Hod and
// fights — so every frame is what a short game really looks like, and the
// same seed always gives the same frame.
import { doAction, tileAt } from './state.js';
import { tilePassable } from './map.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WON } from './render.js';

const CAPS = { cover: 320, quest: 520, return: 1000, end: 2000 };

/** Breadth-first path from the player to a tile passing `goal(x, y)`. */
function bfs(state, goal, pass) {
  const start = state.player;
  const key = (x, y) => y * 1000 + x;
  const seen = new Set([key(start.x, start.y)]);
  const queue = [{ x: start.x, y: start.y, path: [] }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (goal(cur.x, cur.y)) return cur.path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(key(nx, ny))) continue;
      if (!pass(nx, ny)) continue;
      seen.add(key(nx, ny));
      queue.push({ x: nx, y: ny, path: [...cur.path, { x: nx, y: ny }] });
    }
  }
  return null;
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.x === x && e.y === y) || null;
}

function botPass(state) {
  // Enemies are passable in pathing: stepping onto one is a bump attack,
  // which is how the bot clears a foe standing in a one-wide passage.
  // Traps are avoided when the lantern shows them.
  return (x, y) => {
    const t = tileAt(state, x, y);
    if (t === '^' && state.player.gear.lantern) return false;
    return tilePassable(t, state.player.gear);
  };
}

/** One step toward (tx, ty): walk the BFS path, or strike the foe in the way. */
function stepToward(state, tx, ty) {
  const p = state.player;
  if (p.x === tx && p.y === ty) return true;
  const foe = enemyAt(state, tx, ty);
  const path = bfs(state, (x, y) => x === tx && y === ty, botPass(state));
  if (path && path.length > 0) {
    const next = path[0];
    doAction(state, { type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
    return p.x === tx && p.y === ty;
  }
  if (foe) {
    // Walk next to it, then bump it.
    const near = bfs(state, (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) === 1, botPass(state));
    if (near && near.length > 0) {
      const next = near[0];
      doAction(state, { type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
      return false;
    }
    if (Math.max(Math.abs(p.x - tx), Math.abs(p.y - ty)) === 1) {
      doAction(state, { type: 'move', dx: Math.sign(tx - p.x), dy: Math.sign(ty - p.y) });
    }
    return false;
  }
  return false;
}

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = 999;
  for (const e of state.enemies) {
    const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

function adjacentEnemy(state) {
  const p = state.player;
  return state.enemies.find((e) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1) || null;
}

/** The nearest foe camping within four steps of the player, or null.
 *  `rangedOnly` limits it to frost imps: the one foe whose bolts follow
 *  you to the fire, so walking away never escapes it. */
function camperWithin(state, rangedOnly) {
  const p = state.player;
  let best = null;
  let bestD = 99;
  for (const e of state.enemies) {
    if (rangedOnly && e.kind !== 'imp') continue;
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d <= 4 && d < bestD) { best = e; bestD = d; }
  }
  return best ? { foe: best, d: bestD } : null;
}

/** Fight the foe camping your fire: chase it down, or strike it if it is
 *  already next to you. An imp bolting from range would pin you here. */
function defendFire(state, rangedOnly) {
  const found = camperWithin(state, rangedOnly);
  if (!found) return false;
  if (found.d === 1) return fightAdjacent(state);
  stepToward(state, found.foe.x, found.foe.y);
  return true;
}

/** Warmth guard: drink a tonic when freezing, wait at a campfire otherwise. */
function warmthGuard(state) {
  const p = state.player;
  if (p.warmth < 25 && p.tonics > 0) {
    doAction(state, { type: 'tonic' });
    return true;
  }
  if (p.warmth < 25) {
    const fire = state.places.campfires.find((c) => Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) <= 1);
    if (fire) {
      if (defendFire(state)) return true;
      doAction(state, { type: 'wait' });
      return true;
    }
  }
  if (p.stamina < 3) {
    doAction(state, { type: 'wait' });
    return true;
  }
  return false;
}

/** A foe standing next to the bot gets struck first — the bot fights its
 *  way through the pass instead of walking past teeth. Outnumbered and
 *  hurt, it burns a flask or steps back instead of trading blows. */
function fightAdjacent(state) {
  const p = state.player;
  const foes = state.enemies.filter((e) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1);
  if (foes.length === 0) return false;
  if (foes.length >= 2 && p.flasks > 0) {
    doAction(state, { type: 'flask' });
    return true;
  }
  if (foes.length >= 2 && p.hp < 20) {
    const foe = foes[0];
    const away = [
      { dx: Math.sign(p.x - foe.x), dy: Math.sign(p.y - foe.y) },
      { dx: Math.sign(p.x - foe.x), dy: 0 },
      { dx: 0, dy: Math.sign(p.y - foe.y) },
    ];
    for (const step of away) {
      if (step.dx === 0 && step.dy === 0) continue;
      const t = tileAt(state, p.x + step.dx, p.y + step.dy);
      if (tilePassable(t, p.gear) && !enemyAt(state, p.x + step.dx, p.y + step.dy)) {
        doAction(state, { type: 'move', dx: step.dx, dy: step.dy });
        return true;
      }
    }
  }
  const foe = foes[0];
  if (p.stamina < 2) {
    doAction(state, { type: 'wait' });
    return true;
  }
  doAction(state, { type: 'move', dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
  return true;
}

/** Close with any foe within two steps — the bot defends itself while it
 *  travels, but it does not go looking for trouble it can walk past. */
function engageNearby(state) {
  const p = state.player;
  let best = null;
  let bestD = 99;
  for (const e of state.enemies) {
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d <= 2 && d < bestD) { best = e; bestD = d; }
  }
  if (!best) return false;
  if (bestD === 1) return fightAdjacent(state);
  stepToward(state, best.x, best.y);
  return true;
}

/** The nearest campfire to the player, or null. */
function nearestCampfire(state) {
  const p = state.player;
  let best = null;
  let bestD = 999;
  for (const c of state.places.campfires) {
    const d = Math.abs(c.x - p.x) + Math.abs(c.y - p.y);
    if (d < bestD) { best = c; bestD = d; }
  }
  return best;
}

/** Hurt badly, or freezing: walk to the nearest campfire and warm up by it
 *  until the bleeding stops — but fight anything that follows you there.
 *  Warmth is topped up to nearly full before leaving: the cold between
 *  fires costs more than a half-warm body can pay. */
function healGuard(state) {
  const p = state.player;
  const fire = nearestCampfire(state);
  if (!fire) return false;
  const near = Math.max(Math.abs(fire.x - p.x), Math.abs(fire.y - p.y)) <= 1;
  if (near) {
    // Beside a fire, stay until warm and whole: leaving at half-warmth
    // just means walking back again four steps later.
    if (defendFire(state, false)) return true;
    if (adjacentEnemy(state)) return fightAdjacent(state);
    if (p.warmth < 90 || p.hp < p.maxHp) {
      doAction(state, { type: 'wait' });
      return true;
    }
    return false;
  }
  if (p.hp > 15 && p.warmth >= 50) return false;
  // On the way to the fire, only a bolting imp is worth stopping for: a
  // melee foe is better fought beside the fire, warm and healing.
  if (defendFire(state, true)) return true;
  stepToward(state, fire.x, fire.y);
  return true;
}

/** Drive one plan step; returns true when the step is finished. */
function driveStep(state, step, reckless) {
  const p = state.player;
  // Grudge: whatever hurt you in the last few turns gets hunted down first,
  // before any retreat — a bot that keeps running from a frost imp will
  // never cross the pass. Only a warm, healthy bot holds a grudge: cold or
  // hurt, it retreats to the fire and lets the guards take over.
  if (!reckless && p.hp > 15 && p.warmth >= 30 && state.lastAttacker !== null && state.turn - state.lastAttackerTurn <= 3) {
    const grudge = state.enemies.find((e) => e.id === state.lastAttacker);
    if (grudge) {
      const d = Math.max(Math.abs(grudge.x - p.x), Math.abs(grudge.y - p.y));
      if (d === 1) fightAdjacent(state);
      else stepToward(state, grudge.x, grudge.y);
      return false;
    }
  }
  if (!reckless && warmthGuard(state)) return false;
  // Hurt or freezing, retreat to a fire before picking any fight: an
  // engage-first bot will trade blows while freezing three steps from
  // a campfire. (A foe camping the fire is fought inside healGuard.)
  if (!reckless && step.kind !== 'wait' && step.kind !== 'interact' && step.kind !== 'trade' && healGuard(state)) return false;
  if (!reckless && step.kind !== 'hunt' && step.kind !== 'wait' && engageNearby(state)) return false;
  switch (step.kind) {
    case 'goto': {
      if (fightAdjacent(state)) return false;
      const done = stepToward(state, step.x, step.y);
      return done;
    }
    case 'gotoNear': {
      if (fightAdjacent(state)) return false;
      const near = bfs(state, (x, y) => Math.max(Math.abs(x - step.x), Math.abs(y - step.y)) === 1, botPass(state));
      if (!near) return true;
      if (near.length === 0) return true;
      const next = near[0];
      doAction(state, { type: 'move', dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) });
      return Math.max(Math.abs(p.x - step.x), Math.abs(p.y - step.y)) === 1;
    }
    case 'interact': {
      doAction(state, { type: 'interact' });
      return true;
    }
    case 'trade': {
      if (state.tradeOpen) {
        doAction(state, { type: 'trade', item: step.item });
        doAction(state, { type: 'interact' });
        return true;
      }
      return false;
    }
    case 'hunt': {
      const foe = adjacentEnemy(state);
      if (foe) {
        if (p.stamina < 2) {
          doAction(state, { type: 'wait' });
          return false;
        }
        if (reckless) {
          doAction(state, { type: 'move', dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
        } else if (foe.kind === 'beast' && p.flasks > 0 && foe.hp > 8) {
          doAction(state, { type: 'flask' });
        } else {
          doAction(state, { type: 'move', dx: Math.sign(foe.x - p.x), dy: Math.sign(foe.y - p.y) });
        }
        return false;
      }
      // Hunt the nearest enemy a path can actually reach: the nearest by
      // distance may sit across a chasm the bot cannot cross yet.
      const sorted = [...state.enemies].sort((a, b) =>
        (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)));
      for (const target of sorted) {
        const before = state.turn;
        stepToward(state, target.x, target.y);
        if (state.turn > before) return false;
      }
      return true;
    }
    case 'quest': {
      if (state.questDone) return true;
      if (fightAdjacent(state) && state.quest.kind !== 'beast') return false;
      if (state.quest.kind === 'relic') return stepToward(state, state.places.relic.x, state.places.relic.y);
      if (state.quest.kind === 'curse') {
        const bell = state.places.bell;
        const near = Math.max(Math.abs(p.x - bell.x), Math.abs(p.y - bell.y)) <= 1;
        if (near) {
          doAction(state, { type: 'interact' });
          return state.questDone;
        }
        return stepToward(state, bell.x, bell.y);
      }
      const beast = state.enemies.find((e) => e.kind === 'beast');
      if (!beast) return true;
      const foe = adjacentEnemy(state);
      if (foe && foe.kind === 'beast') {
        if (p.stamina < 2) {
          doAction(state, { type: 'wait' });
          return false;
        }
        if (p.flasks > 0 && beast.hp > 8) doAction(state, { type: 'flask' });
        else doAction(state, { type: 'move', dx: Math.sign(beast.x - p.x), dy: Math.sign(beast.y - p.y) });
        return state.questDone;
      }
      stepToward(state, beast.x, beast.y);
      return false;
    }
    case 'wait': {
      doAction(state, { type: 'wait' });
      step.n -= 1;
      return step.n <= 0;
    }
    default:
      return true;
  }
}

/** Run a plan until it finishes, the stop test fires, or the turn cap hits.
 *  A step that spends three iterations without passing a turn (no path, no
 *  foe in reach) is skipped, so a stuck bot can never spin forever. */
function runPlan(state, plan, cap, stop, reckless = false) {
  let i = 0;
  let stalls = 0;
  let guard = 0;
  while (state.turn < cap && !state.dead && !state.won && guard < 6000) {
    guard += 1;
    if (stop && stop(state)) return;
    if (i >= plan.length) return;
    const before = state.turn;
    const step = plan[i];
    if (driveStep(state, step, reckless)) {
      i += 1;
      stalls = 0;
    } else if (state.turn === before) {
      stalls += 1;
      if (stalls >= 3) {
        i += 1;
        stalls = 0;
      }
    } else {
      stalls = 0;
    }
  }
}

function gearStep(state, key) {
  const spot = state.places.gear[key];
  return spot ? { kind: 'goto', x: spot.x, y: spot.y } : null;
}

function notNull(steps) {
  return steps.filter((s) => s !== null);
}

/**
 * Stage the named scene on a fresh `state` and return the screen to draw.
 * cover: mid-fight, gear in hand, loot half taken, warmth half gone.
 * quest: clue read, standing at the quest's true place.
 * return: quest done, the pass changed, walking the road home.
 * end: a reckless run, played until the mountain takes the climber.
 */
export function stageShot(name, state) {
  const places = state.places;
  if (name === 'cover') {
    const plan = notNull([
      gearStep(state, 'lantern'),
      places.clue ? { kind: 'goto', x: places.clue.x, y: places.clue.y } : null,
      { kind: 'hunt' },
    ]);
    runPlan(state, plan, CAPS.cover, (s) => {
      const foe = adjacentEnemy(s);
      return s.player.gear.lantern && s.clueFound && !!foe && s.player.hp < s.player.maxHp && s.turn > 20;
    });
    // Let the foe land one more blow so the frame shows a real fight.
    const foe = adjacentEnemy(state);
    if (foe && !state.dead) doAction(state, { type: 'wait' });
    return { screen: state.dead ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'quest') {
    const plan = notNull([
      gearStep(state, 'lantern'),
      gearStep(state, 'boots'),
      places.clue ? { kind: 'goto', x: places.clue.x, y: places.clue.y } : null,
    ]);
    // Then stand at the quest's true place without finishing it.
    if (state.quest.kind === 'relic' && places.relic) plan.push({ kind: 'gotoNear', x: places.relic.x, y: places.relic.y });
    if (state.quest.kind === 'curse' && places.bell) plan.push({ kind: 'gotoNear', x: places.bell.x, y: places.bell.y });
    if (state.quest.kind === 'beast') plan.push({ kind: 'hunt' });
    runPlan(state, plan, CAPS.quest, (s) => s.clueFound && s.turn > 30 && !!adjacentEnemy(s) && s.quest.kind === 'beast');
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    const plan = notNull([
      gearStep(state, 'lantern'),
      gearStep(state, 'boots'),
      places.clue ? { kind: 'goto', x: places.clue.x, y: places.clue.y } : null,
      gearStep(state, 'rope'),
      gearStep(state, 'charm'),
      places.trader ? { kind: 'gotoNear', x: places.trader.x, y: places.trader.y } : null,
      { kind: 'interact' },
      { kind: 'trade', item: 'flask' },
      { kind: 'quest' },
      // Walk the road home a little way, through the changed pass.
      { kind: 'goto', x: 30, y: 17 },
      { kind: 'wait', n: 2 },
    ]);
    runPlan(state, plan, CAPS.return, (s) => s.questDone && s.turn - s.changedAt > 12);
    return { screen: state.dead ? SCREEN_OVER : state.won ? SCREEN_WON : SCREEN_PLAY };
  }
  // end: reckless — never heal, never drink, always close with the nearest foe.
  const plan = [{ kind: 'hunt' }];
  runPlan(state, plan, CAPS.end, null, true);
  return { screen: state.dead ? SCREEN_OVER : SCREEN_PLAY };
}
