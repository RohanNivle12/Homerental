import { z } from 'zod';

const optionalLocationId = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() && !v.startsWith('custom_') ? v.trim() : undefined));

const optionalManualName = z
  .string()
  .max(120)
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim().replace(/\s+/g, ' ') : undefined));

function parseBooleanInput(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === '' || normalized === 'no') return false;
  }
  if (typeof val === 'number') return val !== 0;
  return undefined;
}

const optionalBool = z.preprocess(parseBooleanInput, z.boolean().optional());
const boolDefaultFalse = z.preprocess(parseBooleanInput, z.boolean().optional().default(false));

export const createPropertySchema = z
  .object({
    title: z.string().trim().min(1, 'Property title is required').max(150, 'Title cannot exceed 150 characters'),
    description: z
      .string()
      .trim()
      .min(1, 'Property description is required')
      .max(5000, 'Description cannot exceed 5000 characters'),
    propertyType: z.enum(['APARTMENT', 'INDEPENDENT_HOUSE', 'VILLA', 'STUDIO', 'PENTHOUSE', 'PG']),
    address: z.string().trim().min(1, 'Property address is required').max(500, 'Address cannot exceed 500 characters'),
    locality: z.string().optional().default(''),
    city: z.string().optional().default(''),
    state: z.string().optional().default(''),
    postalCode: z
      .string()
      .optional()
      .default('')
      .refine((v) => !v || v.trim().length >= 4, 'Postal code must be at least 4 characters when provided'),
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    stateId: optionalLocationId,
    districtId: optionalLocationId,
    subdistrictId: optionalLocationId,
    villageId: optionalLocationId,
    localityId: optionalLocationId,
    manualDistrictName: optionalManualName,
    manualTalukaName: optionalManualName,
    manualVillageName: optionalManualName,
    manualTownName: optionalManualName,
    manualLocalityName: optionalManualName,
    monthlyRent: z.coerce.number().positive('Monthly rent must be positive'),
    securityDeposit: z.coerce.number().nonnegative('Security deposit cannot be negative'),
    bedrooms: z.coerce.number().int().min(1, 'Bedrooms must be at least 1').max(20),
    bathrooms: z.coerce.number().int().min(1, 'Bathrooms must be at least 1').max(20),
    area: z.coerce.number().int().positive('Area must be positive square feet'),
    furnishing: z.enum(['FURNISHED', 'SEMI_FURNISHED', 'UNFURNISHED']),
    availableFrom: z
      .string()
      .datetime()
      .optional()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}/))
      .transform((val) => (val ? new Date(val) : new Date())),
    status: z.enum(['DRAFT', 'AVAILABLE', 'ACTIVE', 'RENTED', 'PAUSED', 'INACTIVE']).optional().default('AVAILABLE'),
    amenityIds: z.array(z.string()).optional().default([]),
    imageUrls: z.array(z.string()).optional().default([]),
    energyBillUrl: z.string().optional().nullable().or(z.literal('')),
    // PG and Accommodation Fields
    accommodationType: z.string().optional().nullable(),
    pgSharingType: z.string().optional().nullable(),
    pgGender: z.string().optional().nullable(),
    pgFoodIncluded: boolDefaultFalse,
    pgFoodType: z.string().optional().nullable(),
    pgTotalBeds: z.coerce.number().int().min(1).max(500).optional().nullable(),
    pgAvailableBeds: z.coerce.number().int().min(0).max(500).optional().nullable(),
    pgAttachedBathroom: boolDefaultFalse,
    pgRules: z.string().optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (!val.stateId && (!val.state || val.state.trim().length < 1)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['state'], message: 'State is required' });
    }
    const hasCity =
      (val.city && val.city.trim().length >= 1) ||
      Boolean(val.districtId || val.villageId || val.manualVillageName || val.manualTownName || val.manualDistrictName);
    if (!hasCity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['city'],
        message: 'City, village, town, or district is required',
      });
    }
    const hasLocality =
      (val.locality && val.locality.trim().length >= 1) ||
      Boolean(val.localityId || val.manualLocalityName || val.manualVillageName || val.manualTownName);
    if (!hasLocality) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['locality'],
        message: 'Locality / area is required',
      });
    }
  });

