import { Router } from 'express';
import {
  correctRallyWinner,
  correctShotStroke,
  createMatch,
  deleteMatch,
  getMatch,
  getMatchFrame,
  getPositions,
  listMatches,
  saveCalibration,
  reprocessMatch,
} from '../Controllers/matchController.js';
import { assignMatchId, uploadMatchVideo } from '../Helpers/uploads.js';

const router = Router();

router.post('/', assignMatchId, uploadMatchVideo.single('video'), createMatch);
router.get('/', listMatches);
router.get('/:id', getMatch);
router.get('/:id/frame', getMatchFrame);
router.post('/:id/calibration', saveCalibration);
router.post('/:id/reprocess', reprocessMatch);
router.post('/:id/rallies/:rallyId/winner', correctRallyWinner);
router.post('/:id/rallies/:rallyId/shots/:shotIdx/stroke', correctShotStroke);
router.get('/:id/positions', getPositions);
router.delete('/:id', deleteMatch);

export default router;
