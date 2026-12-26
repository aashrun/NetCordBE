// The players of an account: who they are, how they are getting on, and what they train.
import { Match, Player } from '../Models/index.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';
import { AT_WORK } from '../Helpers/reading/jobs.js';
import { listedMatch } from '../Helpers/shownMatch.js';
import { chosen, renewed } from '../Helpers/training/plan.js';
import { OWN_MATCHES, aboutPlayer, changePlan, planFor, profileFor, tickedPlan } from '../Helpers/training/players.js';

// Every /players/:id request is about a player of the account that is signed in: req.player, or a 404.
export async function ownPlayer(req, res, next) {
  const account = await getCurrentAccount(req);
  const player = account && (await Player.findOne({ where: { id: req.params.id, accountId: account.id } }));
  if (!player) return res.status(404).json({ error: 'Player not found' });
  req.player = player;
  return next();
}

export async function listPlayers(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(404).json({ error: 'Not onboarded yet' });
  const players = await Player.findAll({ where: { accountId: account.id }, order: [['createdAt', 'ASC']] });
  const counts = await Match.count({ group: ['playerId'] });
  const byPlayer = Object.fromEntries(counts.map((count) => [count.playerId, Number(count.count)]));
  return res.json(players.map((player) => ({ ...aboutPlayer(player), createdAt: player.createdAt, matchCount: byPlayer[player.id] || 0 })));
}

// All players next to each other: the six skills of each, and the one thing they work on.
export async function getBoard(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(404).json({ error: 'Not onboarded yet' });
  const players = await Player.findAll({ where: { accountId: account.id }, order: [['createdAt', 'ASC']] });
  const matches = await Match.findAll({ where: { playerId: players.map((p) => p.id), ...OWN_MATCHES } });
  const board = [];
  for (const player of players) {
    const theirs = matches.filter((m) => m.playerId === player.id);
    const profile = await profileFor(player, theirs);
    const plan = await planFor(player, profile);
    const last = profile.matches.at(-1);
    board.push({
      ...aboutPlayer(player),
      matches: profile.totals.matches,
      reading: theirs.filter((m) => AT_WORK.includes(m.status)).length,
      older: profile.older, // read by a version that measured distances wrongly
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
  return res.json({ ...aboutPlayer(req.player), createdAt: req.player.createdAt, matches: matches.map((m) => listedMatch(m)) });
}

export async function getPlayerProgress(req, res) {
  const profile = await profileFor(req.player);
  const plan = await planFor(req.player, profile);
  const { findings: _, ...shown } = profile;
  return res.json({ player: aboutPlayer(req.player), ...shown, plan });
}

// { keys: [...] }: what the coach wants trained; { keys: null }: NetCord chooses again
export async function choosePlan(req, res) {
  const { keys } = req.body || {};
  if (keys !== null && !Array.isArray(keys)) return res.status(400).json({ error: 'keys must be a list, or null to let NetCord choose' });
  return changePlan(req.player, res, (plan, profile) => (keys ? chosen(plan, profile, keys.map(String)) : renewed({ ...plan, items: plan.items.filter((i) => i.days.length), fixed: false }, profile)));
}

export const tickPlan = (req, res) => tickedPlan(req.player, req.params.key, req.body || {}, res);
