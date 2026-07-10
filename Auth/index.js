import { checkJwt } from './auth0Middleware.js';
import { syncUser } from './userSyncMiddleware.js';

export const requireAuth = [checkJwt, syncUser];
