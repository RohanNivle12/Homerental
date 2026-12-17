import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  uploadFeedbackAttachmentsHandler,
  createFeedback,
  getMyFeedback,
  getFeedbackAttachment,
} from '../controllers/feedbackController';
import { authenticate } from '../middleware/authMiddleware';
import { uploadFeedbackAttachments } from '../middleware/uploadMiddleware';

const router = Router();

const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: 'Too many feedback submissions from this IP. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/upload-attachment',
  authenticate,
  feedbackLimiter,
  uploadFeedbackAttachments.array('attachments', 3),
  uploadFeedbackAttachmentsHandler
);
router.post('/', authenticate, feedbackLimiter, createFeedback);
router.get('/me', authenticate, getMyFeedback);
router.get('/:feedbackId/attachments/:attachmentId', authenticate, getFeedbackAttachment);

export default router;
