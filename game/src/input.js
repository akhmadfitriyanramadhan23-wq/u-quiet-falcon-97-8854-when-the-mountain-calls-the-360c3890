// Keyboard and pointer input for a turn-based game. Movement keys (hjkl,
// arrows, numpad) queue one step each; one-shot keys (wait, use, flask,
// tonic, lure, pause, confirm, restart) queue as bit flags and are taken
// once by the loop, so a press between two frames is never lost.
import { doAction } from './state.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const DIRS = {
  KeyH: [-1, 0], ArrowLeft: [-1, 0], Numpad4: [-1, 0],
  KeyL: [1, 0], ArrowRight: [1, 0], Numpad6: [1, 0],
  KeyK: [0, -1], ArrowUp: [0, -1], Numpad8: [0, -1],
  KeyJ: [0, 1], ArrowDown: [0, 1], Numpad2: [0, 1],
  KeyY: [-1, -1], Numpad7: [-1, -1],
  KeyU: [1, -1], Numpad9: [1, -1],
  KeyB: [-1, 1], Numpad1: [-1, 1],
  KeyN: [1, 1], Numpad3: [1, 1],
};
const WAIT = new Set(['Period', 'Space', 'Numpad5']);
const USE = new Set(['KeyE']);
const FLASK = new Set(['KeyF']);
const TONIC = new Set(['KeyT']);
const LURE = new Set(['KeyX']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
// Trade keys are the digit row only: the numpad keys are diagonal moves.
const TRADE_KEYS = { Digit1: 'flask', Digit2: 'tonic', Digit3: 'heart', Digit0: 'close' };

// Note: KeyU is a diagonal move (up-right) and KeyT drinks the tonic, so the
// tonic key is T, not U. The lure key is X (the lure is thrown ahead).

export function createInput(target) {
  const moves = [];
  let actions = 0;
  let oneShots = [];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (DIRS[event.code]) {
      moves.push({ dx: DIRS[event.code][0], dy: DIRS[event.code][1] });
    } else if (WAIT.has(event.code)) {
      oneShots.push({ type: 'wait' });
    } else if (USE.has(event.code)) {
      oneShots.push({ type: 'interact' });
    } else if (FLASK.has(event.code)) {
      oneShots.push({ type: 'flask' });
    } else if (TONIC.has(event.code)) {
      oneShots.push({ type: 'tonic' });
    } else if (LURE.has(event.code)) {
      oneShots.push({ type: 'lure' });
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      actions |= ACTION_RESTART;
    } else if (TRADE_KEYS[event.code]) {
      oneShots.push({ type: 'trade', item: TRADE_KEYS[event.code] });
    } else {
      return;
    }
    event.preventDefault();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The next queued player action, or null when the queue is empty. */
    takeAction() {
      if (moves.length > 0) {
        const m = moves.shift();
        return { type: 'move', dx: m.dx, dy: m.dy };
      }
      if (oneShots.length > 0) return oneShots.shift();
      return null;
    },
    /** The one-shot screen actions (confirm / pause / restart) since last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

// Re-exported so main.js reads one module for the action vocabulary.
export { doAction };
