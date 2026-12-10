// Boot and the one loop. The game is turn-based: every queued keypress is
// one turn, applied as fast as the player types them. Screens: title, play,
// paused, game over, victory.
//
// ?seed=N fixes the pass. ?shot=cover|quest|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createGame, doAction } from './state.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

let state = createGame(seed);
let screen = SCREEN_TITLE;

// Test hook: the play-test driver reads the live state through this.
window.__game = {
  get state() { return state; },
  get screen() { return screen; },
  doAction(action) { return doAction(state, action); },
  newGame(nextSeed) {
    state = createGame(nextSeed);
    screen = SCREEN_TITLE;
  },
};

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce(`Playing. ${state.quest.name}. Find the carved stone in Region 2.`);
  }

  function restart() {
    const nextSeed = (state.seed + 1) >>> 0;
    state = createGame(nextSeed);
    screen = SCREEN_PLAY;
    announce(`A new seed: ${nextSeed}. ${state.quest.name}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WON)) restart();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON)) {
      if (screen === SCREEN_TITLE) startGame();
      else restart();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    if (screen === SCREEN_PLAY) {
      // Drain the queue: each keypress is one turn.
      for (let n = 0; n < 4; n += 1) {
        const action = input.takeAction();
        if (!action) break;
        const before = state.turn;
        const result = doAction(state, action);
        if (result === 'restart') { restart(); break; }
        if (state.turn > before) {
          if (action.type === 'move') audio.step();
          if (action.type === 'flask') audio.strike();
        }
        if (state.dead) { screen = SCREEN_OVER; audio.hurt(); announce(`You died — ${state.deathCause}. Press R for a new seed.`); break; }
        if (state.won) { screen = SCREEN_WON; audio.bell(); announce(`You made it home. Score ${state.score}. Press R for a new seed.`); break; }
      }
    }
    renderer.draw(state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the cold tick unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Pass. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
