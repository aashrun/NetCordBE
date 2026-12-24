import { Router } from 'express';
import {
  createTestingWorkspace,
  evaluateMatchPipeline,
  getTestingArtifact,
  labIsOpen,
  listTestingWorkspaces,
  ownWorkspace,
  runTestingWorkspace,
  saveTestingWorkspaceLabels,
  saveTestingWorkspaceReview,
} from '../Controllers/testingController.js';
import { guarded, ownMatch } from '../Helpers/ownMatch.js';

const router = Router();
const workspace = '/matches/:id/workspaces/:experimentId';

router.use('/matches/:id', labIsOpen, ownMatch);
router.post('/matches/:id/evaluate', guarded(evaluateMatchPipeline));
router.get('/matches/:id/workspaces', guarded(listTestingWorkspaces));
router.post('/matches/:id/workspaces', guarded(createTestingWorkspace));

router.use(workspace, ownWorkspace);
router.get(`${workspace}/artifacts/:name`, guarded(getTestingArtifact));
router.patch(`${workspace}/review`, guarded(saveTestingWorkspaceReview));
router.patch(`${workspace}/labels`, guarded(saveTestingWorkspaceLabels));
router.post(`${workspace}/run`, guarded(runTestingWorkspace));

export default router;
