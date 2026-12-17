import multer from 'multer';
import path from 'path';
import fs from 'fs';

const tempDir = path.join(__dirname, '../../uploads/temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, tempDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (allowedMimeTypes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPEG, PNG, and WebP image formats are permitted'));
  }
};

export const uploadImages = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 10, // Max 10 images at once
  },
  fileFilter,
});

export const uploadSingleEnergyBill = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB maximum
    files: 1,
  },
  fileFilter,
});

export const uploadReviewPhotos = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max per review photo
    files: 5,
  },
  fileFilter,
});

export const uploadFeedbackAttachments = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max per feedback attachment
    files: 3,
  },
  fileFilter,
});
