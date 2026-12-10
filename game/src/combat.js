// Combat: the player's strike, the ember flask and the lure. A strike is a
// bump — step into an enemy to hit it. Accuracy falls when you are freezing,
// so warmth is a combat stat, not just a meter. The flask burns hardest
// against the Beast, which is exactly what the clue tells you.
import { ECONOMY, PLAYER } from './config.js';

/** The player's bump attack against enemy `e`. Returns the log line. */
export function playerStrike(state, e) {
  const p = state.player;
  const cold = p.warmth <= 25;
  const chance = cold ? PLAYER.coldHitChance : PLAYER.hitChance;
  if (state.rng() >= chance) {
    return cold
      ? `You swing, shivering — and MISS ${e.name}. (warmth ${p.warmth}: cold hands!)`
      : `You swing and MISS ${e.name}.`;
  }
  let dmg = PLAYER.baseDamage + (state.player.level - 1);
  if (e.blocking) {
    dmg = Math.max(1, Math.floor(dmg / 2));
    e.blocking = false;
    e.hp -= dmg;
    return `You strike ${e.name} through his raised shield — ${dmg} (blocked, halved).`;
  }
  e.hp -= dmg;
  return `You strike ${e.name} for ${dmg}.`;
}

/** Throw an ember flask at the nearest adjacent enemy. Returns the log
 *  line and, when the throw kills, the enemy — the caller removes it, pays
 *  its XP and checks the beast quest. */
export function throwFlask(state) {
  const p = state.player;
  if (p.flasks <= 0) return { line: 'No ember flasks left — buy more from Hod.', killed: null };
  const target = adjacentEnemy(state);
  if (!target) return { line: 'No enemy close enough to burn — get next to one first.', killed: null };
  p.flasks -= 1;
  const dmg = target.kind === 'beast' ? ECONOMY.beastFlaskDamage : ECONOMY.flaskDamage;
  target.hp -= dmg;
  const line = target.kind === 'beast'
    ? `Ember-flame engulfs Ghor — ${dmg}! The clue was right: he fears fire, not steel.`
    : `The flask bursts over ${target.name} — ${dmg} burning damage.`;
  return { line, killed: target.hp <= 0 ? target : null };
}

/** Drop a shard lure on the tile in front of the player (last move direction). */
export function dropLure(state) {
  const p = state.player;
  if (p.lures <= 0) return 'No shard lures left.';
  const x = p.x + p.dirX;
  const y = p.y + p.dirY;
  const tile = (y >= 0 && y < state.tiles.length && x >= 0 && x < state.tiles[0].length) ? state.tiles[y][x] : '#';
  if (tile === '#' || tile === 'T' || tile === 'o' || tile === 'H') return 'No room to drop a lure there.';
  p.lures -= 1;
  state.lure = { x, y, turns: 3 };
  for (const e of state.enemies) {
    if (Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= 6) e.lured = 2;
  }
  return 'You drop a glinting shard lure — nearby foes turn toward it.';
}

/** The enemy adjacent to the player, nearest first, or null. */
export function adjacentEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = 99;
  for (const e of state.enemies) {
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d <= 1 && d < bestD) { best = e; bestD = d; }
  }
  return best;
}
