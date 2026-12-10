// Emberfall Pass — every tuning number, colour, name and text table in one place.
// The playfield is a fixed 1280x720 logical area: a 60x34 ASCII map on the left
// (960 px) and a dense HUD panel on the right (320 px). The renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const MAP = { cols: 60, rows: 34, cellW: 16, cellH: 20, x0: 0, y0: 40 };
export const HUD = { x0: 960, width: 320 };

export const TITLE = 'EMBERFALL PASS';
export const SUBTITLE = 'When the Mountain Calls';

// Nine regions in a 3x3 grid. Region number = row * 3 + col + 1.
export const REGIONS = [
  { name: 'Pine Gate',          blurb: 'where every climb begins' },
  { name: 'Hollow Stair',      blurb: 'steps worn by older boots' },
  { name: 'Ember Shelf',       blurb: 'warm stone, old fires' },
  { name: 'Frostbite Crossing', blurb: 'a frozen stream, slick ice' },
  { name: "Hod's Rest",        blurb: 'the trader keeps a fire' },
  { name: 'The Rope Cut',      blurb: 'a chasm splits the trail' },
  { name: 'Frozen Chapel',     blurb: 'the Ninth Bell hangs here' },
  { name: 'The Grey Veil',     blurb: 'fog that swallows sound' },
  { name: 'Ashen Shrine',      blurb: 'the ninth stair ends here' },
];

// The four named gear pieces. Each one gates a named danger.
export const GEAR = {
  lantern: { key: 'lantern', name: 'Ember Lantern', glyph: 'L', region: 3,
    text: 'burns the fog away, shows hidden traps, warms the cold' },
  boots: { key: 'boots', name: 'Frostbite Boots', glyph: 'J', region: 4,
    text: 'grip the frozen stream — no more sliding on the ice' },
  rope: { key: 'rope', name: 'Rope of Nine Knots', glyph: 'R', region: 6,
    text: 'cross the chasm at the Rope Cut' },
  charm: { key: 'charm', name: 'Warding Charm', glyph: 'C', region: 7,
    text: 'still the bell-curse; steadies you against the Beast' },
};

// Enemy kinds: glyph, name, hp, damage, xp, bark (shown when it notices you),
// and intent text shown in the tactics panel while it stands next to you.
export const ENEMIES = {
  wolf: { glyph: 'w', name: 'Crag Wolf', hp: 8, dmg: 4, xp: 8, range: 5,
    bark: 'A crag wolf snarls from the rocks — hungry, patient.',
    intent: 'will LUNGE two steps, then bite' },
  imp: { glyph: 'i', name: 'Frost Imp', hp: 6, dmg: 3, xp: 6, range: 5,
    bark: 'A frost imp giggles and shakes snow from its shoulders.',
    intent: 'will THROW a frost bolt (range 4)' },
  bat: { glyph: 'b', name: 'Stone Bat', hp: 5, dmg: 2, xp: 5, range: 4,
    bark: 'A stone bat drops from the dark, wings like dry leaves.',
    intent: 'will FLIT — moves unpredictably' },
  brigand: { glyph: 'B', name: 'Mountain Brigand', hp: 14, dmg: 5, xp: 14, range: 5,
    bark: '"Toll or blood," the brigand says, hefting his cudgel.',
    intent: 'will STRIKE — blocks every other turn' },
  beast: { glyph: 'M', name: 'Ghor the Hollow Beast', hp: 30, dmg: 7, xp: 40, range: 7,
    bark: 'GHOR THE HOLLOW BEAST rises — the mountain itself growls.',
    intent: 'will MAUL — fears ember-flame, not steel' },
};

export const PLAYER = {
  maxHp: 30, maxWarmth: 100, maxStamina: 20,
  baseDamage: 5, hitChance: 0.9, coldHitChance: 0.65,
};

// Level thresholds: xp needed to reach the next level (level 1 starts at 0).
export const LEVELS = [0, 20, 45, 80, 130, 200];

export const ECONOMY = {
  flaskPrice: 6, tonicPrice: 5, maxHpPrice: 20,
  altarPrice: 8, flaskDamage: 8, beastFlaskDamage: 16,
  tonicWarmth: 40, altarHeal: 10, altarWarmth: 30,
};

export const PALETTE = {
  backdrop: '#0d0f14',
  mapBg: '#10141c',
  titleBar: '#171c26',
  hudBg: '#12161f',
  hudLine: '#232a38',
  wall: '#8a7a5a',
  floor: '#5a6b7a',
  meadow: '#3f6b4f',
  tree: '#5da271',
  boulder: '#7d8590',
  ice: '#7fc4e8',
  chasm: '#05070a',
  fog: '#2c3547',
  trap: '#e5534b',
  shard: '#f2c94c',
  fire: '#ff8c42',
  altar: '#c9a86a',
  clue: '#e8e0d0',
  gear: '#ffd23f',
  trader: '#ff9ecf',
  player: '#ffd23f',
  enemy: '#ff6b5e',
  beast: '#ff3b30',
  text: '#e8e0d0',
  muted: '#8b93a3',
  dim: '#5c6470',
  hp: '#e5534b',
  warmth: '#ff8c42',
  stamina: '#5da271',
  xp: '#6b8cae',
  accent: '#ff8c42',
  good: '#7fd08a',
  bad: '#ff6b5e',
};

export const FONT_MAP = '15px "Courier New", ui-monospace, monospace';
export const FONT_HUD = '12px "Courier New", ui-monospace, monospace';
export const FONT_HUD_BOLD = 'bold 12px "Courier New", ui-monospace, monospace';
export const FONT_TITLE = 'bold 20px "Courier New", ui-monospace, monospace';

export const CREDITS = 'ASCII art original — drawn in code, no external assets. Emberfall Pass (c) 2026';
