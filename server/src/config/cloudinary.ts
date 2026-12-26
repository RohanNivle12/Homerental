import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';

function isNonPlaceholderEnv(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !lower.startsWith('your_') && !lower.includes('placeholder');
}

const isCloudinaryConfigured = Boolean(
  isNonPlaceholderEnv(process.env.CLOUDINARY_CLOUD_NAME) &&
    isNonPlaceholderEnv(process.env.CLOUDINARY_API_KEY) &&
    isNonPlaceholderEnv(process.env.CLOUDINARY_API_SECRET)
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME!.trim(),
    api_key: process.env.CLOUDINARY_API_KEY!.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET!.trim(),
    secure: true,
  });
}

export { isCloudinaryConfigured };

export class PersistentStorageError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'PersistentStorageError';
    this.statusCode = statusCode;
  }
}

export function shouldRequirePersistentStorage(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.REQUIRE_PERSISTENT_STORAGE === 'true'
  );
}

export function getStorageDiagnostics() {
  return {
    provider: isCloudinaryConfigured ? 'cloudinary' : 'local_ephemeral',
    cloudinaryConfigured: isCloudinaryConfigured,
    persistentRequired: shouldRequirePersistentStorage(),
    readyForProduction: !shouldRequirePersistentStorage() || isCloudinaryConfigured,
  };
}

export interface UploadResult {
  url: string;
  publicId?: string;
}

function safeUnlink(filePath: string): void {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function uploadToCloudinaryOrThrow(
  filePath: string,
  options: Record<string, any>,
  label: string
): Promise<UploadResult> {
  if (!isCloudinaryConfigured) {
    throw new PersistentStorageError(
      `Persistent cloud storage (Cloudinary) is not configured for ${label} uploads in production. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.`,
      503
    );
  }

  try {
    const result = await cloudinary.uploader.upload(filePath, options);
    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  } catch (error: any) {
    console.error(`[Cloudinary] Failed ${label} upload:`, error?.message || error);
    throw new PersistentStorageError(
      `Failed to store ${label} in persistent cloud storage. Please try again shortly.`,
      502
    );
  }
}

/**
 * Uploads a property image to Cloudinary (mandatory in production) or local /uploads in dev/test
 */
export async function uploadPropertyImage(
  filePath: string,
  originalName: string
): Promise<UploadResult> {
  try {
    if (isCloudinaryConfigured) {
      try {
        return await uploadToCloudinaryOrThrow(
          filePath,
          {
            folder: 'homefinder/properties',
            transformation: [{ width: 1200, height: 800, crop: 'limit', quality: 'auto' }],
          },
          'property image'
        );
      } catch (err) {
        if (shouldRequirePersistentStorage()) throw err;
        console.warn('[Storage] Cloudinary property upload failed in dev, using local fallback.');
      }
    } else if (shouldRequirePersistentStorage()) {
      await uploadToCloudinaryOrThrow(filePath, {}, 'property image');
    }

    const uploadsDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const ext = path.extname(originalName) || '.jpg';
    const fileName = `img_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const targetPath = path.join(uploadsDir, fileName);

    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, targetPath);
    }

    return {
      url: `/uploads/${fileName}`,
      publicId: fileName,
    };
  } finally {
    safeUnlink(filePath);
  }
}

/**
 * Uploads a private home energy bill photo to Cloudinary (authenticated in prod) or local storage in dev/test
 */
export async function uploadEnergyBillDocument(
  filePath: string,
  originalName: string
): Promise<UploadResult> {
  try {
    if (isCloudinaryConfigured) {
      try {
        return await uploadToCloudinaryOrThrow(
          filePath,
          {
            folder: 'homefinder/energy_bills',
            type: 'authenticated',
            transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
          },
          'energy bill document'
        );
      } catch (err) {
        if (shouldRequirePersistentStorage()) throw err;
        console.warn('[Storage] Cloudinary energy bill upload failed in dev, using local fallback.');
      }
    } else if (shouldRequirePersistentStorage()) {
      await uploadToCloudinaryOrThrow(filePath, {}, 'energy bill document');
    }

    const billsDir = path.join(__dirname, '../../uploads/bills');
    if (!fs.existsSync(billsDir)) {
      fs.mkdirSync(billsDir, { recursive: true });
    }

    const ext = path.extname(originalName) || '.jpg';
    const fileName = `bill_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const targetPath = path.join(billsDir, fileName);

    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, targetPath);
    }

    return {
      url: `/uploads/bills/${fileName}`,
      publicId: fileName,
    };
  } finally {
    safeUnlink(filePath);
  }
}

/**
 * Uploads a tenant review photo to Cloudinary or local /uploads/reviews in dev/test
 */
export async function uploadReviewImage(
  filePath: string,
  originalName: string
): Promise<UploadResult> {
  try {
    if (isCloudinaryConfigured) {
      try {
        return await uploadToCloudinaryOrThrow(
          filePath,
          {
            folder: 'homefinder/reviews',
            transformation: [{ width: 1200, height: 900, crop: 'limit', quality: 'auto' }],
          },
          'review image'
        );
      } catch (err) {
        if (shouldRequirePersistentStorage()) throw err;
        console.warn('[Storage] Cloudinary review upload failed in dev, using local fallback.');
      }
    } else if (shouldRequirePersistentStorage()) {
      await uploadToCloudinaryOrThrow(filePath, {}, 'review image');
    }

    const reviewsDir = path.join(__dirname, '../../uploads/reviews');
    if (!fs.existsSync(reviewsDir)) {
      fs.mkdirSync(reviewsDir, { recursive: true });
    }
    const ext = path.extname(originalName) || '.jpg';
    const fileName = `rev_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const targetPath = path.join(reviewsDir, fileName);

    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, targetPath);
    }

    return { url: `/uploads/reviews/${fileName}`, publicId: fileName };
  } finally {
    safeUnlink(filePath);
  }
}

/**
 * Uploads a private feedback screenshot to Cloudinary or local non-public uploads_private/feedback
 */
export async function uploadPrivateFeedbackAttachment(
  filePath: string,
  originalName: string
): Promise<UploadResult> {
  try {
    if (isCloudinaryConfigured) {
      try {
        return await uploadToCloudinaryOrThrow(
          filePath,
          {
            folder: 'homefinder/feedback',
            type: 'authenticated',
            transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
          },
          'feedback attachment'
        );
      } catch (err) {
        if (shouldRequirePersistentStorage()) throw err;
        console.warn('[Storage] Cloudinary feedback upload failed in dev, using private local fallback.');
      }
    } else if (shouldRequirePersistentStorage()) {
      await uploadToCloudinaryOrThrow(filePath, {}, 'feedback attachment');
    }

    const privateDir = path.join(__dirname, '../../uploads_private/feedback');
    if (!fs.existsSync(privateDir)) {
      fs.mkdirSync(privateDir, { recursive: true });
    }
    const ext = path.extname(originalName) || '.jpg';
    const fileName = `fb_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const targetPath = path.join(privateDir, fileName);

    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, targetPath);
    }

    return {
      url: `private://feedback/${fileName}`,
      publicId: fileName,
    };
  } finally {
    safeUnlink(filePath);
  }
}
