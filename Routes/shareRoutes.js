// Pages for people without an account: everything here is open to whoever has the link, and to nobody else.
import { Router } from 'express';
import { getShared, getSharedMatch, openShare, tickSharedPlan } from '../Controllers/shareController.js';
import { guarded } from '../Helpers/ownMatch.js';

const router = Router();

router.use('/:token', guarded(openShare)); // from here on it is req.share
router.get('/:token', guarded(getShared));
router.get('/:token/matches/:matchId', guarded(getSharedMatch));
router.post('/:token/plan/:key/day', guarded(tickSharedPlan));

export default router;
