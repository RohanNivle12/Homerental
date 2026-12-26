import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { createAuditLog } from '../utils/auditLogger';
import {
  adminModerateReviewSchema,
  adminUpdateFeedbackSchema,
} from '../validators/reviewFeedbackValidators';
import {
  getEmailServiceDiagnostics,
  verifySmtpConnection,
  sendAdminTestEmail,
} from '../services/emailService';
import { getStorageDiagnostics } from '../config/cloudinary';

export const getAdminOverview = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [
      totalUsers,
      totalTenants,
      totalOwners,
      totalProperties,
      pendingProperties,
      reportedProperties,
      totalVisits,
      unverifiedLocations,
      flaggedReviewsCount,
      pendingFeedbackCount,
      statesCount,
      districtsCount,
      subdistrictsCount,
      villagesCount,
      localitiesCount,
      pincodesCount,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: 'TENANT' } }),
      prisma.user.count({ where: { role: 'OWNER' } }),
      prisma.property.count({ where: { status: 'AVAILABLE', moderationStatus: 'APPROVED' } }),
      prisma.property.count({ where: { moderationStatus: 'PENDING' } }),
      prisma.propertyReport.count({ where: { status: 'PENDING' } }),
      prisma.visitRequest.count(),
      prisma.unverifiedLocationEntry.count({ where: { status: 'UNVERIFIED' } }),
      prisma.propertyReview.count({ where: { moderationStatus: 'FLAGGED' } }),
      prisma.userFeedback.count({ where: { status: { in: ['NEW', 'UNDER_REVIEW', 'IN_PROGRESS'] } } }),
      prisma.state.count({ where: { isActive: true } }),
      prisma.district.count({ where: { isActive: true } }),
      prisma.subdistrict.count({ where: { isActive: true } }),
      prisma.village.count({ where: { isActive: true } }),
      prisma.locality.count({ where: { isActive: true } }),
      prisma.pincodeDirectory.count(),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          performedBy: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalTenants,
        totalOwners,
        totalProperties,
        pendingProperties,
        reportedProperties,
        totalVisits,
        unverifiedLocations,
        flaggedReviewsCount,
        pendingFeedbackCount,
        locationCounts: {
          states: statesCount,
          districts: districtsCount,
          subdistricts: subdistrictsCount,
          villages: villagesCount,
          localities: localitiesCount,
          pincodes: pincodesCount,
        },
        recentAuditLogs,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 15;
    const role = req.query.role as any;
    const status = req.query.status as any;
    const search = req.query.search as string;

    const where: any = {};
    if (role) where.role = role;
    if (status) where.accountStatus = status;
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }

    const skip = (page - 1) * limit;

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          accountStatus: true,
          createdAt: true,
          ownerVerification: {
            select: { status: true, documentType: true },
          },
          _count: {
            select: {
              properties: true,
              visitRequests: true,
            },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        users,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body;

    if (!['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION'].includes(accountStatus)) {
      res.status(400).json({ success: false, message: 'Invalid account status' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { accountStatus },
      select: { id: true, fullName: true, email: true, role: true, accountStatus: true },
    });

    await createAuditLog({
      req,
      action: `USER_STATUS_${accountStatus}`,
      entityType: 'USER',
      entityId: id,
      details: { accountStatus },
    });

    res.status(200).json({
      success: true,
      message: `User status updated to ${accountStatus}.`,
      data: { user: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminProperties = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 15;
    const moderationStatus = req.query.moderationStatus as any;

    const where: any = {};
    if (moderationStatus) where.moderationStatus = moderationStatus;

    const skip = (page - 1) * limit;

    const [total, properties] = await Promise.all([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          owner: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          images: {
            where: { isPrimary: true },
            take: 1,
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        properties,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updatePropertyModeration = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { moderationStatus, rejectionReason } = req.body;

    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(moderationStatus)) {
      res.status(400).json({ success: false, message: 'Invalid moderation status.' });
      return;
    }

    const property = await prisma.property.findUnique({
      where: { id },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    const updated = await prisma.property.update({
      where: { id },
      data: {
        moderationStatus,
        rejectionReason: moderationStatus === 'REJECTED' ? rejectionReason : null,
      },
    });

    // Notify landlord
    await prisma.notification.create({
      data: {
        userId: property.ownerId,
        type: 'MODERATION',
        title: moderationStatus === 'APPROVED' ? 'Property Listing Approved!' : 'Property Listing Rejected',
        message:
          moderationStatus === 'APPROVED'
            ? `Your listing "${property.title}" has been reviewed and approved by administrators.`
            : `Your listing "${property.title}" was rejected. Reason: ${rejectionReason || 'Does not meet guidelines.'}`,
        linkUrl: `/properties/${property.id}`,
      },
    });

    await createAuditLog({
      req,
      action: `PROPERTY_MODERATION_${moderationStatus}`,
      entityType: 'PROPERTY',
      entityId: id,
      details: { moderationStatus, rejectionReason },
    });

    res.status(200).json({
      success: true,
      message: `Property listing ${moderationStatus.toLowerCase()} successfully.`,
      data: { property: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminPropertyStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    let { status } = req.body;

    if (status === 'ACTIVE') status = 'AVAILABLE';
    if (status === 'INACTIVE') status = 'PAUSED';

    if (!['AVAILABLE', 'PAUSED', 'RENTED', 'DRAFT'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid property status.' });
      return;
    }

    const property = await prisma.property.findUnique({
      where: { id },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    const updateData: any = { status };
    if (status === 'AVAILABLE' && property.moderationStatus !== 'APPROVED') {
      updateData.moderationStatus = 'APPROVED';
    }

    const updated = await prisma.property.update({
      where: { id },
      data: updateData,
    });

    // Notify landlord
    await prisma.notification.create({
      data: {
        userId: property.ownerId,
        type: 'MODERATION',
        title: status === 'AVAILABLE' ? 'Property Listing Activated' : 'Property Listing Deactivated',
        message:
          status === 'AVAILABLE'
            ? `Your listing "${property.title}" has been activated by an administrator.`
            : `Your listing "${property.title}" has been deactivated / paused by an administrator.`,
        linkUrl: `/properties/${property.id}`,
      },
    });

    await createAuditLog({
      req,
      action: status === 'AVAILABLE' ? 'ADMIN_PROPERTY_ACTIVATED' : 'ADMIN_PROPERTY_DEACTIVATED',
      entityType: 'PROPERTY',
      entityId: id,
      details: { previousStatus: property.status, newStatus: status },
    });

    res.status(200).json({
      success: true,
      message: `Property status updated to ${status}.`,
      data: { property: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminReports = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const reports = await prisma.propertyReport.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        reporter: {
          select: { id: true, fullName: true, email: true },
        },
        property: {
          select: {
            id: true,
            title: true,
            locality: true,
            city: true,
            owner: {
              select: { id: true, fullName: true, email: true },
            },
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: { reports },
    });
  } catch (error) {
    next(error);
  }
};

export const updateReportStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, adminNotes, takeDownProperty } = req.body;

    if (!['RESOLVED', 'DISMISSED', 'PENDING'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid report status.' });
      return;
    }

    const report = await prisma.propertyReport.findUnique({
      where: { id },
    });

    if (!report) {
      res.status(404).json({ success: false, message: 'Report not found.' });
      return;
    }

    const updated = await prisma.propertyReport.update({
      where: { id },
      data: {
        status,
        adminNotes,
      },
    });

    // If admin chose to take down property due to fraudulent/inappropriate report
    if (takeDownProperty && report.propertyId) {
      await prisma.property.update({
        where: { id: report.propertyId },
        data: {
          status: 'PAUSED',
          moderationStatus: 'REJECTED',
          rejectionReason: `Suspended due to report: ${report.reason}`,
        },
      });
    }

    await createAuditLog({
      req,
      action: `REPORT_${status}`,
      entityType: 'PROPERTY_REPORT',
      entityId: id,
      details: { status, takeDownProperty },
    });

    res.status(200).json({
      success: true,
      message: `Report marked as ${status.toLowerCase()}.`,
      data: { report: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getOwnerVerifications = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const verifications = await prisma.ownerVerification.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: { verifications },
    });
  } catch (error) {
    next(error);
  }
};

export const updateOwnerVerification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, rejectionReason, adminNotes } = req.body;

    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid verification status.' });
      return;
    }

    const updated = await prisma.ownerVerification.update({
      where: { id },
      data: {
        status,
        rejectionReason: status === 'REJECTED' ? rejectionReason : null,
        adminNotes,
      },
      include: { user: true },
    });

    // Notify owner
    await prisma.notification.create({
      data: {
        userId: updated.userId,
        type: 'SYSTEM',
        title: status === 'APPROVED' ? 'Owner Profile Verified!' : 'Owner Verification Rejected',
        message:
          status === 'APPROVED'
            ? 'Congratulations! Your owner profile has been verified. You now display the Verified Landlord badge.'
            : `Your verification request was rejected: ${rejectionReason || 'Please review your document.'}`,
        linkUrl: `/dashboard/owner`,
      },
    });

    await createAuditLog({
      req,
      action: `OWNER_VERIFICATION_${status}`,
      entityType: 'OWNER_VERIFICATION',
      entityId: id,
      details: { status, rejectionReason },
    });

    res.status(200).json({
      success: true,
      message: `Owner verification ${status.toLowerCase()} successfully.`,
      data: { verification: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 20;
    const action = req.query.action as string;

    const where: any = {};
    if (action) where.action = { contains: action };

    const skip = (page - 1) * limit;

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          performedBy: {
            select: { id: true, fullName: true, email: true, role: true },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        logs,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getUnverifiedLocations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const status = (req.query.status as string) || 'UNVERIFIED';
    const level = req.query.level as string | undefined;
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 25;

    const where: any = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (level && level !== 'ALL') {
      where.level = level;
    }

    const [total, entries] = await Promise.all([
      prisma.unverifiedLocationEntry.count({ where }),
      prisma.unverifiedLocationEntry.findMany({
        where,
        include: {
          stateRel: { select: { id: true, name: true, lgdCode: true } },
          districtRel: { select: { id: true, name: true, lgdCode: true, region: true } },
          subdistrictRel: { select: { id: true, name: true, lgdCode: true } },
          villageRel: { select: { id: true, name: true, lgdCode: true } },
          reviewedBy: { select: { id: true, fullName: true, email: true } },
          property: {
            select: {
              id: true,
              title: true,
              city: true,
              state: true,
              postalCode: true,
              manualDistrictName: true,
              manualTalukaName: true,
              manualVillageName: true,
              manualTownName: true,
              manualLocalityName: true,
              locationVerificationStatus: true,
              owner: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
        orderBy: [{ status: 'asc' }, { submissionCount: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    // Suggest potential official location candidates under the same parent
    const enriched = await Promise.all(
      entries.map(async (entry) => {
        const searchKey = (entry.correctedName || entry.enteredName).slice(0, 4).trim();
        let candidates: Array<{ id: string; name: string; subtitle?: string }> = [];

        if (searchKey.length >= 2) {
          if (entry.level === 'DISTRICT' && entry.stateId) {
            const rows = await prisma.district.findMany({
              where: { stateId: entry.stateId, name: { contains: searchKey } },
              take: 5,
            });
            candidates = rows.map((r) => ({ id: r.id, name: r.name, subtitle: r.region || 'District' }));
          } else if (entry.level === 'TALUKA' && entry.districtId) {
            const rows = await prisma.subdistrict.findMany({
              where: { districtId: entry.districtId, name: { contains: searchKey } },
              take: 5,
            });
            candidates = rows.map((r) => ({ id: r.id, name: r.name, subtitle: 'Taluka' }));
          } else if ((entry.level === 'VILLAGE' || entry.level === 'TOWN') && entry.subdistrictId) {
            const rows = await prisma.village.findMany({
              where: { subdistrictId: entry.subdistrictId, name: { contains: searchKey } },
              take: 5,
            });
            candidates = rows.map((r) => ({ id: r.id, name: r.name, subtitle: r.isUrban ? 'Town' : 'Village' }));
          } else if (entry.level === 'LOCALITY' && entry.districtId) {
            const rows = await prisma.locality.findMany({
              where: { districtId: entry.districtId, name: { contains: searchKey } },
              take: 5,
            });
            candidates = rows.map((r) => ({ id: r.id, name: r.name, subtitle: r.pincode || 'Locality' }));
          }
        }

        return { ...entry, candidates };
      })
    );

    res.status(200).json({
      success: true,
      data: {
        entries: enriched,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const verifyManualLocation = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { action, correctedName, targetLocationId, parentDistrictId, parentSubdistrictId, adminNotes } =
      req.body as {
        action: 'APPROVE' | 'MATCH' | 'REJECT';
        correctedName?: string;
        targetLocationId?: string;
        parentDistrictId?: string;
        parentSubdistrictId?: string;
        adminNotes?: string;
      };

    if (!['APPROVE', 'MATCH', 'REJECT'].includes(action)) {
      res.status(400).json({
        success: false,
        message: 'Action must be APPROVE, MATCH, or REJECT.',
      });
      return;
    }

    const entry = await prisma.unverifiedLocationEntry.findUnique({ where: { id } });
    if (!entry) {
      res.status(404).json({ success: false, message: 'Manual location entry not found.' });
      return;
    }

    const finalName = (correctedName && correctedName.trim()) || entry.correctedName || entry.enteredName;
    const effectiveStateId = entry.stateId || null;
    const effectiveDistrictId = parentDistrictId || entry.districtId || null;
    const effectiveSubdistrictId = parentSubdistrictId || entry.subdistrictId || null;

    const manualFieldByLevel: Record<string, string> = {
      DISTRICT: 'manualDistrictName',
      TALUKA: 'manualTalukaName',
      VILLAGE: 'manualVillageName',
      TOWN: 'manualTownName',
      LOCALITY: 'manualLocalityName',
    };
    const propManualField = manualFieldByLevel[entry.level];

    // Match all properties carrying this unverified manual location under the same parent
    const matchingPropertyWhere: any = {
      OR: [
        ...(entry.propertyId ? [{ id: entry.propertyId }] : []),
        {
          [propManualField]: entry.enteredName,
          stateId: entry.stateId,
          districtId: entry.districtId,
          subdistrictId: entry.subdistrictId,
        },
      ],
    };

    const result = await prisma.$transaction(async (tx) => {
      let matchedLocationId: string | null = entry.matchedLocationId;
      let resolvedName = finalName;
      const propertyUpdateData: any = {};

      if (action === 'MATCH') {
        if (!targetLocationId || !targetLocationId.trim()) {
          throw Object.assign(new Error('Please select an existing official location to match against.'), {
            statusCode: 400,
          });
        }

        if (entry.level === 'DISTRICT') {
          const dist = await tx.district.findUnique({ where: { id: targetLocationId } });
          if (!dist) throw Object.assign(new Error('Selected official District not found.'), { statusCode: 404 });
          matchedLocationId = dist.id;
          resolvedName = dist.name;
          propertyUpdateData.districtId = dist.id;
          propertyUpdateData.stateId = dist.stateId;
          propertyUpdateData.city = dist.name;
        } else if (entry.level === 'TALUKA') {
          const sub = await tx.subdistrict.findUnique({
            where: { id: targetLocationId },
            include: { district: true },
          });
          if (!sub) throw Object.assign(new Error('Selected official Taluka/Subdistrict not found.'), { statusCode: 404 });
          matchedLocationId = sub.id;
          resolvedName = sub.name;
          propertyUpdateData.subdistrictId = sub.id;
          propertyUpdateData.districtId = sub.districtId;
          propertyUpdateData.stateId = sub.district.stateId;
        } else if (entry.level === 'VILLAGE' || entry.level === 'TOWN') {
          const vil = await tx.village.findUnique({
            where: { id: targetLocationId },
            include: { subdistrict: { include: { district: true } } },
          });
          if (!vil) throw Object.assign(new Error('Selected official Village/Town not found.'), { statusCode: 404 });
          matchedLocationId = vil.id;
          resolvedName = vil.name;
          propertyUpdateData.villageId = vil.id;
          propertyUpdateData.subdistrictId = vil.subdistrictId;
          propertyUpdateData.districtId = vil.subdistrict.districtId;
          propertyUpdateData.stateId = vil.subdistrict.district.stateId;
          propertyUpdateData.locality = vil.name;
        } else if (entry.level === 'LOCALITY') {
          const loc = await tx.locality.findUnique({
            where: { id: targetLocationId },
            include: { district: true },
          });
          if (!loc) throw Object.assign(new Error('Selected official Locality not found.'), { statusCode: 404 });
          matchedLocationId = loc.id;
          resolvedName = loc.name;
          propertyUpdateData.localityId = loc.id;
          propertyUpdateData.districtId = loc.districtId;
          propertyUpdateData.stateId = loc.district.stateId;
          if (loc.subdistrictId) propertyUpdateData.subdistrictId = loc.subdistrictId;
          propertyUpdateData.locality = loc.name;
        }

        propertyUpdateData.locationVerificationStatus = 'VERIFIED';
        propertyUpdateData[propManualField] = null;
      } else if (action === 'APPROVE') {
        if (entry.level === 'DISTRICT' && effectiveStateId) {
          const existing = await tx.district.findFirst({
            where: { stateId: effectiveStateId, name: finalName },
          });
          const dist =
            existing ||
            (await tx.district.create({
              data: {
                stateId: effectiveStateId,
                name: finalName,
                lgdCode: null,
                isActive: true,
              },
            }));
          matchedLocationId = dist.id;
          propertyUpdateData.districtId = dist.id;
          propertyUpdateData.stateId = dist.stateId;
          propertyUpdateData.city = dist.name;
        } else if (entry.level === 'TALUKA' && effectiveDistrictId) {
          const dist = await tx.district.findUnique({ where: { id: effectiveDistrictId } });
          if (!dist) throw Object.assign(new Error('Parent District not found.'), { statusCode: 400 });
          const existing = await tx.subdistrict.findFirst({
            where: { districtId: effectiveDistrictId, name: finalName },
          });
          const sub =
            existing ||
            (await tx.subdistrict.create({
              data: {
                districtId: effectiveDistrictId,
                name: finalName,
                lgdCode: null,
                isActive: true,
              },
            }));
          matchedLocationId = sub.id;
          propertyUpdateData.subdistrictId = sub.id;
          propertyUpdateData.districtId = dist.id;
          propertyUpdateData.stateId = dist.stateId;
        } else if ((entry.level === 'VILLAGE' || entry.level === 'TOWN') && effectiveSubdistrictId) {
          const sub = await tx.subdistrict.findUnique({
            where: { id: effectiveSubdistrictId },
            include: { district: true },
          });
          if (!sub) throw Object.assign(new Error('Parent Taluka/Subdistrict not found.'), { statusCode: 400 });
          const existing = await tx.village.findFirst({
            where: { subdistrictId: effectiveSubdistrictId, name: finalName },
          });
          const vil =
            existing ||
            (await tx.village.create({
              data: {
                subdistrictId: effectiveSubdistrictId,
                name: finalName,
                isUrban: entry.level === 'TOWN',
                lgdCode: null,
                isActive: true,
              },
            }));
          matchedLocationId = vil.id;
          propertyUpdateData.villageId = vil.id;
          propertyUpdateData.subdistrictId = sub.id;
          propertyUpdateData.districtId = sub.districtId;
          propertyUpdateData.stateId = sub.district.stateId;
          propertyUpdateData.locality = vil.name;
        } else if (entry.level === 'LOCALITY' && effectiveDistrictId) {
          const dist = await tx.district.findUnique({ where: { id: effectiveDistrictId } });
          if (!dist) throw Object.assign(new Error('Parent District not found.'), { statusCode: 400 });
          const existing = await tx.locality.findFirst({
            where: { districtId: effectiveDistrictId, name: finalName },
          });
          const loc =
            existing ||
            (await tx.locality.create({
              data: {
                districtId: effectiveDistrictId,
                subdistrictId: effectiveSubdistrictId,
                name: finalName,
                pincode: entry.pincode || null,
                isVerified: true,
                isActive: true,
              },
            }));
          matchedLocationId = loc.id;
          propertyUpdateData.localityId = loc.id;
          propertyUpdateData.districtId = dist.id;
          propertyUpdateData.stateId = dist.stateId;
          if (effectiveSubdistrictId) propertyUpdateData.subdistrictId = effectiveSubdistrictId;
          propertyUpdateData.locality = loc.name;
        } else {
          // Parent administrative ID missing (e.g., manual Village submitted without verified Taluka):
          // Approve cleaned spelling while marking verified on linked properties without inventing parent FKs
          propertyUpdateData[propManualField] = finalName;
        }

        propertyUpdateData.locationVerificationStatus = 'VERIFIED';
      } else if (action === 'REJECT') {
        propertyUpdateData.locationVerificationStatus = 'REJECTED';
        if (correctedName && correctedName.trim()) {
          propertyUpdateData[propManualField] = correctedName.trim();
        }
      }

      const updatedEntry = await tx.unverifiedLocationEntry.update({
        where: { id },
        data: {
          status: action === 'MATCH' ? 'MATCHED' : action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          correctedName: resolvedName,
          matchedLocationId,
          adminNotes: adminNotes?.trim() || null,
          reviewedById: req.user?.id || null,
          reviewedAt: new Date(),
        },
        include: {
          stateRel: { select: { id: true, name: true } },
          districtRel: { select: { id: true, name: true } },
          subdistrictRel: { select: { id: true, name: true } },
          villageRel: { select: { id: true, name: true } },
        },
      });

      const updatedPropertiesCount = await tx.property.updateMany({
        where: matchingPropertyWhere,
        data: propertyUpdateData,
      });

      return { updatedEntry, updatedPropertiesCount: updatedPropertiesCount.count };
    });

    await createAuditLog({
      req,
      action: `MANUAL_LOCATION_${action}`,
      entityType: 'UNVERIFIED_LOCATION',
      entityId: id,
      details: {
        level: entry.level,
        enteredName: entry.enteredName,
        resolvedName: result.updatedEntry.correctedName,
        matchedLocationId: result.updatedEntry.matchedLocationId,
        affectedProperties: result.updatedPropertiesCount,
        adminNotes: adminNotes || null,
      },
    });

    res.status(200).json({
      success: true,
      message: `Manual location ${action.toLowerCase()} completed successfully (${result.updatedPropertiesCount} property record(s) updated).`,
      data: {
        entry: result.updatedEntry,
        affectedProperties: result.updatedPropertiesCount,
      },
    });
  } catch (error: any) {
    if (error?.statusCode) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
};

export const getAdminReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
    const status = req.query.status as string | undefined;

    const where: any = {};
    if (status === 'REPORTED') {
      where.reports = { some: { status: 'PENDING' } };
    } else if (status && status !== 'ALL') {
      where.moderationStatus = status;
    }

    const [total, rawReviews] = await Promise.all([
      prisma.propertyReview.count({ where }),
      prisma.propertyReview.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          property: { select: { id: true, title: true, locality: true, city: true } },
          user: { select: { id: true, fullName: true, email: true } },
          reply: { include: { owner: { select: { id: true, fullName: true } } } },
          reports: {
            include: {
              reporter: { select: { id: true, fullName: true, email: true, role: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
    ]);

    const reviews = rawReviews.map((r) => ({
      ...r,
      photoUrls: (() => {
        if (!r.photoUrls) return [];
        try {
          const parsed = JSON.parse(r.photoUrls);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })(),
    }));

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const moderateAdminReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { moderationStatus, reportStatus, adminNotes } = adminModerateReviewSchema.parse(req.body);

    const existing = await prisma.propertyReview.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const review = await tx.propertyReview.update({
        where: { id },
        data: { moderationStatus },
      });

      if (reportStatus) {
        await tx.reviewReport.updateMany({
          where: { reviewId: id, status: 'PENDING' },
          data: {
            status: reportStatus,
            ...(adminNotes ? { adminNotes } : {}),
          },
        });
      }

      return review;
    });

    await createAuditLog({
      req,
      action: 'ADMIN_REVIEW_MODERATED',
      entityType: 'PROPERTY_REVIEW',
      entityId: id,
      details: {
        previousModerationStatus: existing.moderationStatus,
        newModerationStatus: moderationStatus,
        reportStatus: reportStatus || null,
        adminNotes: adminNotes || null,
      },
    });

    res.status(200).json({
      success: true,
      message: `Review moderation status updated to ${moderationStatus}.`,
      data: { review: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminFeedback = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
    const category = req.query.category as string | undefined;
    const status = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;

    const where: any = {};
    if (category && category !== 'ALL') where.category = category;
    if (status && status !== 'ALL') where.status = status;

    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { subject: { contains: term } },
        { id: { contains: term } },
        { description: { contains: term } },
      ];
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const [total, feedbacks] = await Promise.all([
      prisma.userFeedback.count({ where }),
      prisma.userFeedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, fullName: true, email: true, role: true } },
          attachments: {
            select: { id: true, mimeType: true, originalName: true, createdAt: true },
          },
          adminNotes: {
            include: { admin: { select: { id: true, fullName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        feedbacks,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminFeedbackById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const feedback = await prisma.userFeedback.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true } },
        attachments: {
          select: { id: true, mimeType: true, originalName: true, createdAt: true },
        },
        adminNotes: {
          include: { admin: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!feedback) {
      res.status(404).json({ success: false, message: 'Feedback record not found.' });
      return;
    }

    res.status(200).json({
      success: true,
      data: { feedback },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminFeedback = async (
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
    const data = adminUpdateFeedbackSchema.parse(req.body);

    const existing = await prisma.userFeedback.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Feedback record not found.' });
      return;
    }

    const statusChanged = Boolean(data.status && data.status !== existing.status);
    const replyAddedOrUpdated = Boolean(data.adminReply && data.adminReply !== existing.adminReply);

    let resolvedAtUpdate: Date | null | undefined = undefined;
    if (data.status) {
      if (data.status === 'RESOLVED' || data.status === 'REJECTED') {
        resolvedAtUpdate = existing.resolvedAt || new Date();
      } else {
        resolvedAtUpdate = null;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.internalNote) {
        await tx.feedbackAdminNote.create({
          data: {
            feedbackId: id,
            adminId: req.user!.id,
            note: data.internalNote,
          },
        });
      }

      return tx.userFeedback.update({
        where: { id },
        data: {
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.adminReply !== undefined ? { adminReply: data.adminReply } : {}),
          ...(resolvedAtUpdate !== undefined ? { resolvedAt: resolvedAtUpdate } : {}),
        },
        include: {
          user: { select: { id: true, fullName: true, email: true, role: true } },
          attachments: {
            select: { id: true, mimeType: true, originalName: true, createdAt: true },
          },
          adminNotes: {
            include: { admin: { select: { id: true, fullName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
    });

    // Notify submitter when status changes or an admin reply is posted
    if (statusChanged || replyAddedOrUpdated) {
      const nextStatusLabel = (data.status || existing.status).replace(/_/g, ' ');
      const title = statusChanged
        ? `Feedback Status Updated: ${nextStatusLabel}`
        : 'Response to Your Feedback';
      const dup = await prisma.notification.findFirst({
        where: {
          userId: existing.userId,
          type: 'FEEDBACK_UPDATE',
          title,
          isRead: false,
          message: { contains: existing.subject.slice(0, 30) },
        },
      });
      if (!dup) {
        await prisma.notification.create({
          data: {
            userId: existing.userId,
            type: 'FEEDBACK_UPDATE',
            title,
            message: `Your feedback "${existing.subject}" is now ${nextStatusLabel}.${
              data.adminReply ? ` Team note: ${data.adminReply}` : ''
            }`,
            linkUrl: `/account?tab=feedback`,
          },
        });
      }
    }

    await createAuditLog({
      req,
      action: 'ADMIN_FEEDBACK_UPDATED',
      entityType: 'USER_FEEDBACK',
      entityId: id,
      details: {
        previousStatus: existing.status,
        newStatus: updated.status,
        addedInternalNote: Boolean(data.internalNote),
        updatedReply: replyAddedOrUpdated,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Feedback updated successfully.',
      data: { feedback: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminLocationDirectory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const stateId = req.query.stateId ? String(req.query.stateId).trim() : undefined;
    const districtId = req.query.districtId ? String(req.query.districtId).trim() : undefined;
    const subdistrictId = req.query.subdistrictId ? String(req.query.subdistrictId).trim() : undefined;

    const [states, districts, subdistricts, villages] = await Promise.all([
      prisma.state.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { districts: true, properties: true } },
        },
      }),
      stateId
        ? prisma.district.findMany({
            where: { stateId },
            orderBy: { name: 'asc' },
            include: { _count: { select: { subdistricts: true, properties: true } } },
          })
        : Promise.resolve([]),
      districtId
        ? prisma.subdistrict.findMany({
            where: { districtId },
            orderBy: { name: 'asc' },
            include: { _count: { select: { villages: true, properties: true } } },
          })
        : Promise.resolve([]),
      subdistrictId
        ? prisma.village.findMany({
            where: { subdistrictId },
            orderBy: { name: 'asc' },
            include: { _count: { select: { properties: true } } },
          })
        : Promise.resolve([]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        states,
        districts,
        subdistricts,
        villages,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createAdminLocation = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { level, name, code, type, stateId, districtId, subdistrictId, isUrban, pincode, lgdCode } =
      req.body as {
        level: 'STATE' | 'DISTRICT' | 'TALUKA' | 'VILLAGE' | 'LOCALITY';
        name: string;
        code?: string;
        type?: 'STATE' | 'UT';
        stateId?: string;
        districtId?: string;
        subdistrictId?: string;
        isUrban?: boolean;
        pincode?: string;
        lgdCode?: string;
      };

    const trimmedName = name?.trim();
    if (!trimmedName) {
      res.status(400).json({ success: false, message: 'Location name is required.' });
      return;
    }

    let created: any;

    if (level === 'STATE') {
      const stateCode = (code || trimmedName.slice(0, 2)).trim().toUpperCase();
      const existing = await prisma.state.findFirst({
        where: { OR: [{ name: trimmedName }, { code: stateCode }] },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `State "${trimmedName}" (${stateCode}) already exists.` });
        return;
      }
      created = await prisma.state.create({
        data: {
          name: trimmedName,
          code: stateCode,
          type: type === 'UT' ? 'UT' : 'STATE',
          lgdCode: lgdCode?.trim() || null,
          isActive: true,
        },
      });
    } else if (level === 'DISTRICT') {
      if (!stateId) {
        res.status(400).json({ success: false, message: 'Parent State is required for District.' });
        return;
      }
      const existing = await prisma.district.findFirst({
        where: { stateId, name: trimmedName },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `District "${trimmedName}" already exists in this state.` });
        return;
      }
      created = await prisma.district.create({
        data: {
          stateId,
          name: trimmedName,
          lgdCode: lgdCode?.trim() || null,
          isActive: true,
        },
      });
    } else if (level === 'TALUKA') {
      if (!districtId) {
        res.status(400).json({ success: false, message: 'Parent District is required for Taluka/Subdistrict.' });
        return;
      }
      const existing = await prisma.subdistrict.findFirst({
        where: { districtId, name: trimmedName },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `Taluka "${trimmedName}" already exists in this district.` });
        return;
      }
      created = await prisma.subdistrict.create({
        data: {
          districtId,
          name: trimmedName,
          lgdCode: lgdCode?.trim() || null,
          isActive: true,
        },
      });
    } else if (level === 'VILLAGE') {
      if (!subdistrictId) {
        res.status(400).json({ success: false, message: 'Parent Taluka/Subdistrict is required for Town/Village.' });
        return;
      }
      const existing = await prisma.village.findFirst({
        where: { subdistrictId, name: trimmedName },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `Town/Village "${trimmedName}" already exists in this taluka.` });
        return;
      }
      created = await prisma.village.create({
        data: {
          subdistrictId,
          name: trimmedName,
          isUrban: Boolean(isUrban),
          lgdCode: lgdCode?.trim() || null,
          isActive: true,
        },
      });
    } else if (level === 'LOCALITY') {
      if (!districtId) {
        res.status(400).json({ success: false, message: 'Parent District is required for Locality.' });
        return;
      }
      const existing = await prisma.locality.findFirst({
        where: { districtId, name: trimmedName },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `Locality "${trimmedName}" already exists in this district.` });
        return;
      }
      created = await prisma.locality.create({
        data: {
          districtId,
          subdistrictId: subdistrictId || null,
          name: trimmedName,
          pincode: pincode?.trim() || null,
          isVerified: true,
          isActive: true,
        },
      });
    } else {
      res.status(400).json({ success: false, message: 'Invalid location level.' });
      return;
    }

    await createAuditLog({
      req,
      action: 'ADMIN_LOCATION_CREATED',
      entityType: level,
      entityId: created.id,
      details: { level, name: trimmedName, stateId, districtId, subdistrictId },
    });

    res.status(201).json({
      success: true,
      message: `${level} "${trimmedName}" added to location directory.`,
      data: { location: created },
    });
  } catch (error) {
    next(error);
  }
};

export const toggleAdminLocationStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const level = req.params.level.toUpperCase();
    const { id } = req.params;

    let updated: any;
    if (level === 'STATE') {
      const curr = await prisma.state.findUnique({ where: { id } });
      if (!curr) { res.status(404).json({ success: false, message: 'State not found.' }); return; }
      updated = await prisma.state.update({ where: { id }, data: { isActive: !curr.isActive } });
    } else if (level === 'DISTRICT') {
      const curr = await prisma.district.findUnique({ where: { id } });
      if (!curr) { res.status(404).json({ success: false, message: 'District not found.' }); return; }
      updated = await prisma.district.update({ where: { id }, data: { isActive: !curr.isActive } });
    } else if (level === 'SUBDISTRICT' || level === 'TALUKA') {
      const curr = await prisma.subdistrict.findUnique({ where: { id } });
      if (!curr) { res.status(404).json({ success: false, message: 'Subdistrict not found.' }); return; }
      updated = await prisma.subdistrict.update({ where: { id }, data: { isActive: !curr.isActive } });
    } else if (level === 'VILLAGE') {
      const curr = await prisma.village.findUnique({ where: { id } });
      if (!curr) { res.status(404).json({ success: false, message: 'Village not found.' }); return; }
      updated = await prisma.village.update({ where: { id }, data: { isActive: !curr.isActive } });
    } else if (level === 'LOCALITY') {
      const curr = await prisma.locality.findUnique({ where: { id } });
      if (!curr) { res.status(404).json({ success: false, message: 'Locality not found.' }); return; }
      updated = await prisma.locality.update({ where: { id }, data: { isActive: !curr.isActive } });
    } else {
      res.status(400).json({ success: false, message: 'Invalid location level.' });
      return;
    }

    await createAuditLog({
      req,
      action: 'ADMIN_LOCATION_STATUS_TOGGLED',
      entityType: level,
      entityId: id,
      details: { isActive: updated.isActive, name: updated.name },
    });

    res.status(200).json({
      success: true,
      message: `${updated.name} is now ${updated.isActive ? 'active' : 'inactive'}.`,
      data: { location: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const getEmailDiagnosticsHandler = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [smtpVerification, emailDiag, storageDiag, recentEmailLogs] = await Promise.all([
      verifySmtpConnection(),
      Promise.resolve(getEmailServiceDiagnostics()),
      Promise.resolve(getStorageDiagnostics()),
      prisma.emailLog.findMany({
        take: 20,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          recipientEmail: true,
          templateKey: true,
          subject: true,
          status: true,
          errorMessage: true,
          sentAt: true,
          createdAt: true,
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        smtp: {
          ...emailDiag,
          verified: smtpVerification.verified,
          statusMessage: smtpVerification.message,
        },
        storage: storageDiag,
        recentEmailLogs,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const sendTestEmailHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const targetEmail = (
      (req.body?.to as string | undefined) ||
      process.env.ADMIN_EMAIL ||
      req.user?.email ||
      ''
    ).trim();

    if (!targetEmail || !targetEmail.includes('@')) {
      res.status(400).json({
        success: false,
        message: 'A valid recipient email address is required.',
      });
      return;
    }

    const result = await sendAdminTestEmail(targetEmail);
    if (!result.sent) {
      res.status(502).json({
        success: false,
        message: result.error || 'Failed to send diagnostic email.',
        data: { result },
      });
      return;
    }

    await createAuditLog({
      req,
      action: 'ADMIN_SMTP_TEST_SENT',
      entityType: 'EMAIL',
      entityId: result.logId,
      details: { to: targetEmail, messageId: result.messageId },
    });

    res.status(200).json({
      success: true,
      message: `Diagnostic email sent successfully to ${targetEmail}.`,
      data: { result },
    });
  } catch (error) {
    next(error);
  }
};
