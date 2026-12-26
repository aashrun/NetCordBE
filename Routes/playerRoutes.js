import { Router } from 'express';
import { choosePlan, createPlayer, getBoard, getPlayer, getPlayerProgress, listPlayers, ownPlayer, tickPlan } from '../Controllers/playerController.js';
import { changeShare, createShare, deleteShare, listShares } from '../Controllers/shareController.js';
import { guarded } from '../Helpers/ownMatch.js';

const router = Router();

router.get('/', guarded(listPlayers));
router.post('/', guarded(createPlayer));
router.get('/board', guarded(getBoard));

router.use('/:id', guarded(ownPlayer)); // from here on it is req.player, and it belongs to the account that asks
router.get('/:id', guarded(getPlayer));
router.get('/:id/progress', guarded(getPlayerProgress));
router.put('/:id/plan', guarded(choosePlan));
router.post('/:id/plan/:key/day', guarded(tickPlan));

router.get('/:id/shares', guarded(listShares));
router.post('/:id/shares', guarded(createShare));
router.patch('/:id/shares/:shareId', guarded(changeShare));
router.delete('/:id/shares/:shareId', guarded(deleteShare));

export default router;
