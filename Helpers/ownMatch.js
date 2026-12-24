// Every /matches/:id request is about a match of the person who is signed in: req.match, or a 404.
import { Match, Player } from '../Models/index.js';
import { getCurrentAccount } from './accountScope.js';

export async function ownMatch(req, res, next) {
  try {
    const [match, account] = await Promise.all([
      Match.findByPk(req.params.id, { include: { model: Player, attributes: ['id', 'name', 'accountId'] } }),
      getCurrentAccount(req),
    ]);
    if (!match || !account || match.player?.accountId !== account.id) return res.status(404).json({ error: 'Match not found' });
    req.match = match;
    return next();
  } catch (error) {
    return next(error);
  }
}

// Express 4 does not pass on what an async handler throws.
export const guarded = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
