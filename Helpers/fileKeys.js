// The files of a match - its video, pictures and numbers - are only handed out with a key that fits:
//   /artifacts/<match>/<file>?k=<holder>.<signature>
// The holder is the account itself ("own"), or a link that was given to somebody (Models/shareModel.js). When such a link is
// taken back, its keys open nothing any more.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../Utils/paths.js';
import { Share } from '../Models/index.js';

export const OWN = 'own';
const FILE = path.join(DATA_DIR, '.file-secret');
const REMEMBER = 20_000; // ms: how long a link is believed before it is looked up again

let kept = null;
function secret() {
  if (kept) return kept;
  if (process.env.FILES_SECRET) kept = process.env.FILES_SECRET;
  else {
    if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, crypto.randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
    kept = fs.readFileSync(FILE, 'utf8').trim();
  }
  return kept;
}

const sign = (matchId, holder) => crypto.createHmac('sha256', secret()).update(`${matchId}|${holder}`).digest('base64url').slice(0, 24);

export const keyFor = (matchId, holder = OWN) => `${holder}.${sign(matchId, holder)}`;

// Who the key was given to, or null when it does not fit this match.
export function holderOf(matchId, key) {
  const [holder, signature = ''] = String(key || '').split('.');
  const right = Buffer.from(sign(matchId, holder));
  const given = Buffer.from(signature);
  return holder && given.length === right.length && crypto.timingSafeEqual(given, right) ? holder : null;
}

const links = new Map();
export const forgetLink = (id) => links.delete(id);
async function stillGiven(id) {
  const known = links.get(id);
  if (known && Date.now() - known.at < REMEMBER) return known.there;
  const there = Boolean(await Share.findByPk(id, { attributes: ['id'] }));
  links.set(id, { there, at: Date.now() });
  return there;
}

// The match a path is about, or null for a path that tries to leave it ("<match>/../<other match>/...").
export function matchOf(urlPath) {
  try {
    const parts = decodeURIComponent(urlPath).split(/[\\/]/).slice(1);
    return parts.length < 2 || parts.some((p) => p === '..' || p === '.' || p.includes('\0')) ? null : parts[0];
  } catch {
    return null;
  }
}

export async function fileGuard(req, res, next) {
  try {
    const matchId = matchOf(req.path);
    const holder = matchId && holderOf(matchId, req.query.k);
    if (holder && (holder === OWN || (await stillGiven(holder)))) return next();
    return res.status(404).json({ error: 'File not found' });
  } catch (error) {
    return next(error);
  }
}
