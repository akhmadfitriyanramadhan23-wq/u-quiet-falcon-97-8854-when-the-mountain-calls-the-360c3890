// The game itself: state, the turn engine, pickups, trading, the quest,
// the changed pass on the way home, and death. One player action is one
// turn: the player acts, then every enemy acts, then the cold ticks.
import { ECONOMY, GEAR, LEVELS, PLAYER } from './config.js';
import { createRandom, randInt } from './rng.js';
import { buildMap, regionCold, regionOf, tilePassable } from './map.js';
import { pickQuest } from './quest.js';
import { makeEnemy, spawnEnemies, enemyTurn } from './entities.js';
import { adjacentEnemy, dropLure, playerStrike, throwFlask } from './combat.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** A fresh run for `seed`. */
export function createGame(seed) {
  const rng = createRandom(seed);
  const quest = pickQuest(rng);
  const map = buildMap(rng, quest.kind);
  const enemies = spawnEnemies(rng, map.tiles, quest.kind);
  const p = map.places.player;
  const state = {
    seed, rng, quest,
    tiles: map.tiles, gaps: map.gaps, places: map.places,
    enemies,
    player: {
      x: p.x, y: p.y, dirX: 0, dirY: -1,
      hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      warmth: PLAYER.maxWarmth, stamina: PLAYER.maxStamina,
      xp: 0, level: 1, shards: 0, shardsEarned: 0,
      flasks: 1, tonics: 1, lures: 2,
      gear: { lantern: false, boots: false, rope: false, charm: false },
      stunned: 0,
    },
    turn: 0, kills: 0,
    log: [],
    clueFound: false, questDone: false, returning: false,
    dead: false, deathCause: '', deathRegion: 0,
    won: false, score: 0,
    tradeOpen: false, lure: null, banner: '',
    visited: new Set([1]), collapsed: [], shortcut: null,
    changedAt: 0, lastAttacker: null, lastAttackerTurn: -99,
  };
  state.log.push(`Seed ${seed} — ${quest.name}.`);
  state.log.push('Find the carved stone in Hollow Stair (Region 2). It tells the truth.');
  state.log.push('Move: hjkl / arrows. Wait: .  Use: e  Flask: f  Tonic: u  Lure: l');
  return state;
}

export function tileAt(state, x, y) {
  if (x < 0 || x >= state.tiles[0].length || y < 0 || y >= state.tiles.length) return '#';
  return state.tiles[y][x];
}

function setTile(state, x, y, ch) {
  state.tiles[y][x] = ch;
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.x === x && e.y === y) || null;
}

export function playerRegion(state) {
  return regionOf(state.player.x, state.player.y);
}

function pushLog(state, msg) {
  state.log.push(msg);
  if (state.log.length > 40) state.log.shift();
}

function gainXp(state, n) {
  const p = state.player;
  p.xp += n;
  while (p.level < LEVELS.length && p.xp >= LEVELS[p.level]) {
    p.level += 1;
    p.maxHp += 5;
    p.hp = Math.min(p.maxHp, p.hp + 5);
    pushLog(state, `LEVEL ${p.level}! +5 max HP, +1 damage. The mountain respects you a little more.`);
  }
}

/** Remove an enemy, pay its XP, and check the beast quest. */
export function killEnemy(state, e, cause) {
  state.enemies = state.enemies.filter((x) => x !== e);
  state.kills += 1;
  pushLog(state, `${e.name} falls (${cause}). +${e.xp} XP.`);
  gainXp(state, e.xp);
  if (e.kind === 'beast' && state.quest.kind === 'beast' && !state.questDone) {
    completeQuest(state);
  }
}

function hurtPlayer(state, dmg, cause) {
  const p = state.player;
  p.hp -= dmg;
  if (p.hp <= 0) {
    p.hp = 0;
    state.dead = true;
    state.deathCause = cause;
    state.deathRegion = playerRegion(state);
    state.score = computeScore(state);
    pushLog(state, `You die — ${cause}.`);
  }
}

