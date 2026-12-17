import { z } from 'zod';

/**
 * Sanitizes user-supplied text by trimming whitespace, normalizing line breaks,
 * removing control characters, and stripping raw HTML angle brackets to mitigate XSS.
 */
export function sanitizeUserText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

const ratingField = (label: string) =>
  z.coerce
    .number({ invalid_type_error: `${label} rating must be a number between 1 and 5.` })
    .int(`${label} rating must be a whole star between 1 and 5.`)
    .min(1, `${label} rating must be at least 1 star.`)
    .max(5, `${label} rating cannot exceed 5 stars.`);

export const createReviewSchema = z.object({
  overallRating: ratingField('Overall'),
  conditionRating: ratingField('Property condition'),
  locationRating: ratingField('Location & area'),
  cleanlinessRating: ratingField('Cleanliness'),
  communicationRating: ratingField('Owner communication'),
  valueRating: ratingField('Value for money'),
  comment: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length >= 10, 'Written review must be at least 10 characters.')
    .refine((v) => v.length <= 2000, 'Written review cannot exceed 2000 characters.'),
  photoUrls: z
    .array(
      z
        .string()
        .trim()
        .refine(
          (url) => url.startsWith('/uploads/') || url.startsWith('https://') || url.startsWith('http://'),
          'Invalid review photo URL.'
        )
    )
    .max(5, 'Maximum 5 photos can be attached to a review.')
    .optional()
    .default([]),
});

export const updateReviewSchema = z
  .object({
    overallRating: ratingField('Overall').optional(),
    conditionRating: ratingField('Property condition').optional(),
    locationRating: ratingField('Location & area').optional(),
    cleanlinessRating: ratingField('Cleanliness').optional(),
    communicationRating: ratingField('Owner communication').optional(),
    valueRating: ratingField('Value for money').optional(),
    comment: z
      .string()
      .transform(sanitizeUserText)
      .refine((v) => v.length >= 10, 'Written review must be at least 10 characters.')
      .refine((v) => v.length <= 2000, 'Written review cannot exceed 2000 characters.')
      .optional(),
    photoUrls: z
      .array(
        z
          .string()
          .trim()
          .refine(
            (url) => url.startsWith('/uploads/') || url.startsWith('https://') || url.startsWith('http://'),
            'Invalid review photo URL.'
          )
      )
      .max(5, 'Maximum 5 photos can be attached to a review.')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one review field must be provided for update.',
  });

export const reviewReplySchema = z.object({
  replyText: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length >= 2, 'Reply must be at least 2 characters.')
    .refine((v) => v.length <= 1000, 'Reply cannot exceed 1000 characters.'),
});

export const reviewReportSchema = z.object({
  reason: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length >= 3, 'Please specify a reason for reporting this review.')
    .refine((v) => v.length <= 150, 'Report reason is too long.'),
  details: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length <= 1000, 'Report details cannot exceed 1000 characters.')
    .optional(),
});

export const FEEDBACK_CATEGORIES = [
  'WEBSITE_BUG',
  'LISTING_PROBLEM',
  'LOCATION_INCORRECT',
  'SEARCH_FILTER_PROBLEM',
  'MAP_PROBLEM',
  'OWNER_EXPERIENCE',
  'TENANT_EXPERIENCE',
  'FEATURE_REQUEST',
  'OTHER',
] as const;

export const FEEDBACK_STATUSES = [
  'NEW',
  'UNDER_REVIEW',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
] as const;

export const createFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, {
    errorMap: () => ({ message: 'Please select a valid feedback category.' }),
  }),
  subject: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length >= 3, 'Subject must be at least 3 characters.')
    .refine((v) => v.length <= 160, 'Subject cannot exceed 160 characters.'),
  description: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length >= 10, 'Description must be at least 10 characters.')
    .refine((v) => v.length <= 3000, 'Description cannot exceed 3000 characters.'),
  contactPreference: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length <= 120, 'Contact preference cannot exceed 120 characters.')
    .optional()
    .nullable(),
  attachments: z
    .array(
      z.object({
        url: z.string().trim().min(1),
        publicId: z.string().trim().optional(),
        mimeType: z.string().trim().optional(),
        originalName: z
          .string()
          .transform(sanitizeUserText)
          .optional(),
      })
    )
    .max(3, 'Maximum 3 attachments allowed.')
    .optional()
    .default([]),
});

export const adminUpdateFeedbackSchema = z
  .object({
    status: z.enum(FEEDBACK_STATUSES).optional(),
    adminReply: z
      .string()
      .transform(sanitizeUserText)
      .refine((v) => v.length <= 2000, 'Admin reply cannot exceed 2000 characters.')
      .optional()
      .nullable(),
    internalNote: z
      .string()
      .transform(sanitizeUserText)
      .refine((v) => v.length >= 2, 'Internal note must be at least 2 characters.')
      .refine((v) => v.length <= 2000, 'Internal note cannot exceed 2000 characters.')
      .optional(),
  })
  .refine(
    (data) => data.status !== undefined || data.adminReply !== undefined || data.internalNote !== undefined,
    { message: 'Provide status, adminReply, or internalNote to update feedback.' }
  );

export const adminModerateReviewSchema = z.object({
  moderationStatus: z.enum(['PUBLISHED', 'FLAGGED', 'HIDDEN']),
  reportStatus: z.enum(['PENDING', 'RESOLVED', 'DISMISSED']).optional(),
  adminNotes: z
    .string()
    .transform(sanitizeUserText)
    .refine((v) => v.length <= 1000, 'Admin notes cannot exceed 1000 characters.')
    .optional(),
});
