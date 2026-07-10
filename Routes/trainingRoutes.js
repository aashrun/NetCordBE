import { Router } from 'express';
import { getTrainingStatus, trainStrokeClassifier } from '../Controllers/trainingController.js';

const router = Router();

router.get('/strokes', getTrainingStatus);
router.post('/strokes', trainStrokeClassifier);

export default router;