function computeScore(state) {
  const p = state.player;
  return p.shardsEarned + state.kills * 10 + (state.questDone ? 100 : 0)
    + (state.won ? 150 : 0) + p.level * 25;
}

/** The quest is done: the pass changes behind you and the road home opens. */
function completeQuest(state) {
  state.questDone = true;
  state.returning = true;
  pushLog(state, state.quest.doneText);
  pushLog(state, 'THE PASS HAS CHANGED — rockfalls block the old road. Get home to Pine Gate.');
  state.banner = 'THE PASS HAS CHANGED';
  state.changedAt = state.turn;
  applyReturnChange(state);
}

/**
 * The return journey: rockfalls collapse old passages, fog spreads, new
 * foes move in — and a goat-track opens as a shortcut. The map is visibly
 * different on the way back.
 */
function applyReturnChange(state) {
  const rng = state.rng;
  // Rockfalls: collapse six of the twelve passages — but never one whose
  // loss would seal a region off: the region graph must stay connected,
  // or the road home could vanish with the player on the wrong side of it.
  const edges = state.gaps.map((g) => {
    const vertical = g.x === 20 || g.x === 40;
    const a = vertical ? regionOf(g.x - 1, g.y) : regionOf(g.x, g.y - 1);
    const b = vertical ? regionOf(g.x + 1, g.y) : regionOf(g.x, g.y + 1);
    return { g, a, b };
  });
  const connected = (removed) => {
    const adj = new Map();
    for (let n = 1; n <= 9; n += 1) adj.set(n, []);
    for (const e of edges) {
      if (removed.has(e.g)) continue;
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    const seen = new Set([1]);
    const queue = [1];
    while (queue.length > 0) {
      const n = queue.shift();
      for (const m of adj.get(n)) {
        if (!seen.has(m)) { seen.add(m); queue.push(m); }
      }
    }
    return seen.size === 9;
  };
  const order = [...edges];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const fallen = new Set();
  for (const e of order) {
    if (fallen.size >= 6) break;
    const trial = new Set(fallen);
    trial.add(e.g);
    if (connected(trial)) fallen.add(e.g);
  }
  for (const g of fallen) {
    setTile(state, g.x, g.y, '#');
    state.collapsed.push(g);
  }
  // Fog spreads through the middle regions.
  let fog = 0;
  for (let i = 0; i < 300 && fog < 12; i += 1) {
    const x = randInt(rng, 2, 57);
    const y = randInt(rng, 12, 32);
    if (tileAt(state, x, y) === '.') { setTile(state, x, y, '"'); fog += 1; }
  }
  // New foes move into the changed pass.
  const freeSpot = (region) => {
    const rx = (region - 1) % 3;
    const ry = Math.floor((region - 1) / 3);
    const x0 = rx * 20;
    const y0 = ry === 0 ? 0 : ry === 1 ? 11 : 22;
    const h = ry === 2 ? 12 : 11;
    for (let i = 0; i < 80; i += 1) {
      const x = randInt(rng, x0 + 1, x0 + 18);
      const y = randInt(rng, y0 + 1, y0 + h - 2);
      if (tileAt(state, x, y) === '.' && !enemyAt(state, x, y)) return { x, y };
    }
    return null;
  };
  for (const [kind, region] of [['brigand', 5], ['wolf', 6], ['imp', 7]]) {
    const spot = freeSpot(region);
    if (spot) state.enemies.push(makeEnemy(kind, spot.x, spot.y));
  }
  // A goat-track opens: a new cut through the wall between regions 4 and 5.
  for (let i = 0; i < 40; i += 1) {
    const y = randInt(rng, 12, 21);
    if (tileAt(state, 20, y) === '#') {
      setTile(state, 20, y, '.');
      state.shortcut = { x: 20, y };
      break;
    }
  }
  pushLog(state, 'Rockfalls thunder down. Fog rolls in. New shapes move in the dark — but a goat-track opens east.');
}

function nearCampfire(state) {
  const p = state.player;
  for (const c of state.places.campfires) {
    if (Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) <= 1) return true;
  }
  return false;
}

