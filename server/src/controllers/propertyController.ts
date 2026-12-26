import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import {
  createPropertySchema,
  draftPropertySchema,
  updatePropertySchema,
  updatePropertyStatusSchema,
  propertyQuerySchema,
  mapQuerySchema,
  radiusQuerySchema,
} from '../validators/propertyValidators';
import { haversineDistance, getBoundingBox } from '../utils/haversine';
import {
  uploadPropertyImage,
  uploadEnergyBillDocument,
  PersistentStorageError,
} from '../config/cloudinary';
import { createAuditLog } from '../utils/auditLogger';
import { sendPropertyPublishedEmail } from '../services/emailService';

export const getProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = propertyQuerySchema.parse(req.query);

    const andConditions: Prisma.PropertyWhereInput[] = [];

    // Rental / Listing status filtering
    if (query.status === 'RENTED') {
      andConditions.push({ status: 'RENTED' });
    } else if (query.includeRented || query.status === 'ALL') {
      andConditions.push({ status: { in: ['AVAILABLE', 'RENTED'] } });
    } else {
      andConditions.push({ status: 'AVAILABLE' });
    }

    // Exclude rejected moderation status from public listings
    andConditions.push({ moderationStatus: { not: 'REJECTED' } });

    // State matching (ID with legacy null-FK text fallback)
    let stateRecord: { id: string; name: string } | null = null;
    if (query.stateId) {
      stateRecord = await prisma.state.findUnique({
        where: { id: query.stateId },
        select: { id: true, name: true },
      });
      if (stateRecord) {
        andConditions.push({
          OR: [
            { stateId: query.stateId },
            {
              AND: [
                { stateId: null },
                { state: { contains: stateRecord.name } },
              ],
            },
          ],
        });
      } else {
        andConditions.push({ stateId: query.stateId });
      }
    } else if (query.state) {
      andConditions.push({ state: { contains: query.state.trim() } });
    }

    // District matching (ID with legacy null-FK text/alias fallback)
    let districtRecord: { id: string; name: string; aliases: string | null } | null = null;
    if (query.districtId) {
      districtRecord = await prisma.district.findUnique({
        where: { id: query.districtId },
        select: { id: true, name: true, aliases: true },
      });
      if (districtRecord) {
        const distNames = [
          districtRecord.name,
          ...(districtRecord.aliases ? districtRecord.aliases.split('|').map((a) => a.trim()).filter(Boolean) : []),
        ];
        andConditions.push({
          OR: [
            { districtId: query.districtId },
            {
              AND: [
                { districtId: null },
                {
                  OR: distNames.flatMap((n) => [
                    { city: { contains: n } },
                    { manualDistrictName: { contains: n } },
                  ]),
                },
              ],
            },
          ],
        });
      } else {
        andConditions.push({ districtId: query.districtId });
      }
    }

    // Taluka / Tehsil / Subdistrict matching
    if (query.subdistrictId) {
      const subdistrictRecord = await prisma.subdistrict.findUnique({
        where: { id: query.subdistrictId },
        select: { id: true, name: true, aliases: true },
      });
      if (subdistrictRecord) {
        const talukaNames = [
          subdistrictRecord.name,
          ...(subdistrictRecord.aliases ? subdistrictRecord.aliases.split('|').map((a) => a.trim()).filter(Boolean) : []),
        ];
        andConditions.push({
          OR: [
            { subdistrictId: query.subdistrictId },
            {
              AND: [
                { subdistrictId: null },
                {
                  OR: talukaNames.flatMap((n) => [
                    { locality: { contains: n } },
                    { city: { contains: n } },
                    { manualTalukaName: { contains: n } },
                  ]),
                },
              ],
            },
          ],
        });
      } else {
        andConditions.push({ subdistrictId: query.subdistrictId });
      }
    }

    // Settlement / Village matching
    if (query.villageId) {
      const villageRecord = await prisma.village.findUnique({
        where: { id: query.villageId },
        select: { id: true, name: true },
      });
      if (villageRecord) {
        andConditions.push({
          OR: [
            { villageId: query.villageId },
            {
              AND: [
                { villageId: null },
                {
                  OR: [
                    { locality: { contains: villageRecord.name } },
                    { city: { contains: villageRecord.name } },
                    { manualVillageName: { contains: villageRecord.name } },
                    { manualTownName: { contains: villageRecord.name } },
                  ],
                },
              ],
            },
          ],
        });
      } else {
        andConditions.push({ villageId: query.villageId });
      }
    }

    // Locality directory ID matching
    if (query.localityId) {
      const locRecord = await prisma.locality.findUnique({
        where: { id: query.localityId },
        select: { id: true, name: true },
      });
      if (locRecord) {
        andConditions.push({
          OR: [
            { localityId: query.localityId },
            { locality: { contains: locRecord.name } },
            { manualLocalityName: { contains: locRecord.name } },
          ],
        });
      } else {
        andConditions.push({ localityId: query.localityId });
      }
    }

    // Postal / PIN code matching
    const pin = query.postalCode || query.pincode;
    if (pin && pin.trim()) {
      andConditions.push({
        postalCode: { startsWith: pin.trim() },
      });
    }

    // City / Town matching (avoid duplicate restriction when districtId is selected)
    if (query.city && query.city.trim()) {
      const trimmedCity = query.city.trim().replace(/\s+/g, ' ');
      if (!districtRecord || districtRecord.name.toLowerCase() !== trimmedCity.toLowerCase()) {
        andConditions.push({
          OR: [
            { city: { contains: trimmedCity } },
            { manualDistrictName: { contains: trimmedCity } },
            { manualTownName: { contains: trimmedCity } },
            { manualVillageName: { contains: trimmedCity } },
          ],
        });
      }
    }

    // Locality / Area matching (searches both official locality text and manual village/town/locality)
    if (query.locality && query.locality.trim()) {
      const locTerm = query.locality.trim().replace(/\s+/g, ' ');
      andConditions.push({
        OR: [
          { locality: { contains: locTerm } },
          { manualLocalityName: { contains: locTerm } },
          { manualVillageName: { contains: locTerm } },
          { manualTownName: { contains: locTerm } },
        ],
      });
    }

    // Unified verified + manual location text search
    if (query.locationText && query.locationText.trim()) {
      const locText = query.locationText.trim().replace(/\s+/g, ' ');
      andConditions.push({
        OR: [
          { stateRel: { name: { contains: locText } } },
          { districtRel: { OR: [{ name: { contains: locText } }, { aliases: { contains: locText } }] } },
          { subdistrictRel: { OR: [{ name: { contains: locText } }, { aliases: { contains: locText } }] } },
          { villageRel: { name: { contains: locText } } },
          { localityRel: { name: { contains: locText } } },
          { manualDistrictName: { contains: locText } },
          { manualTalukaName: { contains: locText } },
          { manualVillageName: { contains: locText } },
          { manualTownName: { contains: locText } },
          { manualLocalityName: { contains: locText } },
          { city: { contains: locText } },
          { locality: { contains: locText } },
          { state: { contains: locText } },
          { postalCode: { startsWith: locText } },
        ],
      });
    }

    // Full-text search term across title, description, address, locality, city, and manual location names
    if (query.search && query.search.trim()) {
      const term = query.search.trim().replace(/\s+/g, ' ');
      andConditions.push({
        OR: [
          { title: { contains: term } },
          { description: { contains: term } },
          { locality: { contains: term } },
          { city: { contains: term } },
          { address: { contains: term } },
          { postalCode: { startsWith: term } },
          { manualDistrictName: { contains: term } },
          { manualTalukaName: { contains: term } },
          { manualVillageName: { contains: term } },
          { manualTownName: { contains: term } },
          { manualLocalityName: { contains: term } },
          { districtRel: { name: { contains: term } } },
          { subdistrictRel: { name: { contains: term } } },
          { villageRel: { name: { contains: term } } },
        ],
      });
    }

    // Budget Min/Max Rent
    if (query.minRent !== undefined || query.maxRent !== undefined) {
      const rentCond: Prisma.DecimalFilter = {};
      if (query.minRent !== undefined) rentCond.gte = query.minRent;
      if (query.maxRent !== undefined) rentCond.lte = query.maxRent;
      andConditions.push({ monthlyRent: rentCond });
    }

    // Bedrooms
    if (query.bedrooms) {
      const beds = query.bedrooms.split(',').map((b) => parseInt(b.trim(), 10)).filter((n) => !isNaN(n));
      if (beds.length > 0) {
        andConditions.push({ bedrooms: { in: beds } });
      }
    }

    // Bathrooms
    if (query.bathrooms) {
      const baths = parseInt(query.bathrooms.trim(), 10);
      if (!isNaN(baths)) {
        andConditions.push({ bathrooms: { gte: baths } });
      }
    }

    // Property Type
    if (query.propertyType) {
      const types = query.propertyType.split(',').map((t) => t.trim()) as any[];
      if (types.length > 0) {
        andConditions.push({ propertyType: { in: types } });
      }
    }

    // PG & Accommodation filters
    if (query.accommodationType) {
      const accTypes = query.accommodationType.split(',').map((t) => t.trim());
      andConditions.push({ accommodationType: { in: accTypes } });
    }

    if (query.pgGender) {
      const genders = query.pgGender.split(',').map((g) => g.trim());
      andConditions.push({ pgGender: { in: genders } });
    }

    if (query.pgSharingType) {
      const sharings = query.pgSharingType.split(',').map((s) => s.trim());
      andConditions.push({ pgSharingType: { in: sharings } });
    }

    if (query.pgFoodIncluded !== undefined) {
      andConditions.push({ pgFoodIncluded: query.pgFoodIncluded });
    }

    // Furnishing Status
    if (query.furnishing) {
      const furnishings = query.furnishing.split(',').map((f) => f.trim()) as any[];
      if (furnishings.length > 0) {
        andConditions.push({ furnishing: { in: furnishings } });
      }
    }

    // Amenities (match ALL selected amenities by ID or name)
    if (query.amenities) {
      const tokens = query.amenities.split(',').map((a) => a.trim()).filter(Boolean);
      for (const token of tokens) {
        andConditions.push({
          amenities: {
            some: {
              OR: [
                { amenityId: token },
                { amenity: { name: { contains: token } } },
              ],
            },
          },
        });
      }
    }

    // Verified Owner Only
    if (query.ownerVerifiedOnly) {
      andConditions.push({
        owner: {
          ownerVerification: {
            status: 'APPROVED',
          },
        },
      });
    }

    const where: Prisma.PropertyWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};

    let orderBy: Prisma.PropertyOrderByWithRelationInput = { createdAt: 'desc' };
    if (query.sortBy === 'rent_asc') orderBy = { monthlyRent: 'asc' };
    if (query.sortBy === 'rent_desc') orderBy = { monthlyRent: 'desc' };
    if (query.sortBy === 'area_desc') orderBy = { area: 'desc' };

    const skip = (query.page - 1) * query.limit;

    const [total, properties] = await Promise.all([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        include: {
          images: {
            orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }],
            take: 5,
          },
          amenities: {
            include: { amenity: true },
          },
          stateRel: { select: { id: true, name: true, lgdCode: true } },
          districtRel: { select: { id: true, name: true, lgdCode: true, region: true } },
          subdistrictRel: { select: { id: true, name: true, lgdCode: true } },
          villageRel: { select: { id: true, name: true, lgdCode: true } },
          localityRel: { select: { id: true, name: true, pincode: true } },
          owner: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              ownerVerification: {
                select: { status: true },
              },
            },
          },
        },
      }),
    ]);

    // Attach live DB review statistics (batch query to avoid N+1)
    const propertyIds = properties.map((p: any) => p.id);
    const reviewAggs =
      propertyIds.length > 0
        ? await prisma.propertyReview.groupBy({
            by: ['propertyId'],
            where: {
              propertyId: { in: propertyIds },
              moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] },
            },
            _count: { id: true },
            _avg: { overallRating: true },
          })
        : [];
    const ratingMap = new Map(
      reviewAggs.map((row) => [
        row.propertyId,
        {
          reviewCount: row._count.id,
          averageRating: row._avg.overallRating !== null ? Number(row._avg.overallRating.toFixed(1)) : 0,
        },
      ])
    );

    // Sanitize properties: Strictly exclude private energyBillUrl from public discovery
    const sanitizedProperties = properties.map((prop: any) => {
      const { energyBillUrl, ...rest } = prop;
      const rStats = ratingMap.get(prop.id);
      return {
        ...rest,
        reviewCount: rStats?.reviewCount || 0,
        averageRating: rStats?.averageRating || 0,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        properties: sanitizedProperties,
        pagination: {
          total,
          page: query.page,
          limit: query.limit,
          totalPages: Math.ceil(total / query.limit),
        },
      },
    });
  } catch (error: any) {
    console.error('[PropertyController:getProperties]', error?.message || error);
    next(error);
  }
};

