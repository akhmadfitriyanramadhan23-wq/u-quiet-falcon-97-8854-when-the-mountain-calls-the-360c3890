// Map generation: a seeded mountain pass of nine connected regions (3x3).
// Region borders are rock walls with gaps for passages; each region gets its
// own terrain — ice in Frostbite Crossing, fog in the Grey Veil, a chasm
// across the Rope Cut — plus trees, boulders, traps, shards, campfires and
// the named places (clue stone, gear, trader, altar, bell, relic shrine).
import { MAP, REGIONS } from './config.js';
import { randInt, shuffle } from './rng.js';

// Region rectangles: three columns of 20, rows of 11, 11 and 12.
export function regionRect(n) {
  const rx = (n - 1) % 3;
  const ry = Math.floor((n - 1) / 3);
  const y0 = ry === 0 ? 0 : ry === 1 ? 11 : 22;
  const h = ry === 2 ? 12 : 11;
  return { x0: rx * 20, y0, x1: rx * 20 + 19, y1: y0 + h - 1 };
}

/** Region number (1-9) of a map cell. */
export function regionOf(x, y) {
  const rx = Math.min(2, Math.floor(x / 20));
  const ry = y < 11 ? 0 : y < 22 ? 1 : 2;
  return ry * 3 + rx + 1;
}

export function regionName(n) {
  return REGIONS[n - 1].name;
}

function inBounds(x, y) {
  return x >= 0 && x < MAP.cols && y >= 0 && y < MAP.rows;
}

/** A random floor tile inside region `n` (not on a border), or null. */
function randomFloorIn(rng, tiles, n, tries = 60) {
  const r = regionRect(n);
  for (let i = 0; i < tries; i += 1) {
    const x = randInt(rng, r.x0 + 1, r.x1 - 1);
    const y = randInt(rng, r.y0 + 1, r.y1 - 1);
    if (tiles[y][x] === '.') return { x, y };
  }
  return null;
}

/**
 * Build the pass for `seed`. Returns { tiles, gaps, places } where tiles is a
 * 34-row array of 60-char strings, gaps is the list of passage tiles (the
 * return journey can collapse some of them), and places names the special
 * tiles: clue, trader, altar, bell, relic, campfires and each gear piece.
 */