function nearTile(state, ch) {
  const p = state.player;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (tileAt(state, p.x + dx, p.y + dy) === ch) return { x: p.x + dx, y: p.y + dy };
    }
  }
  return null;
}

/** The cold, the curse and the campfire, after every player action. */
function endTurn(state) {
  const p = state.player;
  const region = playerRegion(state);
  state.visited.add(region);
  // Campfire warmth beats the cold.
  if (nearCampfire(state)) {
    p.warmth = clamp(p.warmth + 8, 0, PLAYER.maxWarmth);
    p.hp = clamp(p.hp + 4, 0, p.maxHp);
    if (state.turn % 5 === 0) pushLog(state, 'The campfire warms you (+8 warmth, +4 HP).');
  } else {
    const drain = Math.max(0, regionCold(region) - (p.gear.lantern ? 1 : 0));
    p.warmth = clamp(p.warmth - drain, 0, PLAYER.maxWarmth);
    if (p.warmth === 0) {
      hurtPlayer(state, 2, 'frozen by the mountain cold');
      if (!state.dead) pushLog(state, 'You are FREEZING — find a campfire or drink a tonic!');
    } else if (p.warmth <= 25 && state.turn % 4 === 0) {
      pushLog(state, `You shiver (warmth ${p.warmth}) — cold hands miss more often.`);
    }
  }
  // The bell-curse gnaws at the charmless near the Frozen Chapel.
  const bell = state.places.bell;
  if (bell && !p.gear.charm && Math.max(Math.abs(bell.x - p.x), Math.abs(bell.y - p.y)) <= 4) {
    hurtPlayer(state, 1, 'the bell-curse');
    if (state.turn % 3 === 0) pushLog(state, 'The Ninth Bell tolls in your bones (-1 HP). The Warding Charm would still it.');
  }
  // Enemies act.
  const ctx = {
    player: p, rng: state.rng, gear: p.gear, lure: state.lure,
    log: (m) => pushLog(state, m),
    hurtPlayer: (d, cause, src) => {
      if (src) {
        state.lastAttacker = src.id;
        state.lastAttackerTurn = state.turn;
      }
      hurtPlayer(state, d, `slain by ${src ? src.name : cause}`);
    },
    killEnemy: (e, cause) => killEnemy(state, e, cause),
    tileAt: (x, y) => tileAt(state, x, y),
    canStep: (x, y, self) => {
      const t = tileAt(state, x, y);
      if (t === '#' || t === 'T' || t === 'o' || t === 'H' || t === '=') return false;
      if (enemyAt(state, x, y) && enemyAt(state, x, y) !== self) return false;
      if (p.x === x && p.y === y) return false;
      return true;
    },
  };
  for (const e of [...state.enemies]) {
    if (state.dead) break;
    const line = enemyTurn(e, ctx);
    if (line && !state.dead) pushLog(state, line);
  }
  if (state.lure) {
    state.lure.turns -= 1;
    if (state.lure.turns <= 0) state.lure = null;
  }
  // The way home ends the run.
  if (!state.dead && state.returning && playerRegion(state) === 1) {
    state.won = true;
    state.score = computeScore(state);
    pushLog(state, 'Pine Gate. Home. The mountain lets you go — this time.');
  }
}

