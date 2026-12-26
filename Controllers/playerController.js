// The players of an account: who they are, how they are getting on, and what they train.
import { Match, Op, Player } from '../Models/index.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';
import { chosen, renewed, shownPlan, ticked } from '../Helpers/training/plan.js';
import { counted, matchRow, profileOf } from '../Helpers/training/progress.js';

const OWN_MATCHES = { [Op.or]: [{ analysisSubject: 'self' }, { analysisSubject: null }] };

// Every /players/:id request is about a player of the account that is signed in: req.player, or a 404.
export async function ownPlayer(req, res, next) {
  const account = await getCurrentAccount(req);
  const player = account && (await Player.findOne({ where: { id: req.params.id, accountId: account.id } }));
  if (!player) return res.status(404).json({ error: 'Player not found' });
  req.player = player;
  return next();
}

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

async function profileFor(player, matches) {
  const { use, older } = counted(matches || (await Match.findAll({ where: { playerId: player.id, ...OWN_MATCHES } })));
  return { ...profileOf(use.map(rowOf)), older };
}

// The plan follows the matches: it is brought up to date whenever somebody looks at it.
async function planFor(player, profile) {
  const plan = renewed(player.plan, profile);
  if (JSON.stringify(plan) !== JSON.stringify(player.plan || null) && plan.items.length) await player.update({ plan });
  return shownPlan(plan, profile);
}

const about = ({ id, name, handedness, level }) => ({ id, name, handedness, level });

export async function listPlayers(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(404).json({ error: 'Not onboarded yet' });
  const players = await Player.findAll({ where: { accountId: account.id }, order: [['createdAt', 'ASC']] });
  const counts = await Match.count({ group: ['playerId'] });
  const byPlayer = Object.fromEntries(counts.map((count) => [count.playerId, Number(count.count)]));
  return res.json(players.map((player) => ({ ...about(player), createdAt: player.createdAt, matchCount: byPlayer[player.id] || 0 })));
}

// All players next to each other: the six skills of each, and the one thing they work on.
export async function getBoard(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(404).json({ error: 'Not onboarded yet' });
  const players = await Player.findAll({ where: { accountId: account.id }, order: [['createdAt', 'ASC']] });
  const matches = await Match.findAll({ where: { playerId: players.map((p) => p.id), ...OWN_MATCHES } });
  const board = [];
  for (const player of players) {
    const profile = await profileFor(player, matches.filter((m) => m.playerId === player.id));
    const plan = await planFor(player, profile);
    const last = profile.matches.at(-1);
    board.push({
      ...about(player),
      matches: profile.totals.matches,
      won: profile.totals.won,
      lost: profile.totals.lost,
      last: last ? { id: last.id, title: last.title, date: last.date, won: last.won } : null,
      skills: Object.fromEntries(Object.entries(profile.skills).map(([name, s]) => [name, s.now ? { points: s.now.points, way: s.change?.way || 0 } : null])),
      sure: profile.sure,
      focus: plan.items[0] ? { key: plan.items[0].key, title: plan.items[0].title } : null,
      days: [...new Set(plan.items.flatMap((i) => i.days))].length,
    });
  }
  return res.json(board);
}

export async function createPlayer(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(400).json({ error: 'Onboard first' });
  const { name, handedness, level } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
  const player = await Player.create({ accountId: account.id, name: name.trim(), handedness: handedness || null, level: level || null });
  return res.status(201).json(player);
}

export async function getPlayer(req, res) {
  const matches = await Match.findAll({
    where: { playerId: req.player.id },
    order: [['createdAt', 'DESC']],
    attributes: ['id', 'title', 'status', 'progressPct', 'progressStage', 'error', 'createdAt', 'playedAt', 'playerId', 'playerSide', 'analysisSubject', 'focusLabel'],
  });
  return res.json({ ...about(req.player), createdAt: req.player.createdAt, matches });
}

export async function getPlayerProgress(req, res) {
  const profile = await profileFor(req.player);
  const plan = await planFor(req.player, profile);
  const { findings: _, ...shown } = profile;
  return res.json({ player: about(req.player), ...shown, plan });
}

async function changePlan(req, res, change) {
  const profile = await profileFor(req.player);
  const plan = change(req.player.plan || { items: [], done: [] }, profile);
  await req.player.update({ plan });
  return res.json(shownPlan(plan, profile));
}

// { keys: [...] }: what the coach wants trained; { keys: null }: NetCord chooses again
export async function choosePlan(req, res) {
  const { keys } = req.body || {};
  if (keys !== null && !Array.isArray(keys)) return res.status(400).json({ error: 'keys must be a list, or null to let NetCord choose' });
  return changePlan(req, res, (plan, profile) => (keys ? chosen(plan, profile, keys.map(String)) : renewed({ ...plan, items: plan.items.filter((i) => i.days.length), fixed: false }, profile)));
}

// { day: 'YYYY-MM-DD', done: true | false }: this exercise was done on that day
export async function tickPlan(req, res) {
  const { day, done = true } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return res.status(400).json({ error: 'day must look like 2026-12-26' });
  if (!req.player.plan?.items?.some((i) => i.key === req.params.key)) return res.status(404).json({ error: 'This exercise is not in the plan.' });
  return changePlan(req, res, (plan) => ticked(plan, req.params.key, day, Boolean(done)));
}
