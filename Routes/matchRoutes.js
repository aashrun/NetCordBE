import { Router } from 'express';
import { getMatchFrame, saveCalibration } from '../Controllers/courtController.js';
import { createMatch, deleteMatch, editMatch, getMatch, listMatches } from '../Controllers/matchController.js';
import { getPositions, reprocessMatch } from '../Controllers/readingController.js';
import { correctRallyWinner, switchPlayer, tellScore } from '../Controllers/scoreController.js';
import { correctShotStroke } from '../Controllers/strokeController.js';
import { guarded, ownMatch } from '../Helpers/ownMatch.js';
import { assignMatchId, uploadMatchVideo } from '../Helpers/uploads.js';

const router = Router();

router.post('/', assignMatchId, uploadMatchVideo.single('video'), guarded(createMatch));
router.get('/', guarded(listMatches));

router.use('/:id', ownMatch); // from here on it is req.match, and it belongs to the person who asks
router.get('/:id', guarded(getMatch));
router.patch('/:id', guarded(editMatch));
router.delete('/:id', guarded(deleteMatch));
router.get('/:id/frame', guarded(getMatchFrame));
router.post('/:id/calibration', guarded(saveCalibration));
router.post('/:id/reprocess', guarded(reprocessMatch));
router.get('/:id/positions', guarded(getPositions));
router.post('/:id/score', guarded(tellScore));
router.post('/:id/player', guarded(switchPlayer));
router.post('/:id/rallies/:rallyId/winner', guarded(correctRallyWinner));
router.post('/:id/rallies/:rallyId/shots/:shotIdx/stroke', guarded(correctShotStroke));

export default router;