function pickUpTile(state) {
  const p = state.player;
  const tile = tileAt(state, p.x, p.y);
  if (tile === '*') {
    const n = 1 + Math.floor(state.rng() * 3);
    p.shards += n;
    p.shardsEarned += n;
    setTile(state, p.x, p.y, '.');
    pushLog(state, `You pocket ${n} ember-shard${n > 1 ? 's' : ''} (${p.shards} total).`);
  } else if (tile === ':') {
    if (!state.clueFound) {
      state.clueFound = true;
      pushLog(state, state.quest.clue);
      pushLog(state, 'The clue is true. Trust it — it names the real place.');
    }
  } else if (tile === '%') {
    setTile(state, p.x, p.y, '.');
    pushLog(state, 'The Ember Relic is yours.');
    if (state.quest.kind === 'relic') completeQuest(state);
  } else if (tile === 'L' || tile === 'J' || tile === 'R' || tile === 'C') {
    const key = { L: 'lantern', J: 'boots', R: 'rope', C: 'charm' }[tile];
    p.gear[key] = true;
    setTile(state, p.x, p.y, '.');
    const g = GEAR[key];
    pushLog(state, `You take the ${g.name}. ${g.text}.`);
  } else if (tile === '^') {
    setTile(state, p.x, p.y, '.');
    hurtPlayer(state, 5, 'a spike trap in the dark');
    pushLog(state, p.gear.lantern
      ? 'A spike trap snaps shut under you! -5 HP. You saw it — the lantern shows every trap — and stepped on it anyway.'
      : 'A spike trap snaps shut under you! -5 HP. The Ember Lantern would have shown it.');
  }
}

/** Move one step; sliding on ice, bumping enemies to strike. */
function doMove(state, dx, dy) {
  const p = state.player;
  p.dirX = dx;
  p.dirY = dy;
  const nx = p.x + dx;
  const ny = p.y + dy;
  const foe = enemyAt(state, nx, ny);
  if (foe) {
    if (p.stamina < 2) {
      pushLog(state, 'Too tired to strike — wait (.) to catch your breath.');
      return false;
    }
    p.stamina -= 2;
    const line = playerStrike(state, foe);
    pushLog(state, line);
    if (foe.hp <= 0) killEnemy(state, foe, 'your strike');
    return true;
  }
  const tile = tileAt(state, nx, ny);
  if (!tilePassable(tile, p.gear)) {
    if (tile === '=') pushLog(state, 'A chasm gapes below. The Rope of Nine Knots would cross it.');
    else if (tile === 'H') pushLog(state, 'Hod the Trader nods. Press E to trade.');
    else pushLog(state, 'Blocked — rock, pine or boulder.');
    return false;
  }
  p.x = nx;
  p.y = ny;
  // Walking is free: stamina pays for strikes, not steps, so you never
  // arrive at a fight too tired to swing. Waiting restores stamina.
  // Ice without boots: slide one extra cell in the same direction.
  if (tile === '~' && !p.gear.boots) {
    const sx = p.x + dx;
    const sy = p.y + dy;
    const sTile = tileAt(state, sx, sy);
    if (tilePassable(sTile, p.gear) && !enemyAt(state, sx, sy)) {
      p.x = sx;
      p.y = sy;
      pushLog(state, 'You SLIDE on the ice — Frostbite Boots would grip it.');
    }
  }
  pickUpTile(state);
  return true;
}

function doInteract(state) {
  const p = state.player;
  const trader = nearTile(state, 'H');
  if (trader) {
    state.tradeOpen = true;
    pushLog(state, "Hod: 'Flasks, tonics, a stronger heart — all for shards, friend.' (1/2/3 buy, 0 close)");
    return true;
  }
  const altar = nearTile(state, 'Y');
  if (altar) {
    if (p.shards >= ECONOMY.altarPrice) {
      p.shards -= ECONOMY.altarPrice;
      p.hp = clamp(p.hp + ECONOMY.altarHeal, 0, p.maxHp);
      p.warmth = clamp(p.warmth + ECONOMY.altarWarmth, 0, PLAYER.maxWarmth);
      pushLog(state, `The shrine takes ${ECONOMY.altarPrice} shards — +${ECONOMY.altarHeal} HP, +${ECONOMY.altarWarmth} warmth.`);
    } else {
      pushLog(state, `The shrine asks ${ECONOMY.altarPrice} shards. You have ${p.shards}.`);
    }
    return true;
  }
  const bell = nearTile(state, 'O');
  if (bell) {
    if (state.quest.kind !== 'curse') {
      pushLog(state, 'The Ninth Bell hangs silent. It is not your quest — but its cold bites.');
      return true;
    }
    if (p.gear.charm) {
      pushLog(state, 'You raise the Warding Charm and ring the bell once. Silence falls like snow.');
      completeQuest(state);
    } else {
      hurtPlayer(state, 6, 'the bell-curse');
      pushLog(state, 'The bell CURSES you for touching it uncharmed! -6 HP. Find the Warding Charm (Region 7).');
    }
    return true;
  }
  pushLog(state, 'Nothing to use here.');
  return false;
}

