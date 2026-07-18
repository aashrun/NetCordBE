import { Router } from 'express';
import {
  createTestingWorkspace,
  evaluateMatchPipeline,
  getTestingArtifact,
  listTestingWorkspaces,
  runTestingWorkspace,
  saveTestingWorkspaceLabels,
  saveTestingWorkspaceReview,
} from '../Controllers/testingController.js';

const router = Router();

router.post('/matches/:id/evaluate', evaluateMatchPipeline);
router.get('/matches/:id/workspaces', listTestingWorkspaces);
router.post('/matches/:id/workspaces', createTestingWorkspace);
router.get('/matches/:id/workspaces/:experimentId/artifacts/:name', getTestingArtifact);
router.patch('/matches/:id/workspaces/:experimentId/review', saveTestingWorkspaceReview);
router.patch('/matches/:id/workspaces/:experimentId/labels', saveTestingWorkspaceLabels);
router.post('/matches/:id/workspaces/:experimentId/run', runTestingWorkspace);

export default router;