export const draftPropertySchema = z.object({
  title: z.string().max(150).optional().default('Untitled Draft'),
  description: z.string().optional().default(''),
  propertyType: z.enum(['APARTMENT', 'INDEPENDENT_HOUSE', 'VILLA', 'STUDIO', 'PENTHOUSE', 'PG']).optional().default('APARTMENT'),
  address: z.string().optional().default(''),
  locality: z.string().optional().default(''),
  city: z.string().optional().default(''),
  state: z.string().optional().default(''),
  postalCode: z.string().optional().default(''),
  latitude: z.coerce.number().min(-90).max(90).optional().default(20.5937),
  longitude: z.coerce.number().min(-180).max(180).optional().default(78.9629),
  stateId: optionalLocationId,
  districtId: optionalLocationId,
  subdistrictId: optionalLocationId,
  villageId: optionalLocationId,
  localityId: optionalLocationId,
  manualDistrictName: optionalManualName,
  manualTalukaName: optionalManualName,
  manualVillageName: optionalManualName,
  manualTownName: optionalManualName,
  manualLocalityName: optionalManualName,
  monthlyRent: z.coerce.number().nonnegative().optional().default(0),
  securityDeposit: z.coerce.number().nonnegative().optional().default(0),
  bedrooms: z.coerce.number().int().min(1).max(20).optional().default(1),
  bathrooms: z.coerce.number().int().min(1).max(20).optional().default(1),
  area: z.coerce.number().int().nonnegative().optional().default(0),
  furnishing: z.enum(['FURNISHED', 'SEMI_FURNISHED', 'UNFURNISHED']).optional().default('SEMI_FURNISHED'),
  availableFrom: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional().transform((val) => val ? new Date(val) : new Date()),
  status: z.literal('DRAFT').optional().default('DRAFT'),
  amenityIds: z.array(z.string()).optional().default([]),
  imageUrls: z.array(z.string()).optional().default([]),
  energyBillUrl: z.string().optional().nullable().or(z.literal('')),
  // PG and Accommodation Fields
  accommodationType: z.string().optional().nullable(),
  pgSharingType: z.string().optional().nullable(),
  pgGender: z.string().optional().nullable(),
  pgFoodIncluded: boolDefaultFalse,
  pgFoodType: z.string().optional().nullable(),
  pgTotalBeds: z.coerce.number().int().min(1).max(500).optional().nullable(),
  pgAvailableBeds: z.coerce.number().int().min(0).max(500).optional().nullable(),
  pgAttachedBathroom: boolDefaultFalse,
  pgRules: z.string().optional().nullable(),
});

export const updatePropertySchema = createPropertySchema.innerType().partial().extend({
  status: z.enum(['DRAFT', 'AVAILABLE', 'ACTIVE', 'RENTED', 'PAUSED', 'INACTIVE']).optional(),
  energyBillUrl: z.string().optional().nullable().or(z.literal('')),
});

export const updatePropertyStatusSchema = z.object({
  status: z.enum(['DRAFT', 'AVAILABLE', 'ACTIVE', 'RENTED', 'PAUSED', 'INACTIVE']),
  rejectionReason: z.string().optional(),
});

export const propertyQuerySchema = z.object({
  city: z.string().optional(),
  locality: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  pincode: z.string().optional(),
  stateId: optionalLocationId,
  districtId: optionalLocationId,
  subdistrictId: optionalLocationId,
  villageId: optionalLocationId,
  localityId: optionalLocationId,
  locationText: z.string().optional(),
  search: z.string().optional(),
  minRent: z.coerce.number().optional(),
  maxRent: z.coerce.number().optional(),
  bedrooms: z.string().optional(), // Can be single number or comma separated e.g. "1,2,3"
  bathrooms: z.string().optional(),
  propertyType: z.string().optional(), // Comma separated or single e.g. "APARTMENT,PG"
  accommodationType: z.string().optional(),
  pgGender: z.string().optional(),
  pgSharingType: z.string().optional(),
  pgFoodIncluded: optionalBool,
  furnishing: z.string().optional(),
  amenities: z.string().optional(), // Comma separated amenity names or IDs
  status: z.enum(['AVAILABLE', 'RENTED', 'ALL']).optional().default('AVAILABLE'),
  includeRented: boolDefaultFalse,
  sortBy: z.enum(['newest', 'rent_asc', 'rent_desc', 'area_desc']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(12),
  ownerVerifiedOnly: boolDefaultFalse,
});

export const mapQuerySchema = z.object({
  neLat: z.coerce.number(),
  neLng: z.coerce.number(),
  swLat: z.coerce.number(),
  swLng: z.coerce.number(),
  minRent: z.coerce.number().optional(),
  maxRent: z.coerce.number().optional(),
  bedrooms: z.string().optional(),
  propertyType: z.string().optional(),
  furnishing: z.string().optional(),
  stateId: optionalLocationId,
  districtId: optionalLocationId,
  subdistrictId: optionalLocationId,
  villageId: optionalLocationId,
  localityId: optionalLocationId,
  pgGender: z.string().optional(),
  pgSharingType: z.string().optional(),
  pgFoodIncluded: optionalBool,
});

export const radiusQuerySchema = z.object({
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  radiusKm: z.coerce.number().positive().max(500).default(10),
  minRent: z.coerce.number().optional(),
  maxRent: z.coerce.number().optional(),
});
