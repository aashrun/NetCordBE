import { Router } from 'express';
import { createOnboarding, getAccount } from '../Controllers/setupController.js';

const router = Router();

router.get('/account', getAccount);
router.post('/onboarding', createOnboarding);

export default router;
