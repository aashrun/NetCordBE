import { Account, Player } from '../Models/index.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';

export async function getAccount(req, res, next) {
  try {
    const account = await getCurrentAccount(req, { includePlayers: true });
    if (!account) return res.status(404).json({ error: 'Not onboarded yet' });
    return res.json(account);
  } catch (error) {
    return next(error);
  }
}

export async function createOnboarding(req, res, next) {
  try {
    const existing = await getCurrentAccount(req, { includePlayers: true, attachLegacy: false });
    if (existing) return res.status(409).json({ error: 'Already onboarded' });

    const { type, name, players = [], handedness, level } = req.body || {};
    if (!['academy', 'individual'].includes(type)) {
      return res.status(400).json({ error: 'type must be academy or individual' });
    }
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });

    const account = await Account.create({ type, name: name.trim(), ownerUserId: req.user.id });

    if (type === 'individual') {
      await Player.create({
        accountId: account.id,
        name: name.trim(),
        handedness: handedness || null,
        level: level || null,
      });
    } else {
      const roster = players.filter((player) => player?.name?.trim());
      for (const player of roster) {
        await Player.create({
          accountId: account.id,
          name: player.name.trim(),
          handedness: player.handedness || null,
          level: player.level || null,
        });
      }
    }

    const created = await Account.findOne({ where: { ownerUserId: req.user.id }, include: Player });
    return res.status(201).json(created);
  } catch (error) {
    return next(error);
  }
}
