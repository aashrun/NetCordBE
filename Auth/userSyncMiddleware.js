import { createRemoteJWKSet, jwtVerify } from 'jose';
import { User } from '../Models/index.js';
import { hasAuth0Config, issuerBaseURL } from './auth0Config.js';

const normalizedIssuer = issuerBaseURL ? `${issuerBaseURL.replace(/\/+$/, '')}/` : null;
let auth0Jwks = null;

function getAuth0Jwks() {
  if (!auth0Jwks && normalizedIssuer) {
    auth0Jwks = createRemoteJWKSet(new URL('.well-known/jwks.json', normalizedIssuer));
  }
  return auth0Jwks;
}

function readHeader(req, key) {
  const value = req.header(key);
  if (Array.isArray(value)) return String(value[0] || '').trim();
  return typeof value === 'string' ? value.trim() : '';
}

function isUniqueConstraintError(error) {
  return error?.name === 'SequelizeUniqueConstraintError' || error?.original?.code === '23505';
}

async function getVerifiedIdTokenProfile(req, expectedSub) {
  const idToken = readHeader(req, 'x-auth0-id-token');
  if (!idToken || !hasAuth0Config || !normalizedIssuer) return null;

  try {
    const { payload } = await jwtVerify(idToken, getAuth0Jwks(), {
      issuer: normalizedIssuer,
      algorithms: ['RS256'],
    });

    if (payload.sub !== expectedSub) return null;
    return payload;
  } catch (error) {
    console.warn('Auth0 ID token verification failed:', error.message);
    return null;
  }
}

export async function syncUser(req, res, next) {
  try {
    if (!req.auth?.payload) {
      return res.status(401).json({ error: 'No auth token found.' });
    }

    const { sub } = req.auth.payload;
    let email = req.auth.payload.email;
    let firstName = req.auth.payload.given_name || req.auth.payload.nickname;
    let lastName = req.auth.payload.family_name || '';
    let picture = req.auth.payload.picture || '';

    const profile = await getVerifiedIdTokenProfile(req, sub);
    if (profile) {
      email = email || profile.email;
      firstName = firstName || profile.given_name || profile.nickname || profile.name;
      lastName = lastName || profile.family_name || '';
      picture = picture || profile.picture || '';
    }

    if (!email) {
      return res.status(400).json({ error: 'User email could not be retrieved from Auth0.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    let user = await User.findOne({ where: { auth0Id: sub } });
    if (!user) user = await User.findOne({ where: { email: normalizedEmail } });

    if (user) {
      try {
        await user.update({
          auth0Id: user.auth0Id || sub,
          firstName: user.firstName || firstName || normalizedEmail.split('@')[0],
          lastName: user.lastName || lastName || '',
          picture: user.picture || picture || '',
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        user = await User.findOne({ where: { auth0Id: sub } }) || user;
      }
    } else {
      try {
        user = await User.create({
          auth0Id: sub,
          email: normalizedEmail,
          firstName: firstName || normalizedEmail.split('@')[0],
          lastName: lastName || '',
          picture: picture || '',
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        user = await User.findOne({ where: { auth0Id: sub } })
          || await User.findOne({ where: { email: normalizedEmail } });
        if (!user) throw error;
      }
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