export function buildMap(rng, questKind) {
  const tiles = [];
  for (let y = 0; y < MAP.rows; y += 1) {
    tiles.push(new Array(MAP.cols).fill('.'));
  }
  const set = (x, y, ch) => { if (inBounds(x, y)) tiles[y][x] = ch; };
  const get = (x, y) => (inBounds(x, y) ? tiles[y][x] : '#');

  // Outer wall.
  for (let x = 0; x < MAP.cols; x += 1) { set(x, 0, '#'); set(x, MAP.rows - 1, '#'); }
  for (let y = 0; y < MAP.rows; y += 1) { set(0, y, '#'); set(MAP.cols - 1, y, '#'); }

  // Inner region borders: walls, then two gaps per shared border.
  const gaps = [];
  const borders = [];
  for (const x of [20, 40]) for (let y = 1; y < MAP.rows - 1; y += 1) borders.push({ x, y, vertical: true });
  for (const y of [11, 22]) for (let x = 1; x < MAP.cols - 1; x += 1) borders.push({ x, y, vertical: false });
  for (const b of borders) set(b.x, b.y, '#');
  // One passage gap per shared border, so every adjacent pair of regions
  // connects exactly once and the pass reads as nine rooms with doors.
  const pickGap = (spots) => {
    shuffle(rng, spots);
    return spots[0];
  };
  const vBands = [[2, 10], [12, 21], [23, 32]];
  const hBands = [[2, 19], [21, 39], [41, 58]];
  for (const x of [20, 40]) {
    for (const [lo, hi] of vBands) {
      const spots = [];
      for (let y = lo; y <= hi; y += 1) spots.push(y);
      const y = pickGap(spots);
      set(x, y, '.');
      gaps.push({ x, y });
    }
  }
  for (const y of [11, 22]) {
    for (const [lo, hi] of hBands) {
      const spots = [];
      for (let x = lo; x <= hi; x += 1) spots.push(x);
      const x = pickGap(spots);
      set(x, y, '.');
      gaps.push({ x, y });
    }
  }

  // Meadow patches: soft green blobs for texture.
  for (let i = 0; i < 26; i += 1) {
    const cx = randInt(rng, 2, MAP.cols - 3);
    const cy = randInt(rng, 2, MAP.rows - 3);
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (get(cx + dx, cy + dy) === '.' && rng() < 0.6) set(cx + dx, cy + dy, ',');
      }
    }
  }

  // Ice field across Frostbite Crossing (region 4): the direct line is slick.
  const ice = regionRect(4);
  for (let y = ice.y0 + 3; y <= ice.y0 + 6; y += 1) {
    for (let x = ice.x0 + 3; x <= ice.x1 - 3; x += 1) {
      if (get(x, y) === '.' || get(x, y) === ',') set(x, y, '~');
    }
  }

  // Fog bank across the Grey Veil (region 8): the direct line is blind.
  const fog = regionRect(8);
  for (let y = fog.y0 + 3; y <= fog.y0 + 7; y += 1) {
    for (let x = fog.x0 + 2; x <= fog.x1 - 2; x += 1) {
      if (get(x, y) === '.' || get(x, y) === ',') set(x, y, '"');
    }
  }

  // Chasm band across the Rope Cut (region 6): the only way south is the rope.
  const cut = regionRect(6);
  for (let y = cut.y0 + 5; y <= cut.y0 + 6; y += 1) {
    for (let x = cut.x0 + 1; x <= cut.x1 - 1; x += 1) {
      if (get(x, y) === '.' || get(x, y) === ',') set(x, y, '=');
    }
  }

  // Trees and boulders, scattered but never on a passage gap (a tree on
  // the one gap between two regions would seal the region shut) or a
  // special tile.
  const gapSet = new Set(gaps.map((g) => `${g.x},${g.y}`));
  const scatter = (ch, count) => {
    let placed = 0;
    for (let i = 0; i < count * 4 && placed < count; i += 1) {
      const x = randInt(rng, 1, MAP.cols - 2);
      const y = randInt(rng, 1, MAP.rows - 2);
      if (gapSet.has(`${x},${y}`)) continue;
      if (get(x, y) === '.' || get(x, y) === ',') { set(x, y, ch); placed += 1; }
    }
  };
  scatter('T', 34);
  scatter('o', 20);

  // Spike traps: hidden until the lantern (or standing next to one).
  // Never on a passage gap: a one-wide door must stay walkable.
  let traps = 0;
  for (let i = 0; i < 200 && traps < 18; i += 1) {
    const x = randInt(rng, 1, MAP.cols - 2);
    const y = randInt(rng, 1, MAP.rows - 2);
    if (gapSet.has(`${x},${y}`)) continue;
    if (get(x, y) === '.') { set(x, y, '^'); traps += 1; }
  }

  // Ember shards: the pass's currency, lying on the trail.
  let shards = 0;
  for (let i = 0; i < 300 && shards < 30; i += 1) {
    const x = randInt(rng, 1, MAP.cols - 2);
    const y = randInt(rng, 1, MAP.rows - 2);
    if (get(x, y) === '.') { set(x, y, '*'); shards += 1; }
  }

  // A gap is only a passage if you can stand beside it: clear the tiles
  // immediately on either side of every gap (a tree there seals the door
  // as surely as a wall in it).
  for (const g of gaps) {
    const vertical = g.x === 20 || g.x === 40;
    const sides = vertical
      ? [[g.x - 1, g.y], [g.x + 1, g.y]]
      : [[g.x, g.y - 1], [g.x, g.y + 1]];
    for (const [x, y] of sides) {
      const t = get(x, y);
      if (t === 'T' || t === 'o' || t === '^' || t === '#') set(x, y, '.');
    }
  }

  // Named places.
  const places = { campfires: [], gear: {} };
  const put = (region, ch) => {
    const p = randomFloorIn(rng, tiles, region);
    if (!p) return null;
    set(p.x, p.y, ch);
    return p;
  };
  places.clue = put(2, ':');
  places.trader = put(5, 'H');
  places.altar = put(5, 'Y');
  places.bell = put(7, 'O');
  places.relic = questKind === 'relic' ? put(9, '%') : null;
  for (const region of [1, 5, 8]) {
    const p = put(region, '&');
    if (p) places.campfires.push(p);
  }
  // Gear: lantern in Ember Shelf, boots in Frostbite Crossing, rope in the
  // north half of the Rope Cut (reachable before the chasm), charm in the
  // Frozen Chapel.
  const gearSpots = { lantern: 3, boots: 4, rope: 6, charm: 7 };
  for (const [key, region] of Object.entries(gearSpots)) {
    let p = null;
    if (key === 'rope') {
      const r = regionRect(6);
      for (let i = 0; i < 60 && !p; i += 1) {
        const x = randInt(rng, r.x0 + 1, r.x1 - 1);
        const y = randInt(rng, r.y0 + 1, r.y0 + 4);
        if (tiles[y][x] === '.') p = { x, y };
      }
    } else {
      p = randomFloorIn(rng, tiles, region);
    }
    if (p) {
      const glyph = { lantern: 'L', boots: 'J', rope: 'R', charm: 'C' }[key];
      set(p.x, p.y, glyph);
      places.gear[key] = p;
    }
  }

  // Player starts at Pine Gate's campfire side, on open floor.
  const start = regionRect(1);
  let player = { x: start.x0 + 3, y: start.y0 + 5 };
  for (let i = 0; i < 40 && get(player.x, player.y) !== '.'; i += 1) {
    player = { x: randInt(rng, start.x0 + 1, start.x1 - 1), y: randInt(rng, start.y0 + 1, start.y1 - 1) };
  }
  places.player = player;

  return { tiles, gaps, places };
}

/** Can the player step onto this tile with the gear they carry? */
export function tilePassable(tile, gear) {
  switch (tile) {
    case '#': case 'T': case 'o': case 'H': return false;
    case '=': return !!gear.rope;
    default: return true;
  }
}

/** Is this tile a hazard the player should think about? */
export function tileHazard(tile) {
  if (tile === '~') return 'ice';
  if (tile === '=') return 'chasm';
  if (tile === '"') return 'fog';
  if (tile === '^') return 'trap';
  return null;
}

/** Warmth drain per turn in a region: the higher you climb, the colder it
 *  gets — but a full bar of warmth should carry you between campfires, so
 *  the climb pressures you without ever stranding you. */
export function regionCold(region) {
  if (region <= 6) return 1;
  return 2;
}
