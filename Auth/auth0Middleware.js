import { auth } from 'express-oauth2-jwt-bearer';
import {
  audience,
  audienceEnvKey,
  forceBypass,
  hasAuth0Config,
  issuerBaseURL,
  issuerEnvKey,
} from './auth0Config.js';

if (!hasAuth0Config) {
  const reason = forceBypass
    ? `Auth0 is not active (${issuerEnvKey}, ${audienceEnvKey}, or AUTH0_BYPASS).`
    : `Auth0 env vars missing (${issuerEnvKey}, ${audienceEnvKey}).`;
  console.warn(`${reason} Bypassing JWT validation in development mode.`);
}

function displayNameFromEmail(email) {
  const localPart = email.split('@')[0].replace(/[^a-z0-9]+/gi, ' ').trim();
  return localPart || 'NetCord Dev';
}

function devPayload(req) {
  const email = String(req.header('x-dev-user-email') || 'dev@netcord.local').toLowerCase().trim();
  const name = displayNameFromEmail(email);
  return {
    sub: `dev|${email.split('@')[0].replace(/[^a-z0-9]+/gi, '-')}`,
    email,
    given_name: name,
    family_name: '',
    nickname: name,
  };
}

export const checkJwt = hasAuth0Config
  ? auth({ audience, issuerBaseURL, tokenSigningAlg: 'RS256' })
  : (req, res, next) => {
      req.auth = { payload: devPayload(req) };
      next();
    };
