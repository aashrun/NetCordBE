import { Router } from 'express';
import {
  createTestingWorkspace,
  evaluateMatchPipeline,
  listTestingWorkspaces,
} from '../Controllers/testingController.js';

const router = Router();

router.post('/matches/:id/evaluate', evaluateMatchPipeline);
router.get('/matches/:id/workspaces', listTestingWorkspaces);
router.post('/matches/:id/workspaces', createTestingWorkspace);

export default router;
