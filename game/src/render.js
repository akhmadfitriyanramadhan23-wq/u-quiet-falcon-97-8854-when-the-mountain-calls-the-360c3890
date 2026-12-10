// Drawing only: the game state and the current screen in, pixels out. The
// map is drawn as ASCII characters on a canvas grid; the right-hand HUD panel
// (~25% of the screen) carries the seed, the nine regions, the quest and its
// clue, the gear, the vitals, the economy, the tactics box, the log, the
// legend, the objective and the credits line — all readable at thumbnail size.
import { FIELD, FONT_HUD, FONT_HUD_BOLD, FONT_MAP, FONT_TITLE, HUD, MAP, PALETTE, CREDITS } from './config.js';
import { regionName } from './map.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TILE_COLORS = {
  '#': PALETTE.wall, '.': PALETTE.floor, ',': PALETTE.meadow,
  T: PALETTE.tree, o: PALETTE.boulder, '~': PALETTE.ice,
  '=': '#1c2733', '"': PALETTE.fog, '^': PALETTE.trap,
  '*': PALETTE.shard, '&': PALETTE.fire, Y: PALETTE.altar,
  O: '#d8cfae', ':': PALETTE.clue, '%': PALETTE.gear,
  L: PALETTE.gear, J: PALETTE.gear, R: PALETTE.gear, C: PALETTE.gear,
  H: PALETTE.trader,
};

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line.length > 0) {
      lines.push(line);
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

function bar(value, max, width) {
  const filled = Math.round((Math.max(0, value) / Math.max(1, max)) * width);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, font, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(font)) fonts.set(font, font);
    context.font = fonts.get(font);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function tileVisible(state, x, y) {
    const tile = state.tiles[y][x];
    if (tile === '"' && !state.player.gear.lantern) return false;
    return true;
  }

  function drawMap(state) {
    const p = state.player;
    context.fillStyle = PALETTE.mapBg;
    context.fillRect(0, MAP.y0, MAP.cols * MAP.cellW, MAP.rows * MAP.cellH);
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const tile = state.tiles[y][x];
        const cx = x * MAP.cellW + MAP.cellW / 2;
        const cy = MAP.y0 + y * MAP.cellH + MAP.cellH / 2;
        // Fog without a lantern is a blind dark cell; a hidden trap looks
        // like plain floor until the lantern (or your boots) find it.
        if (tile === '"' && !p.gear.lantern) {
          context.fillStyle = '#141a26';
          context.fillRect(x * MAP.cellW, MAP.y0 + y * MAP.cellH, MAP.cellW, MAP.cellH);
          continue;
        }
        let ch = tile;
        let color = TILE_COLORS[tile] || PALETTE.text;
        if (tile === '^') {
          const near = Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= 1;
          if (!p.gear.lantern && !near) { ch = '.'; color = PALETTE.floor; }
        }
        if (tile === '&') {
          context.fillStyle = 'rgba(255,140,66,0.18)';
          context.fillRect(x * MAP.cellW, MAP.y0 + y * MAP.cellH, MAP.cellW, MAP.cellH);
        }
        if (tile === '%' || tile === 'L' || tile === 'J' || tile === 'R' || tile === 'C' || tile === ':') {
          context.fillStyle = 'rgba(255,210,63,0.12)';
          context.fillRect(x * MAP.cellW, MAP.y0 + y * MAP.cellH, MAP.cellW, MAP.cellH);
        }
        text(ch, cx, cy, FONT_MAP, color, 'center', 'middle');
      }
    }
    // Enemies (hidden in fog without a lantern, like everything else there).
    for (const e of state.enemies) {
      if (!tileVisible(state, e.x, e.y)) continue;
      const cx = e.x * MAP.cellW + MAP.cellW / 2;
      const cy = MAP.y0 + e.y * MAP.cellH + MAP.cellH / 2;
      text(e.glyph, cx, cy, FONT_MAP, e.kind === 'beast' ? PALETTE.beast : PALETTE.enemy, 'center', 'middle');
    }
    // The adventurer.
    const cx = p.x * MAP.cellW + MAP.cellW / 2;
    const cy = MAP.y0 + p.y * MAP.cellH + MAP.cellH / 2;
    context.fillStyle = 'rgba(255,210,63,0.25)';
    context.fillRect(p.x * MAP.cellW, MAP.y0 + p.y * MAP.cellH, MAP.cellW, MAP.cellH);
    text('@', cx, cy, FONT_MAP, PALETTE.player, 'center', 'middle');
  }

  function drawTitleBar(state) {
    context.fillStyle = PALETTE.titleBar;
    context.fillRect(0, 0, FIELD.width, MAP.y0);
    const region = state ? regionOfPlayer(state) : 1;
    text('EMBERFALL PASS', 10, 26, FONT_HUD_BOLD, PALETTE.accent);
    if (state) {
      text(`Seed ${state.seed}  ·  Turn ${state.turn}  ·  Region ${region}/9 ${regionName(region)}`, 170, 26, FONT_HUD, PALETTE.text);
      const obj = state.returning
        ? 'RETURN TO PINE GATE (Region 1)!'
        : state.questDone ? 'Quest done — head home!' : state.quest.name;
      text(obj, FIELD.width - 10, 26, FONT_HUD_BOLD, state.returning ? PALETTE.bad : PALETTE.good, 'right');
    }
  }

  function section(x, y, title) {
    text(title, x, y, FONT_HUD_BOLD, PALETTE.accent);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(x, y + 4, HUD.width - 16, 1);
    return y + 17;
  }

  function drawMinimap(state, x, y) {
    const cell = 26;
    const region = regionOfPlayer(state);
    for (let r = 0; r < 9; r += 1) {
      const cx = x + (r % 3) * cell;
      const cy = y + Math.floor(r / 3) * 18;
      const n = r + 1;
      if (n === region) {
        context.fillStyle = PALETTE.accent;
        context.fillRect(cx, cy, cell - 3, 16);
        text(String(n), cx + (cell - 3) / 2, cy + 12, FONT_HUD_BOLD, '#10141c', 'center');
      } else {
        context.fillStyle = state.visited.has(n) ? PALETTE.good : PALETTE.dim;
        context.fillRect(cx, cy, cell - 3, 16);
        text(String(n), cx + (cell - 3) / 2, cy + 12, FONT_HUD, '#10141c', 'center');
      }
      if (state.clueFound && state.quest.kind === 'relic' && n === 9) text('*', cx + cell - 6, cy + 5, FONT_HUD_BOLD, PALETTE.gear);
      if (state.clueFound && state.quest.kind === 'curse' && n === 7) text('*', cx + cell - 6, cy + 5, FONT_HUD_BOLD, PALETTE.gear);
      if (state.clueFound && state.quest.kind === 'beast' && n === 9) text('*', cx + cell - 6, cy + 5, FONT_HUD_BOLD, PALETTE.gear);
    }
    text('9 regions — * = quest target', x + 3 * cell + 4, y + 12, FONT_HUD, PALETTE.muted);
    return y + 3 * 18 + 4;
  }

  function drawHud(state) {
    const x = HUD.x0 + 8;
    const w = HUD.width - 16;
    const maxChars = 42;
    context.fillStyle = PALETTE.hudBg;
    context.fillRect(HUD.x0, 0, HUD.width, FIELD.height);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(HUD.x0, 0, 1, FIELD.height);
    let y = 14;
    const p = state.player;
    const region = regionOfPlayer(state);

    y = section(x, y, 'REGION');
    text(`${region}/9 — ${regionName(region)}`, x, y, FONT_HUD_BOLD, PALETTE.text);
    y += 14;
    text(state.quest && regionName(region) ? regionBlurb(region) : '', x, y, FONT_HUD, PALETTE.muted);
    y += 16;
    y = drawMinimap(state, x, y);

    y = section(x, y, 'QUEST — ' + state.quest.short);
    for (const line of wrapText(state.quest.name + (state.questDone ? ' — DONE!' : ''), maxChars)) {
      text(line, x, y, FONT_HUD_BOLD, state.questDone ? PALETTE.good : PALETTE.text);
      y += 14;
    }
    const clueLine = state.clueFound ? 'CLUE: ' + state.quest.clueShort : 'CLUE: not found — seek the carved stone, Region 2.';
    for (const line of wrapText(clueLine, maxChars)) {
      text(line, x, y, FONT_HUD, state.clueFound ? PALETTE.gear : PALETTE.muted);
      y += 14;
    }
    y += 2;

    y = section(x, y, 'GEAR — gates the dangers');
    for (const key of ['lantern', 'boots', 'rope', 'charm']) {
      const g = gearDef(key);
      const has = p.gear[key];
      text(`${has ? '[x]' : '[ ]'} ${g.name}`, x, y, FONT_HUD, has ? PALETTE.good : PALETTE.muted);
      y += 14;
    }

    y = section(x, y, 'VITALS');
    text(`HP  ${bar(p.hp, p.maxHp, 16)} ${p.hp}/${p.maxHp}`, x, y, FONT_HUD, PALETTE.hp);
    y += 14;
    text(`WRM ${bar(p.warmth, 100, 16)} ${p.warmth}`, x, y, FONT_HUD, PALETTE.warmth);
    y += 14;
    text(`STM ${bar(p.stamina, 20, 16)} ${p.stamina}`, x, y, FONT_HUD, PALETTE.stamina);
    y += 14;
    text(`Lv ${p.level}  XP ${p.xp}/${levelTarget(p.level)}`, x, y, FONT_HUD, PALETTE.xp);
    y += 14;
    text(`Shards ${p.shards}  Flask ${p.flasks}  Tonic ${p.tonics}  Lure ${p.lures}`, x, y, FONT_HUD, PALETTE.shard);
    y += 16;

    // The tactics box: the nearest adjacent enemy, its intent, and the real
    // choice — strike, burn, lure, or step away.
    const foe = adjacentFoe(state);
    if (foe) {
      y = section(x, y, 'TACTICS — ' + foe.name.toUpperCase());
      text(`${foe.name}  HP ${foe.hp}/${foe.maxHp}`, x, y, FONT_HUD_BOLD, PALETTE.enemy);
      y += 14;
      for (const line of wrapText('It ' + foe.intent + '.', maxChars)) {
        text(line, x, y, FONT_HUD, PALETTE.muted);
        y += 14;
      }
      text('[bump] Strike  [F] Flask  [L] Lure', x, y, FONT_HUD_BOLD, PALETTE.text);
      y += 14;
      text('[.] Wait & rest  [move away] Retreat', x, y, FONT_HUD, PALETTE.muted);
      y += 16;
    }

    y = section(x, y, 'LOG');
    const tail = state.log.slice(-6);
    for (const msg of tail) {
      for (const line of wrapText(msg, maxChars)) {
        text(line, x, y, FONT_HUD, PALETTE.muted);
        y += 13;
        if (y > FIELD.height - 96) break;
      }
      if (y > FIELD.height - 96) break;
    }

    // Objective, legend and credits pinned to the bottom.
    const by = FIELD.height - 84;
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(x, by - 8, w, 1);
    const obj = state.returning
      ? 'OBJECTIVE: RETURN to Pine Gate (Region 1)!'
      : state.questDone ? 'OBJECTIVE: head home to Pine Gate.'
      : 'OBJECTIVE: ' + state.quest.goal;
    let oy = by + 6;
    for (const line of wrapText(obj, maxChars)) {
      text(line, x, oy, FONT_HUD_BOLD, state.returning ? PALETTE.bad : PALETTE.good);
      oy += 14;
    }
    text('# wall  T pine  ~ ice  = chasm  " fog', x, by + 38, FONT_HUD, PALETTE.dim);
    text('^ trap  * shard  & fire  Y shrine  @ you', x, by + 52, FONT_HUD, PALETTE.dim);
    text('ASCII art original — no external assets.', x, by + 68, FONT_HUD, PALETTE.dim);
  }

  function regionBlurb(n) {
    const blurbs = {
      1: 'where every climb begins', 2: 'steps worn by older boots',
      3: 'warm stone, old fires', 4: 'a frozen stream, slick ice',
      5: 'the trader keeps a fire', 6: 'a chasm splits the trail',
      7: 'the Ninth Bell hangs here', 8: 'fog that swallows sound',
      9: 'the ninth stair ends here',
    };
    return blurbs[n] || '';
  }

  function gearDef(key) {
    const names = {
      lantern: { name: 'Ember Lantern' }, boots: { name: 'Frostbite Boots' },
      rope: { name: 'Rope of Nine Knots' }, charm: { name: 'Warding Charm' },
    };
    return names[key];
  }

  function levelTarget(level) {
    const targets = [0, 20, 45, 80, 130, 200, 999];
    return targets[level] || 999;
  }

  function adjacentFoe(state) {
    const p = state.player;
    let best = null;
    let bestD = 99;
    for (const e of state.enemies) {
      const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
      if (d <= 1 && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  function regionOfPlayer(state) {
    return Math.min(2, Math.floor(state.player.x / 20)) + (state.player.y < 11 ? 0 : state.player.y < 22 ? 3 : 6) + 1;
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 24;
    const height = 150 + lines.length * lineH;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = '#171c26';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.accent;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 52, FONT_TITLE, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 100 + i * lineH, FONT_HUD, PALETTE.text, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, FONT_HUD_BOLD, PALETTE.gear, 'center');
  }

  const MOUNTAIN = [
    '          /\\          ',
    '         /  \\    /\\   ',
    '        / /\\ \\  /  \\  ',
    '       / /  \\ \\/ /\\ \\ ',
    '      /_/____\\_\\/_\\_\\',
  ];

  /** Paint one frame: the title bar, the map, the HUD, then any overlay. */
  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTitleBar(state);
    if (state) drawMap(state);
    if (state) drawHud(state);
    if (state && state.banner && state.turn - state.changedAt < 15 && screen === SCREEN_PLAY) {
      context.fillStyle = 'rgba(229,83,75,0.9)';
      context.fillRect(240, 44, 480, 26);
      text(state.banner + ' — the road home is not the road you came by', 480, 62, FONT_HUD_BOLD, '#fff', 'center');
    }
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(13,15,20,0.82)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      for (let i = 0; i < MOUNTAIN.length; i += 1) {
        text(MOUNTAIN[i], FIELD.width / 2, 128 + i * 24, 'bold 22px "Courier New", monospace', PALETTE.fire, 'center');
      }
      drawPanel('EMBERFALL PASS',
        ['When the Mountain Calls — an ASCII roguelike.',
         'Nine regions. One quest. One @. The pass changes behind you.',
         'Move hjkl / arrows · Wait . · Use e · Flask f · Tonic u · Lure l',
         'Warmth falls as you climb. Shards buy flasks from Hod.',
         CREDITS],
        'Press Enter or click to begin', PALETTE.accent);
    } else if (screen === SCREEN_OVER && state) {
      const p = state.player;
      drawPanel('YOU DIED',
        [`Cause: ${state.deathCause}`,
         `Region ${state.deathRegion} — ${regionName(state.deathRegion)} · Turn ${state.turn}`,
         `Loot: ${p.shardsEarned} ember-shards · ${state.kills} foes slain · Level ${p.level}`,
         `Score: ${state.score} · Seed ${state.seed}`,
         state.questDone ? 'The quest was done — the mountain still took you.' : `Quest: ${state.quest.name} — unfinished.`],
        'Press R to try a new seed', PALETTE.bad);
    } else if (screen === SCREEN_WON && state) {
      const p = state.player;
      drawPanel('THE MOUNTAIN LETS YOU GO',
        [`${state.quest.name} — complete.`,
         `You carried it home to Pine Gate in ${state.turn} turns.`,
         `Loot: ${p.shardsEarned} ember-shards · ${state.kills} foes slain · Level ${p.level}`,
         `Score: ${state.score} · Seed ${state.seed}`,
         CREDITS],
        'Press R to climb a new seed', PALETTE.good);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The mountain waits. The cold does not.'], 'Press P to resume', PALETTE.muted);
    } else if (state && state.tradeOpen) {
      drawPanel("HOD'S WARES",
        [`1 — Ember flask  ·  ${6} shards  (burns the Beast twice as hard)`,
         `2 — Warmth tonic  ·  ${5} shards  (+40 warmth)`,
         `3 — Heart-guard  ·  ${20} shards  (+5 max HP)`,
         `You carry ${state.player.shards} shards.`,
         'The shrine nearby takes 8 shards for +10 HP and +30 warmth.'],
        'Press 1 / 2 / 3 to buy, 0 to walk away', PALETTE.shard);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
