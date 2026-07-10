import { Account, Player } from '../Models/index.js';

export async function getCurrentAccount(req, { includePlayers = false, attachLegacy = true } = {}) {
  const include = includePlayers ? [Player] : undefined;
  const userId = req.user?.id;
  if (!userId) return null;

  let account = await Account.findOne({ where: { ownerUserId: userId }, include });
  if (!account && attachLegacy) {
    account = await Account.findOne({ where: { ownerUserId: null }, include });
    if (account) await account.update({ ownerUserId: userId });
  }

  return account;
}
