// What is known about a player from all their matches, and their plan, brought up to date.
import { Match, Op } from '../../Models/index.js';
import { renewed, shownPlan, ticked } from './plan.js';
import { counted, matchRow, profileOf } from './progress.js';

export const OWN_MATCHES = { [Op.or]: [{ analysisSubject: 'self' }, { analysisSubject: null }] };
export const aboutPlayer = ({ id, name, handedness, level }) => ({ id, name, handedness, level });

// One row per match, kept until the match changes: reading the files of twenty matches takes a second.
const rows = new Map();
function rowOf(match) {
  const kept = rows.get(match.id);
  const stamp = `${new Date(match.updatedAt).getTime()} ${match.playedAt}`;
  if (kept?.stamp === stamp) return kept.row;
  const row = matchRow(match);
  rows.set(match.id, { stamp, row });
  return row;
}

export async function profileFor(player, matches) {
  const { use, older } = counted(matches || (await Match.findAll({ where: { playerId: player.id, ...OWN_MATCHES } })));
  return { ...profileOf(use.map(rowOf)), older };
}

// The plan follows the matches: it is brought up to date whenever somebody looks at it.
export async function planFor(player, profile) {
  const plan = renewed(player.plan, profile);
  if (JSON.stringify(plan) !== JSON.stringify(player.plan || null) && plan.items.length) await player.update({ plan });
  return shownPlan(plan, profile);
}

export async function changePlan(player, res, change) {
  const profile = await profileFor(player);
  const plan = change(player.plan || { items: [], done: [] }, profile);
  await player.update({ plan });
  return res.json(shownPlan(plan, profile));
}

// { day: 'YYYY-MM-DD', done: true | false }: this exercise was done on that day
export function tickedPlan(player, key, { day, done = true }, res) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return res.status(400).json({ error: 'day must look like 2026-12-26' });
  if (!player.plan?.items?.some((i) => i.key === key)) return res.status(404).json({ error: 'This exercise is not in the plan.' });
  return changePlan(player, res, (plan) => ticked(plan, key, day, Boolean(done)));
}
