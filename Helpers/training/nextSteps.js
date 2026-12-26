// "Work on these three": what would help this player most, out of everything the report found. Three, never more: a list of
// twenty things helps nobody. Two sorts are weighed against each other: what the body does (skills.json) and what costs points
// (the notes of the report). Every step comes with an exercise and with the strokes that show it.
import { LIBRARY } from './library.js';

export const STEPS = 3;
const FROM_SKILL = 2; // at most so many out of the same skill

// what a note of the report is worth next to a measure of the body, which has a weight of its own (NetCordML/skills/build.py),
// and what it is called as something to work on
const NOTE = {
  tired: [16, 'Fast to the end'],
  short_rallies: [15, 'Win the short rallies'],
  long_rallies: [15, 'Win the long rallies'],
  serve_loses: [14, 'Win on your own serve'],
  return_loses: [14, 'Win when you receive'],
  side_bias: [9, 'Cover both sides'],
  ran_more: [8, 'Make the opponent run'],
  rear_court: [8, 'Get behind high shuttles'],
  pushed_back: [8, 'Out of the back corners'],
};
const MISTAKE = 45; // times the share of the lost points

const strokeOf = (point) => point.ending.stroke ?? point.strokes?.at(-1)?.n ?? 0;

function mistakeProof(book, side, key) {
  const points = (book?.points || []).filter((p) => p.point && p.ending.mistake === side && p.ending.family);
  return points.filter((p) => `mistakes_${p.ending.family.replace(/\W+/g, '_')}_${p.ending.kind}` === key).map((p) => ({ rally: p.id, n: strokeOf(p) }));
}

// The points that were lost on the own serve or when receiving, each with the stroke it is about.
const LOST_ON = { serve_loses: { n: 0, own: true }, return_loses: { n: 1, own: false } };

function lostOn(book, side, key) {
  const about = LOST_ON[key];
  if (!about) return [];
  return (book?.points || [])
    .filter((p) => p.point && p.winner && p.winner !== side && p.server && (p.server === side) === about.own && p.strokes.length > about.n)
    .map((p) => ({ rally: p.id, n: about.n }));
}

const lostBy = (book, side) => (book?.points || []).filter((p) => p.point && p.winner && p.winner !== side).length;

// The candidates of one match with their weights, the most important first.
export function candidates({ player, notes = [], book, side }) {
  const rows = (player?.work || []).map((w) => ({
    key: w.key, sort: 'body', skill: w.skill, title: w.name, say: w.say, weight: w.weight ?? 10, points: w.points, value: w.value, best: w.best, unit: w.unit, proof: w.proof || [],
  }));
  const lost = lostBy(book, side);
  for (const n of notes) {
    if (n.tone !== 'watch') continue;
    const mistake = n.key.startsWith('mistakes_');
    const proof = mistake ? mistakeProof(book, side, n.key) : lostOn(book, side, n.key);
    const [weight = 0, title = n.goal || n.title] = mistake ? [lost ? (MISTAKE * proof.length) / lost : 0] : NOTE[n.key] || [];
    if (weight > 0) rows.push({ key: n.key, sort: 'game', skill: mistake ? 'mistakes' : 'game', title, say: n.text, weight: Math.round(weight * 10) / 10, proof });
  }
  return rows.sort((a, b) => b.weight - a.weight);
}

export function pick(rows, most = STEPS) {
  const out = [];
  for (const r of rows) {
    if (out.length < most && out.filter((o) => o.skill === r.skill).length < FROM_SKILL) out.push({ ...r, exercise: LIBRARY[r.key] || null });
  }
  return out;
}

export const nextSteps = (match) => pick(candidates(match));
