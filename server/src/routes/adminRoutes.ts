import { Router } from 'express';
import {
  getAdminOverview,
  getUsers,
  updateUserStatus,
  getAdminProperties,
  updatePropertyModeration,
  updateAdminPropertyStatus,
  getAdminReports,
  updateReportStatus,
  getOwnerVerifications,
  updateOwnerVerification,
  getAuditLogs,
  getUnverifiedLocations,
  verifyManualLocation,
  getAdminReviews,
  moderateAdminReview,
  getAdminFeedback,
  getAdminFeedbackById,
  updateAdminFeedback,
  getAdminLocationDirectory,
  createAdminLocation,
  toggleAdminLocationStatus,
  getEmailDiagnosticsHandler,
  sendTestEmailHandler,
} from '../controllers/adminController';
import { authenticate, requireRole } from '../middleware/authMiddleware';

const router = Router();

// Protect all admin endpoints with ADMIN role guard
router.use(authenticate, requireRole('ADMIN'));

router.get('/overview', getAdminOverview);
router.get('/users', getUsers);
router.patch('/users/:id/status', updateUserStatus);
router.get('/properties', getAdminProperties);
router.patch('/properties/:id/moderation', updatePropertyModeration);
router.patch('/properties/:id/status', updateAdminPropertyStatus);
router.get('/reports', getAdminReports);
router.patch('/reports/:id', updateReportStatus);
router.get('/owner-verifications', getOwnerVerifications);
router.patch('/owner-verifications/:id', updateOwnerVerification);
router.get('/audit-logs', getAuditLogs);
router.get('/locations/unverified', getUnverifiedLocations);
router.patch('/locations/:id/verify', verifyManualLocation);
router.get('/locations/directory', getAdminLocationDirectory);
router.post('/locations', createAdminLocation);
router.patch('/locations/:level/:id/toggle', toggleAdminLocationStatus);
router.get('/reviews', getAdminReviews);
router.patch('/reviews/:id/moderate', moderateAdminReview);
router.get('/feedback', getAdminFeedback);
router.get('/feedback/:id', getAdminFeedbackById);
router.patch('/feedback/:id', updateAdminFeedback);
router.get('/email/status', getEmailDiagnosticsHandler);
router.post('/email/test', sendTestEmailHandler);

export default router;
