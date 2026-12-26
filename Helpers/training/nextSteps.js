// "Work on these three": what would help this player most, out of everything the report found. Three, never more: a list of
// twenty things helps nobody. Two sorts are weighed against each other: what the body does (skills.json) and what costs points
// (the notes of the report). Every step comes with an exercise and with the strokes that show it.
import { LIBRARY } from './library.js';

export const STEPS = 3;
const FROM_SKILL = 2; // at most so many out of the same skill

// what a note of the report is worth next to a measure of the body, which has a weight of its own (NetCordML/skills/build.py)
const NOTE = { short_rallies: 15, long_rallies: 15, serve_loses: 14, return_loses: 14, tired: 16, ran_more: 8, rear_court: 8, pushed_back: 8, side_bias: 9 };
const MISTAKE = 45; // times the share of the lost points

const strokeOf = (point) => point.ending.stroke ?? point.strokes?.at(-1)?.n ?? 0;

function mistakeProof(book, side, key) {
  const points = (book?.points || []).filter((p) => p.point && p.ending.mistake === side && p.ending.family);
  return points.filter((p) => `mistakes_${p.ending.family.replace(/\W+/g, '_')}_${p.ending.kind}` === key).map((p) => ({ rally: p.id, n: strokeOf(p) }));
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
    const proof = mistake ? mistakeProof(book, side, n.key) : [];
    const weight = mistake ? (lost ? (MISTAKE * proof.length) / lost : 0) : NOTE[n.key] ?? 0;
    if (weight > 0) rows.push({ key: n.key, sort: 'game', skill: mistake ? 'mistakes' : 'game', title: n.title, say: n.text, weight: Math.round(weight * 10) / 10, proof });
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
