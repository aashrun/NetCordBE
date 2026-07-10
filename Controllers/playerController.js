import { Match, Op, Player } from '../Models/index.js';
import { buildProgress } from '../Helpers/insights.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';

export async function listPlayers(req, res, next) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) return res.status(404).json({ error: 'Not onboarded yet' });

    const players = await Player.findAll({ where: { accountId: account.id }, order: [['createdAt', 'ASC']] });
    const counts = await Match.count({ group: ['playerId'] });
    const byPlayer = Object.fromEntries(counts.map((count) => [count.playerId, count.count]));
    return res.json(players.map((player) => ({ ...player.toJSON(), matchCount: byPlayer[player.id] || 0 })));
  } catch (error) {
    return next(error);
  }
}

export async function createPlayer(req, res, next) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) return res.status(400).json({ error: 'Onboard first' });

    const { name, handedness, level } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });

    const player = await Player.create({
      accountId: account.id,
      name: name.trim(),
      handedness: handedness || null,
      level: level || null,
    });

    return res.status(201).json(player);
  } catch (error) {
    return next(error);
  }
}

export async function getPlayer(req, res, next) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) return res.status(404).json({ error: 'Not onboarded yet' });

    const player = await Player.findOne({ where: { id: req.params.id, accountId: account.id } });
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const matches = await Match.findAll({
      where: { playerId: player.id },
      order: [['createdAt', 'DESC']],
      attributes: { exclude: ['videoPath'] },
    });

    return res.json({ ...player.toJSON(), matches });
  } catch (error) {
    return next(error);
  }
}

export async function getPlayerProgress(req, res, next) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) return res.status(404).json({ error: 'Not onboarded yet' });

    const player = await Player.findOne({ where: { id: req.params.id, accountId: account.id } });
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const matches = await Match.findAll({
      where: {
        playerId: player.id,
        [Op.or]: [
          { analysisSubject: 'self' },
          { analysisSubject: null },
        ],
      },
    });
    return res.json(buildProgress(player, matches));
  } catch (error) {
    return next(error);
  }
}
