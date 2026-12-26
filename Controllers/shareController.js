// Links for people without an account: a player sees their own page, a coach the whole report. The owner decides what is shown,
// sees whether a link was opened, and can take it back at any time.
import crypto from 'crypto';
import { Account, Match, Player, Share } from '../Models/index.js';
import { forgetLink } from '../Helpers/fileKeys.js';
import { listedMatch, shownMatch } from '../Helpers/shownMatch.js';
import { OWN_MATCHES, aboutPlayer, planFor, profileFor, tickedPlan } from '../Helpers/training/players.js';

// Next to the summary, which everybody sees. A coach gets all of them.
export const PARTS = ['skills', 'rallies', 'body', 'game', 'coach'];
const FOR_PLAYERS = ['rallies'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const partsFor = (kind, parts) => (kind === 'coach' ? PARTS : PARTS.filter((p) => (Array.isArray(parts) ? parts : FOR_PLAYERS).includes(p)));
const shown = (share) => ({ id: share.id, path: `/r/${share.token}`, kind: share.kind, parts: share.parts, matchId: share.matchId, seen: share.seen, seenAt: share.seenAt, createdAt: share.createdAt });

// ---- for the account: /players/:id/shares, req.player is there --------------------------------------------------------------

// base: where the pages can be reached from outside; null while NetCord only runs on this computer
export async function listShares(req, res) {
  const shares = await Share.findAll({ where: { playerId: req.player.id }, order: [['createdAt', 'DESC']] });
  return res.json({ base: process.env.PUBLIC_URL?.replace(/\/+$/, '') || null, shares: shares.map(shown) });
}

export async function createShare(req, res) {
  const { matchId = null, parts } = req.body || {};
  const kind = req.body?.kind === 'coach' ? 'coach' : 'player';
  if (matchId && !(await Match.count({ where: { id: matchId, playerId: req.player.id } }))) return res.status(404).json({ error: 'Match not found' });
  const share = await Share.create({ playerId: req.player.id, matchId, kind, parts: partsFor(kind, parts), token: crypto.randomBytes(18).toString('base64url') });
  return res.status(201).json(shown(share));
}

const ownShare = (req) => Share.findOne({ where: { id: req.params.shareId, playerId: req.player.id } });

export async function changeShare(req, res) {
  const share = await ownShare(req);
  if (!share) return res.status(404).json({ error: 'Link not found' });
  await share.update({ parts: partsFor(share.kind, req.body?.parts) });
  return res.json(shown(share));
}

export async function deleteShare(req, res) {
  const share = await ownShare(req);
  if (!share) return res.status(404).json({ error: 'Link not found' });
  await share.destroy();
  forgetLink(share.id);
  return res.json({ ok: true });
}

// ---- for whoever has the link: /shared/:token, nobody is signed in ----------------------------------------------------------

export async function openShare(req, res, next) {
  const share = await Share.findOne({ where: { token: String(req.params.token) }, include: { model: Player, include: Account } });
  if (!share?.player) return res.status(404).json({ error: 'This link does not work any more. Ask for a new one.' });
  req.share = share;
  return next();
}

// Which matches a link opens. A link for one match never opens another one.
const visible = (share) => ({ playerId: share.playerId, status: 'done', ...(share.matchId ? { id: share.matchId } : OWN_MATCHES) });

export async function getShared(req, res) {
  const { share } = req;
  const { player } = share;
  await share.update({ seen: share.seen + 1, seenAt: new Date() }, { silent: true });
  const matches = await Match.findAll({ where: visible(share), attributes: ['id', 'title', 'status', 'createdAt', 'playedAt', 'playerSide', 'analysisSubject', 'focusLabel'] });
  let progress = null;
  if (!share.matchId) {
    const profile = await profileFor(player);
    const { findings: _, ...rest } = profile;
    progress = { player: aboutPlayer(player), ...rest, plan: await planFor(player, profile) };
  }
  return res.json({
    kind: share.kind, parts: share.parts, matchId: share.matchId, player: aboutPlayer(player),
    by: player.account?.type === 'academy' ? player.account.name : null,
    progress, matches: matches.map((m) => listedMatch(m, share.id)),
  });
}

export async function getSharedMatch(req, res) {
  const id = req.params.matchId;
  const match = UUID.test(id) && (!req.share.matchId || req.share.matchId === id) && (await Match.findOne({ where: { ...visible(req.share), id }, include: { model: Player, attributes: ['id', 'name'] } }));
  if (!match) return res.status(404).json({ error: 'Match not found' });
  return res.json(shownMatch(match, req.share.id));
}

// The player ticks off an exercise from their own page.
export async function tickSharedPlan(req, res) {
  if (req.share.matchId) return res.status(404).json({ error: 'There is no plan here.' });
  return tickedPlan(req.share.player, req.params.key, req.body || {}, res);
}
