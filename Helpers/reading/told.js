// What the person said about the score of a match. In the database it is kept the way they said it,
// always [you, opponent]; the video reader knows the two as near and far and gets it as told.json
// (NetCordML/match/told.py).
//
//   match.scoring            { zero, start: [you, opponent], game, to, result: [[you, opponent], ...], scores: { rallyId: [you, opponent] } }
//                            to: how many points win a game, 21 or 15; null when nobody said it
//   match.pointCorrections   { rallyId: 'near' | 'far' | 'none' }     who won it; 'none': it was no point (played again)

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
  if (!aboutRallies) return told;
  const scores = Object.entries(scoring.scores || {}).map(([id, v]) => [id, turn(v, side)]);
  if (scores.length) told.scores = Object.fromEntries(scores);
  const winners = Object.entries(match.pointCorrections || {}).map(([id, who]) => [id, who === NO_POINT ? null : who]);
  if (winners.length) told.winners = Object.fromEntries(winners);
  return told;
}

export const saidSomethingAboutRallies = (match) =>
  Object.keys(match.pointCorrections || {}).length > 0 || Object.keys(match.scoring?.scores || {}).length > 0;