function doTrade(state, item) {
  const p = state.player;
  if (item === 'close') {
    state.tradeOpen = false;
    pushLog(state, "Hod: 'The pass waits for no one.'");
    return true;
  }
  const price = { flask: ECONOMY.flaskPrice, tonic: ECONOMY.tonicPrice, heart: ECONOMY.maxHpPrice }[item];
  if (p.shards < price) {
    pushLog(state, `Hod: '${price} shards, friend. You carry ${p.shards}.'`);
    return false;
  }
  p.shards -= price;
  if (item === 'flask') { p.flasks += 1; pushLog(state, `Bought an ember flask (${p.flasks} now). Fire beats the Beast — remember the carving.`); }
  if (item === 'tonic') { p.tonics += 1; pushLog(state, `Bought a warmth tonic (${p.tonics} now).`); }
  if (item === 'heart') { p.maxHp += 5; p.hp = clamp(p.hp + 5, 0, p.maxHp); pushLog(state, 'Hod straps a second heart-guard on you. +5 max HP.'); }
  return true;
}

/**
 * Apply one player action. Returns true when a turn passes (enemies move,
 * the cold ticks). Actions: move {dx,dy}, wait, interact, flask, tonic,
 * lure, trade {item}, restart.
 */
export function doAction(state, action) {
  if (state.dead || state.won) {
    if (action.type === 'restart') return 'restart';
    return false;
  }
  if (state.tradeOpen) {
    if (action.type === 'trade') return doTrade(state, action.item);
    if (action.type === 'interact') return doTrade(state, 'close');
    pushLog(state, 'Hod waits: 1 flask, 2 tonic, 3 heart — or 0 to walk away.');
    return false;
  }
  const p = state.player;
  if (p.stunned > 0) {
    p.stunned -= 1;
    pushLog(state, 'You flinch — Ghor’s roar still rings in your ears. (turn lost)');
    state.turn += 1;
    endTurn(state);
    return true;
  }
  let consumed = false;
  if (action.type === 'move') consumed = doMove(state, action.dx, action.dy);
  else if (action.type === 'wait') {
    p.stamina = clamp(p.stamina + 3, 0, PLAYER.maxStamina);
    // Consecutive waits log once: a log full of "You wait" tells nobody anything.
    const last = state.log[state.log.length - 1] || '';
    if (!last.startsWith('You wait')) pushLog(state, 'You wait, catch your breath, listen to the mountain.');
    consumed = true;
  } else if (action.type === 'interact') consumed = doInteract(state);
  else if (action.type === 'flask') {
    const result = throwFlask(state);
    pushLog(state, result.line);
    if (result.killed) killEnemy(state, result.killed, 'flask');
    consumed = result.line.startsWith('The flask') || result.line.startsWith('Ember-flame');
  } else if (action.type === 'tonic') {
    if (p.tonics <= 0) { pushLog(state, 'No warmth tonics left — buy more from Hod.'); }
    else if (p.warmth >= PLAYER.maxWarmth) { pushLog(state, 'You are already warm. Save the tonic.'); }
    else {
      p.tonics -= 1;
      p.warmth = clamp(p.warmth + ECONOMY.tonicWarmth, 0, PLAYER.maxWarmth);
      pushLog(state, `You drink a warmth tonic. +${ECONOMY.tonicWarmth} warmth.`);
      consumed = true;
    }
  } else if (action.type === 'lure') {
    const line = dropLure(state);
    pushLog(state, line);
    consumed = line.startsWith('You drop');
  }
  if (consumed) {
    state.turn += 1;
    endTurn(state);
  }
  return consumed;
}
