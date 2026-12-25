import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { getOrCreateConversation } from '../services/conversationService.js';
import { decideApproval, getPendingApproval } from '../services/approvalService.js';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const auth = req.auth!;
    const conversation = await getOrCreateConversation(auth);
    const approval = await getPendingApproval(conversation._id);
    res.json({ approval });
  } catch (err) {
    next(err);
  }
});

router.post('/:id', async (req, res, next) => {
  try {
    const auth = req.auth!;
    const decision = req.body?.decision as string | undefined;
    if (decision !== 'approve' && decision !== 'decline') {
      res.status(400).json({ error: 'decision must be approve or decline' });
      return;
    }

    const conversation = await getOrCreateConversation(auth);
    const result = await decideApproval({
      id: req.params.id ?? '',
      conversationId: conversation._id,
      approve: decision === 'approve',
    });

    if (result === 'not_found') {
      res.status(404).json({ error: 'Approval request not found' });
      return;
    }
    if (result === 'already_decided' || result === 'expired') {
      res.status(409).json({ error: `Approval request is ${result}` });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