export const getPropertyById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    const property = await prisma.property.findUnique({
      where: { id },
      include: {
        images: {
          orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }],
        },
        amenities: {
          include: { amenity: true },
        },
        stateRel: { select: { id: true, name: true, lgdCode: true } },
        districtRel: { select: { id: true, name: true, lgdCode: true, region: true } },
        subdistrictRel: { select: { id: true, name: true, lgdCode: true } },
        villageRel: { select: { id: true, name: true, lgdCode: true } },
        localityRel: { select: { id: true, name: true, pincode: true } },
        owner: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            avatarUrl: true,
            createdAt: true,
            ownerVerification: {
              select: { status: true },
            },
          },
        },
      },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    // Increment view count asynchronously
    prisma.property
      .update({
        where: { id },
        data: { viewsCount: { increment: 1 } },
      })
      .catch((err) => console.error('Failed to increment view count:', err));

    // Fetch up to 4 similar properties in same city/locality
    const similarProperties = await prisma.property.findMany({
      where: {
        id: { not: id },
        city: property.city,
        status: 'AVAILABLE',
        moderationStatus: { not: 'REJECTED' },
      },
      take: 4,
      include: {
        images: {
          orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }],
          take: 1,
        },
      },
    });

    // Compute real DB rating summary for property details
    const reviewAgg = await prisma.propertyReview.aggregate({
      where: { propertyId: id, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] } },
      _count: { id: true },
      _avg: { overallRating: true },
    });

    // Enforce private energy bill document access: Only owner and admin can view
    const isAuthorized = req.user && (req.user.id === property.ownerId || req.user.role === 'ADMIN');
    const baseProperty = isAuthorized
      ? property
      : (() => {
          const { energyBillUrl, ...rest } = property as any;
          return rest;
        })();

    const sanitizedProperty = {
      ...baseProperty,
      reviewCount: reviewAgg._count.id,
      averageRating: reviewAgg._avg.overallRating !== null ? Number(reviewAgg._avg.overallRating.toFixed(1)) : 0,
    };

    const sanitizedSimilar = similarProperties.map((sim: any) => {
      const { energyBillUrl, ...rest } = sim;
      return rest;
    });

    res.status(200).json({
      success: true,
      data: {
        property: sanitizedProperty,
        similarProperties: sanitizedSimilar,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPropertiesOnMap = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = mapQuerySchema.parse(req.query);

    const minLat = Math.min(query.swLat, query.neLat);
    const maxLat = Math.max(query.swLat, query.neLat);
    const minLng = Math.min(query.swLng, query.neLng);
    const maxLng = Math.max(query.swLng, query.neLng);

    const where: Prisma.PropertyWhereInput = {
      status: 'AVAILABLE',
      moderationStatus: { not: 'REJECTED' },
      latitude: { gte: minLat, lte: maxLat },
      longitude: { gte: minLng, lte: maxLng },
    };

    if (query.stateId) where.stateId = query.stateId;
    if (query.districtId) where.districtId = query.districtId;
    if (query.subdistrictId) where.subdistrictId = query.subdistrictId;
    if (query.villageId) where.villageId = query.villageId;
    if (query.localityId) where.localityId = query.localityId;
    if (query.pgGender) where.pgGender = { in: query.pgGender.split(',').map((s) => s.trim()) };
    if (query.pgSharingType) where.pgSharingType = { in: query.pgSharingType.split(',').map((s) => s.trim()) };
    if (query.pgFoodIncluded !== undefined) where.pgFoodIncluded = query.pgFoodIncluded;

    if (query.minRent !== undefined || query.maxRent !== undefined) {
      where.monthlyRent = {};
      if (query.minRent !== undefined) where.monthlyRent.gte = query.minRent;
      if (query.maxRent !== undefined) where.monthlyRent.lte = query.maxRent;
    }

    if (query.bedrooms) {
      const beds = query.bedrooms.split(',').map((b) => parseInt(b.trim(), 10)).filter((n) => !isNaN(n));
      if (beds.length > 0) where.bedrooms = { in: beds };
    }

    if (query.propertyType) {
      const types = query.propertyType.split(',').map((t) => t.trim()) as any[];
      where.propertyType = { in: types };
    }

    if (query.furnishing) {
      const furnishings = query.furnishing.split(',').map((f) => f.trim()) as any[];
      where.furnishing = { in: furnishings };
    }

    const properties = await prisma.property.findMany({
      where,
      take: 100, // Return up to 100 markers for area
      select: {
        id: true,
        title: true,
        monthlyRent: true,
        bedrooms: true,
        bathrooms: true,
        propertyType: true,
        locality: true,
        city: true,
        latitude: true,
        longitude: true,
        images: {
          where: { isPrimary: true },
          take: 1,
          select: { url: true },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

export const getPropertiesByRadius = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = radiusQuerySchema.parse(req.query);
    const box = getBoundingBox(query.lat, query.lng, query.radiusKm);

    const where: Prisma.PropertyWhereInput = {
      status: 'AVAILABLE',
      moderationStatus: { not: 'REJECTED' },
      latitude: { gte: box.minLat, lte: box.maxLat },
      longitude: { gte: box.minLng, lte: box.maxLng },
    };

    if (query.minRent !== undefined || query.maxRent !== undefined) {
      where.monthlyRent = {};
      if (query.minRent !== undefined) where.monthlyRent.gte = query.minRent;
      if (query.maxRent !== undefined) where.monthlyRent.lte = query.maxRent;
    }

    const candidateProperties = await prisma.property.findMany({
      where,
      include: {
        images: { take: 1 },
      },
    });

    // Exact Haversine distance filtering and sort
    const withDistances = candidateProperties
      .map((p: any) => {
        const { energyBillUrl, ...rest } = p;
        return {
          ...rest,
          distanceKm: Math.round(haversineDistance(query.lat, query.lng, p.latitude, p.longitude) * 10) / 10,
        };
      })
      .filter((p) => p.distanceKm <= query.radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.status(200).json({
      success: true,
      data: { properties: withDistances },
    });
  } catch (error) {
    next(error);
  }
};

async function recordManualLocationSubmissions(params: {
  propertyId: string;
  stateId?: string | null;
  districtId?: string | null;
  subdistrictId?: string | null;
  villageId?: string | null;
  pincode?: string | null;
  manualDistrictName?: string | null;
  manualTalukaName?: string | null;
  manualVillageName?: string | null;
  manualTownName?: string | null;
  manualLocalityName?: string | null;
}): Promise<void> {
  const entries: Array<{
    level: 'DISTRICT' | 'TALUKA' | 'VILLAGE' | 'TOWN' | 'LOCALITY';
    enteredName: string;
  }> = [];

  if (params.manualDistrictName?.trim()) {
    entries.push({ level: 'DISTRICT', enteredName: params.manualDistrictName.trim() });
  }
  if (params.manualTalukaName?.trim()) {
    entries.push({ level: 'TALUKA', enteredName: params.manualTalukaName.trim() });
  }
  if (params.manualVillageName?.trim()) {
    entries.push({ level: 'VILLAGE', enteredName: params.manualVillageName.trim() });
  }
  if (params.manualTownName?.trim()) {
    entries.push({ level: 'TOWN', enteredName: params.manualTownName.trim() });
  }
  if (params.manualLocalityName?.trim()) {
    entries.push({ level: 'LOCALITY', enteredName: params.manualLocalityName.trim() });
  }

  if (entries.length === 0) return;

  await prisma.$transaction(async (tx) => {
    for (const item of entries) {
      const normalizedName = item.enteredName.replace(/\s+/g, ' ').trim().toLowerCase();
      const existing = await tx.unverifiedLocationEntry.findFirst({
        where: {
          level: item.level,
          normalizedName,
          stateId: params.stateId || null,
          districtId: params.districtId || null,
          subdistrictId: params.subdistrictId || null,
        },
      });

      if (existing) {
        await tx.unverifiedLocationEntry.update({
          where: { id: existing.id },
          data: {
            submissionCount: { increment: 1 },
            ...(existing.propertyId ? {} : { propertyId: params.propertyId }),
            ...(params.pincode && !existing.pincode ? { pincode: params.pincode } : {}),
          },
        });
      } else {
        await tx.unverifiedLocationEntry.create({
          data: {
            level: item.level,
            enteredName: item.enteredName,
            normalizedName,
            stateId: params.stateId || null,
            districtId: params.districtId || null,
            subdistrictId: params.subdistrictId || null,
            villageId: params.villageId || null,
            pincode: params.pincode || null,
            propertyId: params.propertyId,
            status: 'UNVERIFIED',
          },
        });
      }
    }
  });
}

export const createProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const isDraft = req.body.status === 'DRAFT';
    const data = isDraft
      ? draftPropertySchema.parse(req.body)
      : createPropertySchema.parse(req.body);

    if (data.districtId && data.stateId) {
      const district = await prisma.district.findUnique({ where: { id: data.districtId } });
      if (!district || district.stateId !== data.stateId) {
        res.status(400).json({
          success: false,
          message: 'The selected District does not belong to the selected State.',
        });
        return;
      }
    }

    if (data.subdistrictId && data.districtId) {
      const subdistrict = await prisma.subdistrict.findUnique({ where: { id: data.subdistrictId } });
      if (!subdistrict || subdistrict.districtId !== data.districtId) {
        res.status(400).json({
          success: false,
          message: 'The selected Subdistrict does not belong to the selected District.',
        });
        return;
      }
    }

    if (data.villageId && data.subdistrictId) {
      const village = await prisma.village.findUnique({ where: { id: data.villageId } });
      if (!village || village.subdistrictId !== data.subdistrictId) {
        res.status(400).json({
          success: false,
          message: 'The selected Settlement/Village does not belong to the selected Subdistrict.',
        });
        return;
      }
    }

    if (data.localityId && data.districtId) {
      const loc = await prisma.locality.findUnique({ where: { id: data.localityId } });
      if (!loc || loc.districtId !== data.districtId) {
        res.status(400).json({
          success: false,
          message: 'The selected Locality does not belong to the selected District.',
        });
        return;
      }
    }

    // Map input status (supporting ACTIVE/INACTIVE aliases)
    let dbStatus: 'DRAFT' | 'AVAILABLE' | 'RENTED' | 'PAUSED' = 'AVAILABLE';
    if (data.status === 'PAUSED' || (data.status as any) === 'INACTIVE') dbStatus = 'PAUSED';
    else if (data.status === 'RENTED') dbStatus = 'RENTED';
    else if (data.status === 'DRAFT') dbStatus = 'DRAFT';
    else dbStatus = 'AVAILABLE';

    // New active listings are APPROVED so they appear immediately; drafts remain PENDING
    const moderationStatus = dbStatus === 'DRAFT' ? 'PENDING' : 'APPROVED';

    // Auto-resolve state and city from hierarchical links if missing
    if (data.districtId && !data.stateId) {
      const dist = await prisma.district.findUnique({ where: { id: data.districtId } });
      if (dist) data.stateId = dist.stateId;
    }

    if (data.districtId && (!data.city || data.city === 'Draft city')) {
      const dist = await prisma.district.findUnique({ where: { id: data.districtId } });
      if (dist) data.city = dist.name;
    }

    if (data.stateId && (!data.state || data.state === 'Draft state')) {
      const st = await prisma.state.findUnique({ where: { id: data.stateId } });
      if (st) data.state = st.name;
    }

    const mDistrict = data.manualDistrictName?.trim() || null;
    const mTaluka = data.manualTalukaName?.trim() || null;
    const mVillage = data.manualVillageName?.trim() || null;
    const mTown = data.manualTownName?.trim() || null;
    const mLocality = data.manualLocalityName?.trim() || null;
    const hasManualLocation = Boolean(mDistrict || mTaluka || mVillage || mTown || mLocality);
    const locationVerificationStatus = hasManualLocation ? 'UNVERIFIED' : 'VERIFIED';

    const safeTitle = data.title?.trim() || 'Untitled Draft';
    const safeDesc = data.description?.trim() || 'Draft property listing';
    const safeAddress = data.address?.trim() || 'Draft address pending';
    const safeLocality =
      data.locality?.trim() || mLocality || mTown || mVillage || mTaluka || 'Draft locality';
    const safeCity =
      data.city?.trim() || mTown || mVillage || mTaluka || mDistrict || 'Draft city';
    const safeState = data.state?.trim() || 'Draft state';
    const safePostalCode = data.postalCode?.trim() || '000000';
    const safeLat = typeof data.latitude === 'number' && !isNaN(data.latitude) ? data.latitude : 20.5937;
    const safeLng = typeof data.longitude === 'number' && !isNaN(data.longitude) ? data.longitude : 78.9629;

    const property = await prisma.property.create({
      data: {
        ownerId: req.user.id,
        title: safeTitle,
        description: safeDesc,
        propertyType: data.propertyType || 'APARTMENT',
        address: safeAddress,
        locality: safeLocality,
        city: safeCity,
        state: safeState,
        postalCode: safePostalCode,
        stateId: data.stateId || null,
        districtId: data.districtId || null,
        subdistrictId: data.subdistrictId || null,
        villageId: data.villageId || null,
        localityId: data.localityId || null,
        manualDistrictName: mDistrict,
        manualTalukaName: mTaluka,
        manualVillageName: mVillage,
        manualTownName: mTown,
        manualLocalityName: mLocality,
        locationVerificationStatus,
        latitude: safeLat,
        longitude: safeLng,
        monthlyRent: data.monthlyRent || 0,
        securityDeposit: data.securityDeposit || 0,
        bedrooms: data.bedrooms || 1,
        bathrooms: data.bathrooms || 1,
        area: data.area || 0,
        furnishing: data.furnishing || 'SEMI_FURNISHED',
        availableFrom: data.availableFrom || new Date(),
        status: dbStatus,
        moderationStatus,
        energyBillUrl: data.energyBillUrl ? data.energyBillUrl.trim() : null,
        accommodationType: data.accommodationType || null,
        pgSharingType: data.pgSharingType || null,
        pgGender: data.pgGender || null,
        pgFoodIncluded: data.pgFoodIncluded ?? false,
        pgFoodType: data.pgFoodType || null,
        pgTotalBeds: data.pgTotalBeds || null,
        pgAvailableBeds: data.pgAvailableBeds !== undefined ? data.pgAvailableBeds : (data.pgTotalBeds || null),
        pgAttachedBathroom: data.pgAttachedBathroom ?? false,
        pgRules: data.pgRules || null,
        images: {
          create: (data.imageUrls || []).map((url, index) => ({
            url,
            isPrimary: index === 0,
            order: index,
          })),
        },
        amenities: {
          create: (data.amenityIds || []).map((amenityId) => ({
            amenityId,
          })),
        },
      },
      include: {
        images: true,
        amenities: { include: { amenity: true } },
      },
    });

    if (hasManualLocation) {
      await recordManualLocationSubmissions({
        propertyId: property.id,
        stateId: property.stateId,
        districtId: property.districtId,
        subdistrictId: property.subdistrictId,
        villageId: property.villageId,
        pincode: property.postalCode !== '000000' ? property.postalCode : null,
        manualDistrictName: mDistrict,
        manualTalukaName: mTaluka,
        manualVillageName: mVillage,
        manualTownName: mTown,
        manualLocalityName: mLocality,
      });
    }

    if (dbStatus !== 'DRAFT') {
      // Notify user about moderation status for published listings
      await prisma.notification.create({
        data: {
          userId: req.user.id,
          type: 'MODERATION',
          title: moderationStatus === 'APPROVED' ? 'Listing Published!' : 'Listing Under Review',
          message:
            moderationStatus === 'APPROVED'
              ? `Your listing "${property.title}" is now active and live.`
              : `Your listing "${property.title}" was submitted and is pending administrator moderation.`,
          linkUrl: `/properties/${property.id}`,
        },
      });

      if (dbStatus === 'AVAILABLE' && req.user.email) {
        const locationSummary = [
          property.locality,
          property.city,
          property.state,
          property.postalCode && property.postalCode !== '000000' ? property.postalCode : undefined,
        ]
          .filter(Boolean)
          .join(', ');
        void sendPropertyPublishedEmail({
          ownerEmail: req.user.email,
          ownerName: req.user.fullName,
          userId: req.user.id,
          propertyId: property.id,
          title: property.title,
          locationText: locationSummary || property.address,
          monthlyRent: property.monthlyRent.toString(),
          propertyType: property.propertyType,
          statusLabel: moderationStatus === 'APPROVED' ? 'ACTIVE & LIVE' : 'PENDING REVIEW',
        }).catch((emailErr) => {
          console.error('[PropertyPublishEmailError]', emailErr?.message || emailErr);
        });
      }
    }

    await createAuditLog({
      req,
      action: dbStatus === 'DRAFT' ? 'PROPERTY_DRAFT_SAVED' : 'PROPERTY_CREATED',
      entityType: 'PROPERTY',
      entityId: property.id,
      details: { title: property.title, status: dbStatus, moderationStatus },
    });

    res.status(201).json({
      success: true,
      message:
        dbStatus === 'DRAFT'
          ? 'Draft saved successfully.'
          : moderationStatus === 'APPROVED'
          ? 'Listing published successfully!'
          : 'Listing submitted for admin moderation.',
      data: { property },
    });
  } catch (error) {
    next(error);
  }
};

export const updateProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const property = await prisma.property.findUnique({
      where: { id },
      include: { images: true },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found' });
      return;
    }

    // IDOR protection: Verify ownership or admin role
    if (property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to modify this property.',
      });
      return;
    }

    const isDraft = req.body.status === 'DRAFT';
    const data = isDraft
      ? draftPropertySchema.partial().parse(req.body)
      : updatePropertySchema.parse(req.body);

    const targetStateId = data.stateId || property.stateId;
    const targetDistrictId = data.districtId || property.districtId;
    const targetSubdistrictId = data.subdistrictId || property.subdistrictId;

    if (data.districtId && targetStateId) {
      const district = await prisma.district.findUnique({ where: { id: data.districtId } });
      if (!district || district.stateId !== targetStateId) {
        res.status(400).json({
          success: false,
          message: 'The selected District does not belong to the selected State.',
        });
        return;
      }
    }

    if (data.subdistrictId && targetDistrictId) {
      const subdistrict = await prisma.subdistrict.findUnique({ where: { id: data.subdistrictId } });
      if (!subdistrict || subdistrict.districtId !== targetDistrictId) {
        res.status(400).json({
          success: false,
          message: 'The selected Subdistrict does not belong to the selected District.',
        });
        return;
      }
    }

    if (data.villageId && targetSubdistrictId) {
      const village = await prisma.village.findUnique({ where: { id: data.villageId } });
      if (!village || village.subdistrictId !== targetSubdistrictId) {
        res.status(400).json({
          success: false,
          message: 'The selected Settlement/Village does not belong to the selected Subdistrict.',
        });
        return;
      }
    }

    if (data.localityId && targetDistrictId) {
      const loc = await prisma.locality.findUnique({ where: { id: data.localityId } });
      if (!loc || loc.districtId !== targetDistrictId) {
        res.status(400).json({
          success: false,
          message: 'The selected Locality does not belong to the selected District.',
        });
        return;
      }
    }

    const { imageUrls, amenityIds, ...updateFields } = data;
    let publishingFromDraft = false;

    // Preserve explicit nulling of cleared child location IDs and manual location names
    if (req.body.stateId === null || req.body.stateId === '') (updateFields as any).stateId = null;
    if (req.body.districtId === null || req.body.districtId === '') (updateFields as any).districtId = null;
    if (req.body.subdistrictId === null || req.body.subdistrictId === '') (updateFields as any).subdistrictId = null;
    if (req.body.villageId === null || req.body.villageId === '') (updateFields as any).villageId = null;
    if (req.body.localityId === null || req.body.localityId === '') (updateFields as any).localityId = null;
    if (req.body.manualDistrictName === null || req.body.manualDistrictName === '') (updateFields as any).manualDistrictName = null;
    if (req.body.manualTalukaName === null || req.body.manualTalukaName === '') (updateFields as any).manualTalukaName = null;
    if (req.body.manualVillageName === null || req.body.manualVillageName === '') (updateFields as any).manualVillageName = null;
    if (req.body.manualTownName === null || req.body.manualTownName === '') (updateFields as any).manualTownName = null;
    if (req.body.manualLocalityName === null || req.body.manualLocalityName === '') (updateFields as any).manualLocalityName = null;

    const resolveManualVal = (key: 'manualDistrictName' | 'manualTalukaName' | 'manualVillageName' | 'manualTownName' | 'manualLocalityName') => {
      if (Object.prototype.hasOwnProperty.call(updateFields, key)) {
        const val = (updateFields as any)[key];
        const cleaned = typeof val === 'string' && val.trim() ? val.trim() : null;
        (updateFields as any)[key] = cleaned;
        return cleaned;
      }
      return (property as any)[key] || null;
    };

    const nextManualDistrict = resolveManualVal('manualDistrictName');
    const nextManualTaluka = resolveManualVal('manualTalukaName');
    const nextManualVillage = resolveManualVal('manualVillageName');
    const nextManualTown = resolveManualVal('manualTownName');
    const nextManualLocality = resolveManualVal('manualLocalityName');
    const anyManualSubmitted = Boolean(
      data.manualDistrictName?.trim() ||
        data.manualTalukaName?.trim() ||
        data.manualVillageName?.trim() ||
        data.manualTownName?.trim() ||
        data.manualLocalityName?.trim()
    );
    const hasAnyEffectiveManual = Boolean(
      nextManualDistrict || nextManualTaluka || nextManualVillage || nextManualTown || nextManualLocality
    );

    if (!hasAnyEffectiveManual) {
      (updateFields as any).locationVerificationStatus = 'VERIFIED';
    } else if (anyManualSubmitted) {
      (updateFields as any).locationVerificationStatus = 'UNVERIFIED';
    }

    // Auto-resolve city / state from location relations or manual fields if needed
    if (data.districtId && (!data.city || data.city === 'Draft city')) {
      const dist = await prisma.district.findUnique({ where: { id: data.districtId } });
      if (dist) (updateFields as any).city = dist.name;
    } else if (!data.districtId && (nextManualTown || nextManualVillage || nextManualDistrict) && (!data.city || data.city === 'Draft city')) {
      (updateFields as any).city = nextManualTown || nextManualVillage || nextManualDistrict;
    }
    if ((nextManualLocality || nextManualTown || nextManualVillage) && (!data.locality || data.locality === 'Draft locality')) {
      (updateFields as any).locality = nextManualLocality || nextManualTown || nextManualVillage;
    }
    if (data.stateId && (!data.state || data.state === 'Draft state')) {
      const st = await prisma.state.findUnique({ where: { id: data.stateId } });
      if (st) (updateFields as any).state = st.name;
    }

    if (updateFields.status) {
      if (updateFields.status === 'PAUSED' || (updateFields.status as any) === 'INACTIVE') {
        updateFields.status = 'PAUSED';
      } else if (updateFields.status === 'RENTED') {
        updateFields.status = 'RENTED';
      } else if (updateFields.status === 'DRAFT') {
        updateFields.status = 'DRAFT';
      } else {
        updateFields.status = 'AVAILABLE';
      }

      // If transition to AVAILABLE from DRAFT, enforce publishing validation
      if (updateFields.status === 'AVAILABLE' && property.status === 'DRAFT') {
        publishingFromDraft = true;
        const finalTitle = updateFields.title ?? property.title;
        const finalDesc = updateFields.description ?? property.description;
        const finalAddress = updateFields.address ?? property.address;
        const finalRent = updateFields.monthlyRent !== undefined ? Number(updateFields.monthlyRent) : Number(property.monthlyRent);
        const finalArea = updateFields.area !== undefined ? Number(updateFields.area) : property.area;

        if (!finalTitle || finalTitle.trim().length === 0 || finalTitle.trim() === 'Untitled Draft') {
          res.status(400).json({ success: false, message: 'Property title is required to publish.' });
          return;
        }
        if (finalTitle.trim().length > 150) {
          res.status(400).json({ success: false, message: 'Property title cannot exceed 150 characters.' });
          return;
        }
        if (!finalDesc || finalDesc.trim().length === 0 || finalDesc.trim() === 'Draft property listing') {
          res.status(400).json({ success: false, message: 'Property description is required to publish.' });
          return;
        }
        if (finalDesc.trim().length > 5000) {
          res.status(400).json({ success: false, message: 'Property description cannot exceed 5000 characters.' });
          return;
        }
        if (!finalAddress || finalAddress.trim().length === 0 || finalAddress.trim() === 'Draft address pending') {
          res.status(400).json({ success: false, message: 'Property address is required to publish.' });
          return;
        }
        if (finalAddress.trim().length > 500) {
          res.status(400).json({ success: false, message: 'Property address cannot exceed 500 characters.' });
          return;
        }
        if (!finalRent || finalRent <= 0) {
          res.status(400).json({ success: false, message: 'Monthly rent must be a positive number to publish.' });
          return;
        }
        if (!finalArea || finalArea <= 0) {
          res.status(400).json({ success: false, message: 'Floor area must be a positive number to publish.' });
          return;
        }

        // Set approved moderation status on publication
        (updateFields as any).moderationStatus = 'APPROVED';
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (imageUrls) {
        await tx.propertyImage.deleteMany({ where: { propertyId: id } });
        if (imageUrls.length > 0) {
          await tx.propertyImage.createMany({
            data: imageUrls.map((url, index) => ({
              propertyId: id,
              url,
              isPrimary: index === 0,
              order: index,
            })),
          });
        }
      }

      if (amenityIds) {
        await tx.propertyAmenity.deleteMany({ where: { propertyId: id } });
        if (amenityIds.length > 0) {
          await tx.propertyAmenity.createMany({
            data: amenityIds.map((amenityId) => ({
              propertyId: id,
              amenityId,
            })),
          });
        }
      }

      return tx.property.update({
        where: { id },
        data: updateFields as any,
        include: {
          images: true,
          amenities: { include: { amenity: true } },
          stateRel: { select: { id: true, name: true, lgdCode: true } },
          districtRel: { select: { id: true, name: true, lgdCode: true, region: true } },
          subdistrictRel: { select: { id: true, name: true, lgdCode: true } },
          villageRel: { select: { id: true, name: true, lgdCode: true } },
          localityRel: { select: { id: true, name: true, pincode: true } },
        },
      });
    });

    if (anyManualSubmitted) {
      await recordManualLocationSubmissions({
        propertyId: updated.id,
        stateId: updated.stateId,
        districtId: updated.districtId,
        subdistrictId: updated.subdistrictId,
        villageId: updated.villageId,
        pincode: updated.postalCode !== '000000' ? updated.postalCode : null,
        manualDistrictName: data.manualDistrictName?.trim() || null,
        manualTalukaName: data.manualTalukaName?.trim() || null,
        manualVillageName: data.manualVillageName?.trim() || null,
        manualTownName: data.manualTownName?.trim() || null,
        manualLocalityName: data.manualLocalityName?.trim() || null,
      });
    }

    if (publishingFromDraft) {
      await prisma.notification.create({
        data: {
          userId: req.user.id,
          type: 'MODERATION',
          title: 'Listing Published!',
          message: `Your listing "${updated.title}" is now active and live.`,
          linkUrl: `/properties/${updated.id}`,
        },
      });

      if (updated.status === 'AVAILABLE' && req.user.email) {
        const locationSummary = [
          updated.locality,
          updated.city,
          updated.state,
          updated.postalCode && updated.postalCode !== '000000' ? updated.postalCode : undefined,
        ]
          .filter(Boolean)
          .join(', ');
        void sendPropertyPublishedEmail({
          ownerEmail: req.user.email,
          ownerName: req.user.fullName,
          userId: req.user.id,
          propertyId: updated.id,
          title: updated.title,
          locationText: locationSummary || updated.address,
          monthlyRent: updated.monthlyRent.toString(),
          propertyType: updated.propertyType,
          statusLabel: 'ACTIVE & LIVE',
        }).catch((emailErr) => {
          console.error('[PropertyPublishEmailError]', emailErr?.message || emailErr);
        });
      }
    }

    await createAuditLog({
      req,
      action: isDraft ? 'PROPERTY_DRAFT_UPDATED' : 'PROPERTY_UPDATED',
      entityType: 'PROPERTY',
      entityId: id,
      details: updateFields,
    });

    res.status(200).json({
      success: true,
      message:
        isDraft
          ? 'Draft updated successfully.'
          : publishingFromDraft
          ? 'Listing published successfully! It is now live on Explore Rentals.'
          : 'Property updated successfully',
      data: { property: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProperty = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const property = await prisma.property.findUnique({ where: { id } });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found' });
      return;
    }

    if (property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to delete this property.',
      });
      return;
    }

    await prisma.property.delete({ where: { id } });

    await createAuditLog({
      req,
      action: 'PROPERTY_DELETED',
      entityType: 'PROPERTY',
      entityId: id,
      details: { title: property.title },
    });

    res.status(200).json({
      success: true,
      message: 'Property deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const getOwnerProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const properties = await prisma.property.findMany({
      where: { ownerId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        images: {
          orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }],
          take: 1,
        },
        _count: {
          select: {
            inquiries: true,
            visitRequests: true,
            favorites: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: { properties },
    });
  } catch (error) {
    next(error);
  }
};

export const uploadImagesHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, message: 'No images uploaded' });
      return;
    }

    const uploadPromises = files.map((file) =>
      uploadPropertyImage(file.path, file.originalname)
    );

    const results = await Promise.all(uploadPromises);

    res.status(200).json({
      success: true,
      data: {
        images: results,
      },
    });
  } catch (error) {
    if (error instanceof PersistentStorageError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};

export const updatePropertyStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { status: inputStatus, rejectionReason } = updatePropertyStatusSchema.parse(req.body);

    const property = await prisma.property.findUnique({ where: { id } });
    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    if (property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to update this property status.',
      });
      return;
    }

    let dbStatus: 'DRAFT' | 'AVAILABLE' | 'RENTED' | 'PAUSED' = 'AVAILABLE';
    if (inputStatus === 'PAUSED' || (inputStatus as any) === 'INACTIVE') {
      dbStatus = 'PAUSED';
    } else if (inputStatus === 'RENTED') {
      dbStatus = 'RENTED';
    } else if (inputStatus === 'DRAFT') {
      dbStatus = 'DRAFT';
    } else {
      dbStatus = 'AVAILABLE';
    }

    const updated = await prisma.property.update({
      where: { id },
      data: {
        status: dbStatus,
        ...(property.status === 'DRAFT' && dbStatus === 'AVAILABLE'
          ? { moderationStatus: 'APPROVED' }
          : {}),
        ...(rejectionReason !== undefined ? { rejectionReason } : {}),
      },
    });

    if (property.status === 'DRAFT' && dbStatus === 'AVAILABLE' && req.user.email) {
      const locationSummary = [
        updated.locality,
        updated.city,
        updated.state,
        updated.postalCode && updated.postalCode !== '000000' ? updated.postalCode : undefined,
      ]
        .filter(Boolean)
        .join(', ');
      void sendPropertyPublishedEmail({
        ownerEmail: req.user.email,
        ownerName: req.user.fullName,
        userId: req.user.id,
        propertyId: updated.id,
        title: updated.title,
        locationText: locationSummary || updated.address,
        monthlyRent: updated.monthlyRent.toString(),
        propertyType: updated.propertyType,
        statusLabel: 'ACTIVE & LIVE',
      }).catch((err) => {
        console.error('[PropertyStatusPublishEmailError]', err?.message || err);
      });
    }

    await createAuditLog({
      req,
      action: 'PROPERTY_STATUS_UPDATED',
      entityType: 'PROPERTY',
      entityId: id,
      details: { previousStatus: property.status, newStatus: dbStatus },
    });

    res.status(200).json({
      success: true,
      message: `Property status updated to ${dbStatus}.`,
      data: { property: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const uploadEnergyBillHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, message: 'No energy bill document uploaded.' });
      return;
    }

    const result = await uploadEnergyBillDocument(file.path, file.originalname);

    res.status(200).json({
      success: true,
      message: 'Energy bill uploaded successfully.',
      data: {
        energyBillUrl: result.url,
      },
    });
  } catch (error) {
    if (error instanceof PersistentStorageError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
};

export const getEnergyBillHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const property = await prisma.property.findUnique({
      where: { id },
      select: { id: true, ownerId: true, energyBillUrl: true },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    // IDOR protection: Strictly accessible only to property owner or admin
    if (property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Private property verification documents are strictly accessible only to the property owner and administrators.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        energyBillUrl: property.energyBillUrl,
      },
    });
  } catch (error) {
    next(error);
  }
};
