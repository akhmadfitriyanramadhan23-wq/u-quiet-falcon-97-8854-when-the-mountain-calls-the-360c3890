// The seed's one quest: recover a relic, break a curse, or drive out a beast.
// The quest is chosen by the seed, and the true clue — a carved stone in
// Hollow Stair — names the real place or weakness, so a player who reads it
// knows exactly where to go and what to bring.
import { randPick } from './rng.js';

export const QUESTS = {
  relic: {
    kind: 'relic',
    name: 'Recover the Ember Relic',
    short: 'RELIC',
    goal: 'Carry the Ember Relic back to Pine Gate.',
    clue: "CARVING: 'The Ember Relic sleeps beneath the Ashen Shrine, where the ninth stair ends — Region 9. Bring it home.'",
    clueShort: 'Relic lies in the Ashen Shrine — Region 9.',
    doneText: 'You lift the Ember Relic. It is warm as a coal. Now — home.',
  },
  curse: {
    kind: 'curse',
    name: 'Break the Curse of the Ninth Bell',
    short: 'CURSE',
    goal: 'Ring the Ninth Bell silent at the Frozen Chapel.',
    clue: "CARVING: 'The Ninth Bell tolls only for the charmed — carry the Warding Charm to the Frozen Chapel, Region 7, and ring it silent.'",
    clueShort: 'Bell in the Frozen Chapel, Region 7 — needs the Warding Charm.',
    doneText: 'The bell sighs once and falls silent. The cold lets go.',
  },
  beast: {
    kind: 'beast',
    name: 'Drive Out Ghor the Hollow Beast',
    short: 'BEAST',
    goal: 'Slay Ghor the Hollow Beast in the Ashen Shrine.',
    clue: "CARVING: 'Ghor fears ember-flame, not steel — burn him with ember flasks. His lair: the Ashen Shrine, Region 9.'",
    clueShort: 'Ghor lairs in Region 9 — burn him with ember flasks.',
    doneText: 'Ghor falls, hollow no longer. The pass can breathe again.',
  },
};

/** Pick the seed's quest: relic, curse or beast, by the seed alone. */
export function pickQuest(rng) {
  const kind = randPick(rng, ['relic', 'curse', 'beast']);
  return QUESTS[kind];
}
