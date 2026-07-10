import { Router } from 'express';
import {
  createPlayer,
  getPlayer,
  getPlayerProgress,
  listPlayers,
} from '../Controllers/playerController.js';

const router = Router();

router.get('/', listPlayers);
router.post('/', createPlayer);
router.get('/:id', getPlayer);
router.get('/:id/progress', getPlayerProgress);

export default router;
