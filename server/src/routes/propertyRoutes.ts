import { Router } from 'express';
import {
  getProperties,
  getPropertyById,
  getPropertiesOnMap,
  getPropertiesByRadius,
  createProperty,
  updateProperty,
  updatePropertyStatus,
  deleteProperty,
  getOwnerProperties,
  uploadImagesHandler,
  uploadEnergyBillHandler,
  getEnergyBillHandler,
} from '../controllers/propertyController';
import { authenticate, requireRole, optionalAuthenticate } from '../middleware/authMiddleware';
import { uploadImages, uploadSingleEnergyBill } from '../middleware/uploadMiddleware';

const router = Router();

// Public / Semi-public listing discovery
router.get('/', optionalAuthenticate, getProperties);
router.get('/map', getPropertiesOnMap);
router.get('/radius', getPropertiesByRadius);
router.get('/owner/me', authenticate, requireRole('OWNER', 'ADMIN'), getOwnerProperties);

// Specific upload endpoints (before /:id)
router.post(
  '/upload-images',
  authenticate,
  requireRole('OWNER', 'ADMIN'),
  uploadImages.array('images', 10),
  uploadImagesHandler
);
router.post(
  '/upload-energy-bill',
  authenticate,
  requireRole('OWNER', 'ADMIN'),
  uploadSingleEnergyBill.single('energyBill'),
  uploadEnergyBillHandler
);

// Specific property routes
router.get('/:id/energy-bill', authenticate, requireRole('OWNER', 'ADMIN'), getEnergyBillHandler);
router.patch('/:id/status', authenticate, requireRole('OWNER', 'ADMIN'), updatePropertyStatus);
router.get('/:id', optionalAuthenticate, getPropertyById);

// Owner / Admin general mutations
router.post('/', authenticate, requireRole('OWNER', 'ADMIN'), createProperty);
router.patch('/:id', authenticate, requireRole('OWNER', 'ADMIN'), updateProperty);
router.delete('/:id', authenticate, requireRole('OWNER', 'ADMIN'), deleteProperty);

export default router;
