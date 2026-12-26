// What the person said about a match: the score, who won a rally, what a stroke was. In the database a score is kept
// the way they said it, always [you, opponent]; the video reader knows the two as near and far and gets it as
// told.json (NetCordML/match/told.py).
//
//   match.scoring            { zero, start: [you, opponent], game, to, result: [[you, opponent], ...], scores: { rallyId: [you, opponent] } }
//                            to: how many points win a game, 21 or 15; null when nobody said it
//   match.pointCorrections   { rallyId: 'near' | 'far' | 'none' }     who won it; 'none': it was no point (played again)
//   match.strokeCorrections  { '61.73:near': { name, hand } }         what a stroke was: the second of the video at which who hit it.
//                            hand: forehand, backhand or round (the head); null: nothing said about it

export const NO_POINT = 'none';
const MOST_AT = { 21: 30, 15: 21 }; // how many points win a game: how many a player can have in the end
const MOST = 30;

const turn = ([you, opponent], side) => (side === 'far' ? [opponent, you] : [you, opponent]);
export const forPlayer = turn; // [near, far] -> [you, opponent]: the same turn

const points = (v) => Number.isInteger(v) && v >= 0 && v <= MOST;
const isPair = (v) => Array.isArray(v) && v.length === 2 && v.every(points);
const given = (v) => v !== undefined && v !== null && v !== '';

// Can a game end like this? To 21: 21-19, 22-20 and 30-29, not 21-20.
function canEnd([a, b], to) {
  const [high, ahead] = [Math.max(a, b), Math.abs(a - b)];
  return high === to ? ahead >= 2 : high > to && high <= MOST_AT[to] && (ahead === 2 || (ahead === 1 && high === MOST_AT[to]));
}

// What came with a request -> { scoring } or { error }, a sentence for the person.
export function readScoring(raw, before = {}) {
  let said = raw;
  if (typeof raw === 'string') {
    try {
      said = JSON.parse(raw);
    } catch {
      said = null;
    }
  }
  if (!said || typeof said !== 'object') return { scoring: before || {} };
  const scoring = { ...(before || {}) };
  if ('zero' in said) scoring.zero = typeof said.zero === 'boolean' ? said.zero : null;
  if ('start' in said) {
    if (given(said.start) && !isPair(said.start)) return { error: `A score is two numbers from 0 to ${MOST}.` };
    scoring.start = given(said.start) ? said.start : null;
  }
  if ('game' in said) scoring.game = [1, 2, 3].includes(said.game) ? said.game : null;
  if ('to' in said) scoring.to = said.to in MOST_AT ? Number(said.to) : null;
  if ('result' in said) {
    const result = (Array.isArray(said.result) ? said.result : []).filter(given);
    if (result.length > 3 || !result.every(isPair)) return { error: `The result of a game is two numbers from 0 to ${MOST}.` };
    if (result.some(([a, b]) => a === b)) return { error: 'A game cannot end in a draw.' };
    scoring.result = result;
  }
  if ('scores' in said) {
    const scores = Object.entries(said.scores || {}).filter(([, v]) => given(v));
    if (!scores.every(([id, v]) => /^\d+$/.test(id) && isPair(v))) return { error: `A score is two numbers from 0 to ${MOST}.` };
    scoring.scores = Object.fromEntries(scores);
  }
  const wrong = scoring.to && (scoring.result || []).find((r) => !canEnd(r, scoring.to));
  if (wrong) return { error: `A game to ${scoring.to} cannot end ${wrong.join('–')}.` };
  if (scoring.zero === true) scoring.start = null;
  return { scoring };
}

// The names of strokes the reader knows (NetCordML/rally/strokes.py, KIND).
const STROKES = [
  'short serve', 'drive serve', 'flick serve', 'high serve', 'smash', 'half smash', 'drop', 'clear', 'net shot', 'cross net', 'tap',
  'lift', 'flat lift', 'push', 'attacking push', 'drive', 'block', 'cross block',
];
const HANDS = ['forehand', 'backhand', 'round'];
const SAME = 0.25; // s: the same hit; read again, it can have moved by a picture or two
const MOST_STROKES = 200; // in one request

// [{ t, by, name, hand }], added to what was said before -> { strokeCorrections } or { error }. Neither name nor hand: taken back.
export function readStrokes(said, before = {}) {
  if (!Array.isArray(said) || !said.length || said.length > MOST_STROKES) return { error: 'Which stroke was it?' };
  const strokeCorrections = { ...before };
  for (const { t, by, name = null, hand = null } of said.map((s) => s || {})) {
    if (!Number.isFinite(t) || t < 0 || !['near', 'far'].includes(by)) return { error: 'Which stroke was it?' };
    if (name !== null && !STROKES.includes(name)) return { error: `A stroke is one of: ${STROKES.join(', ')}.` };
    if (hand !== null && !HANDS.includes(hand)) return { error: `It is one of: ${HANDS.join(', ')}.` };
    for (const key of Object.keys(strokeCorrections)) {
      const [sec, who] = key.split(':');
      if (who === by && Math.abs(sec - t) <= SAME) delete strokeCorrections[key];
    }
    if (name || hand) strokeCorrections[`${t.toFixed(2)}:${by}`] = { name, hand };
  }
  return { strokeCorrections };
}

// told.json. aboutRallies: also what was said about single rallies; they are known by a number
// that can change when the video is read again (corrections.js moves them).
export function toldFor(match, { aboutRallies = true } = {}) {
  const side = match.playerSide || 'near';
  const scoring = match.scoring || {};
  const told = {};
  if (typeof scoring.zero === 'boolean') told.zero = scoring.zero;
  if (scoring.start) told.start = turn(scoring.start, side);
  if (scoring.game) told.game = scoring.game;
  if (scoring.to) told.to = scoring.to;
  if (scoring.result?.length) told.result = scoring.result.map((r) => turn(r, side));
  const strokes = Object.entries(match.strokeCorrections || {}).map(([key, s]) => ({ t: Number(key.split(':')[0]), by: key.split(':')[1], ...s }));
  if (strokes.length) told.strokes = strokes.sort((a, b) => a.t - b.t);
  if (!aboutRallies) return told;
  const scores = Object.entries(scoring.scores || {}).map(([id, v]) => [id, turn(v, side)]);
  if (scores.length) told.scores = Object.fromEntries(scores);
  const winners = Object.entries(match.pointCorrections || {}).map(([id, who]) => [id, who === NO_POINT ? null : who]);
  if (winners.length) told.winners = Object.fromEntries(winners);
  return told;
}

export const saidSomethingAboutRallies = (match) =>
  Object.keys(match.pointCorrections || {}).length > 0 || Object.keys(match.scoring?.scores || {}).length > 0;
