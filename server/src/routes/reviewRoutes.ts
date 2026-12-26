import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  uploadReviewPhotosHandler,
  getPropertyReviews,
  createPropertyReview,
  getMyReviews,
  updateReview,
  deleteReview,
  toggleHelpfulReview,
  replyToReview,
  getOwnerReviews,
  reportReview,
} from '../controllers/reviewController';
import { authenticate, optionalAuthenticate, requireRole } from '../middleware/authMiddleware';
import { uploadReviewPhotos } from '../middleware/uploadMiddleware';

const router = Router();

const reviewMutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: {
    success: false,
    message: 'Too many review submissions from this IP. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Upload photos for review
router.post(
  '/reviews/upload-photos',
  authenticate,
  uploadReviewPhotos.array('photos', 5),
  uploadReviewPhotosHandler
);

// Tenant / user review list
router.get('/reviews/my', authenticate, getMyReviews);

// Owner review management list
router.get('/owner/reviews', authenticate, requireRole('TENANT', 'OWNER', 'ADMIN'), getOwnerReviews);

// Property review collection endpoints
router.get('/properties/:propertyId/reviews', optionalAuthenticate, getPropertyReviews);
router.post('/properties/:propertyId/reviews', authenticate, reviewMutationLimiter, createPropertyReview);

// Individual review actions
router.patch('/reviews/:reviewId', authenticate, updateReview);
router.delete('/reviews/:reviewId', authenticate, deleteReview);
router.post('/reviews/:reviewId/helpful', authenticate, toggleHelpfulReview);
router.post('/reviews/:reviewId/reply', authenticate, requireRole('TENANT', 'OWNER', 'ADMIN'), replyToReview);
router.post('/reviews/:reviewId/report', authenticate, reviewMutationLimiter, reportReview);

export default router;
