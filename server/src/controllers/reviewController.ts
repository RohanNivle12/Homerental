import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { uploadReviewImage } from '../config/cloudinary';
import { createAuditLog } from '../utils/auditLogger';
import {
  createReviewSchema,
  updateReviewSchema,
  reviewReplySchema,
  reviewReportSchema,
} from '../validators/reviewFeedbackValidators';

function formatReviewerName(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return 'Verified User';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
  return `${parts[0]} ${lastInitial}.`;
}

function parsePhotoUrls(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function determineVerificationStatus(
  userId: string,
  propertyId: string
): Promise<{ isVerifiedTenant: boolean; verifiedVia: string | null }> {
  const completedVisit = await prisma.visitRequest.findFirst({
    where: { propertyId, tenantId: userId, status: 'COMPLETED' },
    select: { id: true },
  });
  if (completedVisit) {
    return { isVerifiedTenant: true, verifiedVia: 'COMPLETED_VISIT' };
  }

  const acceptedVisit = await prisma.visitRequest.findFirst({
    where: { propertyId, tenantId: userId, status: 'ACCEPTED' },
    select: { id: true },
  });
  if (acceptedVisit) {
    return { isVerifiedTenant: true, verifiedVia: 'CONFIRMED_VISIT' };
  }

  return { isVerifiedTenant: false, verifiedVia: null };
}

export async function computePropertyReviewStats(propertyId: string) {
  const [agg, grouped, verifiedCount] = await Promise.all([
    prisma.propertyReview.aggregate({
      where: { propertyId, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] } },
      _count: { id: true },
      _avg: {
        overallRating: true,
        conditionRating: true,
        locationRating: true,
        cleanlinessRating: true,
        communicationRating: true,
        valueRating: true,
      },
    }),
    prisma.propertyReview.groupBy({
      by: ['overallRating'],
      where: { propertyId, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] } },
      _count: { overallRating: true },
    }),
    prisma.propertyReview.count({
      where: { propertyId, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] }, isVerifiedTenant: true },
    }),
  ]);

  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const row of grouped) {
    if (row.overallRating >= 1 && row.overallRating <= 5) {
      distribution[row.overallRating] = row._count.overallRating;
    }
  }

  const totalReviews = agg._count.id;
  const round1 = (val: number | null) => (val !== null ? Number(val.toFixed(1)) : 0);

  return {
    totalReviews,
    averageRating: round1(agg._avg.overallRating),
    verifiedCount,
    distribution,
    categoryAverages: {
      condition: round1(agg._avg.conditionRating),
      location: round1(agg._avg.locationRating),
      cleanliness: round1(agg._avg.cleanlinessRating),
      communication: round1(agg._avg.communicationRating),
      value: round1(agg._avg.valueRating),
    },
  };
}

export const uploadReviewPhotosHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, message: 'Please attach at least one image (JPEG, PNG, or WebP).' });
      return;
    }

    const uploaded = await Promise.all(
      files.map((file) => uploadReviewImage(file.path, file.originalname))
    );

    res.status(200).json({
      success: true,
      data: { photos: uploaded },
    });
  } catch (error) {
    next(error);
  }
};

export const getPropertyReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { propertyId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 10));
    const sort = (req.query.sort as string) || 'recent';

    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    let orderBy: any[] = [{ createdAt: 'desc' }];
    if (sort === 'highest') orderBy = [{ overallRating: 'desc' }, { createdAt: 'desc' }];
    else if (sort === 'lowest') orderBy = [{ overallRating: 'asc' }, { createdAt: 'desc' }];
    else if (sort === 'helpful') orderBy = [{ helpfulCount: 'desc' }, { isVerifiedTenant: 'desc' }, { createdAt: 'desc' }];

    const where: any = { propertyId, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] } };

    const [total, rawReviews, stats] = await Promise.all([
      prisma.propertyReview.count({ where }),
      prisma.propertyReview.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, fullName: true, avatarUrl: true } },
          reply: {
            include: {
              owner: { select: { id: true, fullName: true } },
            },
          },
        },
      }),
      computePropertyReviewStats(propertyId),
    ]);

    let viewerReview: any = null;
    let viewerHelpfulIds = new Set<string>();
    let viewerVerification = { isVerifiedTenant: false, verifiedVia: null as string | null };

    if (req.user) {
      const [existingOwn, helpfulVotes, verif] = await Promise.all([
        prisma.propertyReview.findUnique({
          where: { propertyId_userId: { propertyId, userId: req.user.id } },
          include: {
            reply: { include: { owner: { select: { id: true, fullName: true } } } },
          },
        }),
        prisma.reviewHelpfulVote.findMany({
          where: { userId: req.user.id, reviewId: { in: rawReviews.map((r) => r.id) } },
          select: { reviewId: true },
        }),
        determineVerificationStatus(req.user.id, propertyId),
      ]);

      if (existingOwn) {
        viewerReview = {
          ...existingOwn,
          photoUrls: parsePhotoUrls(existingOwn.photoUrls),
          reviewerName: formatReviewerName(req.user.fullName),
          isOwnReview: true,
        };
      }
      viewerHelpfulIds = new Set(helpfulVotes.map((v) => v.reviewId));
      viewerVerification = verif;
    }

    const reviews = rawReviews.map((r) => ({
      id: r.id,
      propertyId: r.propertyId,
      overallRating: r.overallRating,
      conditionRating: r.conditionRating,
      locationRating: r.locationRating,
      cleanlinessRating: r.cleanlinessRating,
      communicationRating: r.communicationRating,
      valueRating: r.valueRating,
      comment: r.comment,
      photoUrls: parsePhotoUrls(r.photoUrls),
      isVerifiedTenant: r.isVerifiedTenant,
      verifiedVia: r.verifiedVia,
      helpfulCount: r.helpfulCount,
      viewerMarkedHelpful: viewerHelpfulIds.has(r.id),
      isOwnReview: req.user ? r.userId === req.user.id : false,
      reviewerName: formatReviewerName(r.user?.fullName),
      reviewerAvatarUrl: r.user?.avatarUrl || null,
      reply: r.reply
        ? {
            id: r.reply.id,
            replyText: r.reply.replyText,
            ownerName: r.reply.owner?.fullName || 'Property Owner',
            createdAt: r.reply.createdAt,
            updatedAt: r.reply.updatedAt,
          }
        : null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    const isOwnerOfProperty = Boolean(req.user && req.user.id === property.ownerId);

    res.status(200).json({
      success: true,
      data: {
        reviews,
        stats,
        viewerContext: {
          isAuthenticated: Boolean(req.user),
          isOwner: isOwnerOfProperty,
          hasReviewed: Boolean(viewerReview),
          canReview: Boolean(req.user && !isOwnerOfProperty && !viewerReview),
          isVerifiedTenant: viewerVerification.isVerifiedTenant,
          verifiedVia: viewerVerification.verifiedVia,
          existingReview: viewerReview,
        },
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createPropertyReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { propertyId } = req.params;
    const data = createReviewSchema.parse(req.body);

    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true, title: true, ownerId: true },
    });

    if (!property) {
      res.status(404).json({ success: false, message: 'Property not found.' });
      return;
    }

    // Prevent owners from reviewing their own property
    if (property.ownerId === req.user.id) {
      res.status(403).json({
        success: false,
        message: 'Property owners cannot submit reviews for their own listings.',
      });
      return;
    }

    // Prevent duplicate reviews
    const existing = await prisma.propertyReview.findUnique({
      where: { propertyId_userId: { propertyId, userId: req.user.id } },
    });
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'You have already reviewed this property. Please edit or delete your existing review.',
      });
      return;
    }

    const verification = await determineVerificationStatus(req.user.id, propertyId);

    const review = await prisma.propertyReview.create({
      data: {
        propertyId,
        userId: req.user.id,
        overallRating: data.overallRating,
        conditionRating: data.conditionRating,
        locationRating: data.locationRating,
        cleanlinessRating: data.cleanlinessRating,
        communicationRating: data.communicationRating,
        valueRating: data.valueRating,
        comment: data.comment,
        photoUrls: data.photoUrls.length > 0 ? JSON.stringify(data.photoUrls) : null,
        isVerifiedTenant: verification.isVerifiedTenant,
        verifiedVia: verification.verifiedVia,
        moderationStatus: 'PUBLISHED',
      },
      include: {
        user: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    // Notify property owner (avoid duplicate unread notification for same review)
    const linkUrl = `/dashboard/owner?tab=reviews`;
    const existingNotif = await prisma.notification.findFirst({
      where: {
        userId: property.ownerId,
        type: 'REVIEW',
        isRead: false,
        message: { contains: property.title },
      },
    });
    if (!existingNotif) {
      await prisma.notification.create({
        data: {
          userId: property.ownerId,
          type: 'REVIEW',
          title: `New ${data.overallRating}-Star Review Received`,
          message: `${formatReviewerName(req.user.fullName)} left a ${data.overallRating}/5 review on "${property.title}".`,
          linkUrl,
        },
      });
    }

    await createAuditLog({
      req,
      action: 'REVIEW_CREATED',
      entityType: 'PROPERTY_REVIEW',
      entityId: review.id,
      details: { propertyId, overallRating: data.overallRating, isVerifiedTenant: verification.isVerifiedTenant },
    });

    const stats = await computePropertyReviewStats(propertyId);

    res.status(201).json({
      success: true,
      message: 'Your review has been published successfully.',
      data: {
        review: {
          ...review,
          photoUrls: parsePhotoUrls(review.photoUrls),
          reviewerName: formatReviewerName(review.user?.fullName),
          isOwnReview: true,
        },
        stats,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 10));

    const where = { userId: req.user.id };

    const [total, raw] = await Promise.all([
      prisma.propertyReview.count({ where }),
      prisma.propertyReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          property: {
            select: {
              id: true,
              title: true,
              locality: true,
              city: true,
              propertyType: true,
              images: { where: { isPrimary: true }, take: 1, select: { url: true } },
            },
          },
          reply: {
            include: { owner: { select: { id: true, fullName: true } } },
          },
        },
      }),
    ]);

    const reviews = raw.map((r) => ({
      ...r,
      photoUrls: parsePhotoUrls(r.photoUrls),
      reply: r.reply
        ? {
            id: r.reply.id,
            replyText: r.reply.replyText,
            ownerName: r.reply.owner?.fullName || 'Property Owner',
            createdAt: r.reply.createdAt,
            updatedAt: r.reply.updatedAt,
          }
        : null,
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

export const updateReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { reviewId } = req.params;
    const data = updateReviewSchema.parse(req.body);

    const existing = await prisma.propertyReview.findUnique({
      where: { id: reviewId },
      include: { property: { select: { id: true, ownerId: true } } },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    // Strictly allow only the review author to edit; property owners cannot modify tenant reviews
    if (existing.userId !== req.user.id) {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Only the review author can edit this review.',
      });
      return;
    }

    const updated = await prisma.propertyReview.update({
      where: { id: reviewId },
      data: {
        ...(data.overallRating !== undefined ? { overallRating: data.overallRating } : {}),
        ...(data.conditionRating !== undefined ? { conditionRating: data.conditionRating } : {}),
        ...(data.locationRating !== undefined ? { locationRating: data.locationRating } : {}),
        ...(data.cleanlinessRating !== undefined ? { cleanlinessRating: data.cleanlinessRating } : {}),
        ...(data.communicationRating !== undefined ? { communicationRating: data.communicationRating } : {}),
        ...(data.valueRating !== undefined ? { valueRating: data.valueRating } : {}),
        ...(data.comment !== undefined ? { comment: data.comment } : {}),
        ...(data.photoUrls !== undefined
          ? { photoUrls: data.photoUrls.length > 0 ? JSON.stringify(data.photoUrls) : null }
          : {}),
      },
      include: {
        reply: { include: { owner: { select: { id: true, fullName: true } } } },
      },
    });

    await createAuditLog({
      req,
      action: 'REVIEW_UPDATED',
      entityType: 'PROPERTY_REVIEW',
      entityId: reviewId,
      details: { propertyId: existing.propertyId, overallRating: updated.overallRating },
    });

    const stats = await computePropertyReviewStats(existing.propertyId);

    res.status(200).json({
      success: true,
      message: 'Review updated successfully.',
      data: {
        review: {
          ...updated,
          photoUrls: parsePhotoUrls(updated.photoUrls),
          isOwnReview: true,
        },
        stats,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { reviewId } = req.params;
    const existing = await prisma.propertyReview.findUnique({ where: { id: reviewId } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    // Owners cannot delete tenant reviews; only the author or an ADMIN can delete
    if (existing.userId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Only the review author or an administrator can delete this review.',
      });
      return;
    }

    await prisma.propertyReview.delete({ where: { id: reviewId } });

    await createAuditLog({
      req,
      action: 'REVIEW_DELETED',
      entityType: 'PROPERTY_REVIEW',
      entityId: reviewId,
      details: { propertyId: existing.propertyId },
    });

    const stats = await computePropertyReviewStats(existing.propertyId);

    res.status(200).json({
      success: true,
      message: 'Review deleted successfully.',
      data: { stats },
    });
  } catch (error) {
    next(error);
  }
};

export const toggleHelpfulReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { reviewId } = req.params;
    const review = await prisma.propertyReview.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true, helpfulCount: true },
    });

    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    const userId = req.user.id;
    const result = await prisma.$transaction(async (tx) => {
      const existingVote = await tx.reviewHelpfulVote.findUnique({
        where: { reviewId_userId: { reviewId, userId } },
      });

      if (existingVote) {
        await tx.reviewHelpfulVote.delete({ where: { id: existingVote.id } });
        const updated = await tx.propertyReview.update({
          where: { id: reviewId },
          data: { helpfulCount: { decrement: 1 } },
          select: { helpfulCount: true },
        });
        return { markedHelpful: false, helpfulCount: Math.max(0, updated.helpfulCount) };
      }

      await tx.reviewHelpfulVote.create({ data: { reviewId, userId } });
      const updated = await tx.propertyReview.update({
        where: { id: reviewId },
        data: { helpfulCount: { increment: 1 } },
        select: { helpfulCount: true },
      });
      return { markedHelpful: true, helpfulCount: updated.helpfulCount };
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const replyToReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { reviewId } = req.params;
    const { replyText } = reviewReplySchema.parse(req.body);

    const review = await prisma.propertyReview.findUnique({
      where: { id: reviewId },
      include: {
        property: { select: { id: true, title: true, ownerId: true } },
        reply: true,
      },
    });

    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    if (review.property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Only the owner of this property can reply to its reviews.',
      });
      return;
    }

    const isNewReply = !review.reply;
    const reply = await prisma.reviewReply.upsert({
      where: { reviewId },
      create: {
        reviewId,
        ownerId: req.user.id,
        replyText,
      },
      update: {
        replyText,
      },
      include: { owner: { select: { id: true, fullName: true } } },
    });

    // Notify tenant when owner replies (deduped if unread notification already exists)
    if (isNewReply && review.userId !== req.user.id) {
      const linkUrl = `/properties/${review.propertyId}`;
      const existingNotif = await prisma.notification.findFirst({
        where: { userId: review.userId, type: 'REVIEW_REPLY', linkUrl, isRead: false },
      });
      if (!existingNotif) {
        await prisma.notification.create({
          data: {
            userId: review.userId,
            type: 'REVIEW_REPLY',
            title: 'Owner Replied to Your Review',
            message: `${req.user.fullName} replied to your review of "${review.property.title}".`,
            linkUrl,
          },
        });
      }
    }

    await createAuditLog({
      req,
      action: isNewReply ? 'REVIEW_REPLIED' : 'REVIEW_REPLY_UPDATED',
      entityType: 'REVIEW_REPLY',
      entityId: reply.id,
      details: { reviewId, propertyId: review.propertyId },
    });

    res.status(200).json({
      success: true,
      message: isNewReply ? 'Owner reply published.' : 'Owner reply updated.',
      data: {
        reply: {
          id: reply.id,
          replyText: reply.replyText,
          ownerName: reply.owner?.fullName || req.user.fullName,
          createdAt: reply.createdAt,
          updatedAt: reply.updatedAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getOwnerReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 10));
    const propertyId = req.query.propertyId as string | undefined;
    const sort = (req.query.sort as string) || 'recent';

    const ownerProperties = await prisma.property.findMany({
      where: { ownerId: req.user.id },
      select: { id: true, title: true, locality: true, city: true },
    });

    const ownerPropertyIds = ownerProperties.map((p) => p.id);
    if (ownerPropertyIds.length === 0) {
      res.status(200).json({
        success: true,
        data: {
          reviews: [],
          propertySummaries: [],
          pagination: { total: 0, page, limit, totalPages: 1 },
        },
      });
      return;
    }

    const targetPropertyIds =
      propertyId && ownerPropertyIds.includes(propertyId) ? [propertyId] : ownerPropertyIds;

    let orderBy: any[] = [{ createdAt: 'desc' }];
    if (sort === 'highest') orderBy = [{ overallRating: 'desc' }, { createdAt: 'desc' }];
    else if (sort === 'lowest') orderBy = [{ overallRating: 'asc' }, { createdAt: 'desc' }];

    const where: any = {
      propertyId: { in: targetPropertyIds },
      moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] },
    };

    const [total, rawReviews, perPropertyAgg] = await Promise.all([
      prisma.propertyReview.count({ where }),
      prisma.propertyReview.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          property: { select: { id: true, title: true, locality: true, city: true } },
          user: { select: { id: true, fullName: true, avatarUrl: true } },
          reply: { include: { owner: { select: { id: true, fullName: true } } } },
          reports: {
            where: { reporterId: req.user.id },
            select: { id: true, status: true, reason: true },
          },
        },
      }),
      prisma.propertyReview.groupBy({
        by: ['propertyId'],
        where: { propertyId: { in: ownerPropertyIds }, moderationStatus: { in: ['PUBLISHED', 'FLAGGED'] } },
        _count: { id: true },
        _avg: { overallRating: true },
      }),
    ]);

    const aggMap = new Map(
      perPropertyAgg.map((row) => [
        row.propertyId,
        {
          totalReviews: row._count.id,
          averageRating: row._avg.overallRating !== null ? Number(row._avg.overallRating.toFixed(1)) : 0,
        },
      ])
    );

    const propertySummaries = ownerProperties.map((p) => ({
      propertyId: p.id,
      title: p.title,
      locality: p.locality,
      city: p.city,
      totalReviews: aggMap.get(p.id)?.totalReviews || 0,
      averageRating: aggMap.get(p.id)?.averageRating || 0,
    }));

    const reviews = rawReviews.map((r) => ({
      id: r.id,
      propertyId: r.propertyId,
      property: r.property,
      overallRating: r.overallRating,
      conditionRating: r.conditionRating,
      locationRating: r.locationRating,
      cleanlinessRating: r.cleanlinessRating,
      communicationRating: r.communicationRating,
      valueRating: r.valueRating,
      comment: r.comment,
      photoUrls: parsePhotoUrls(r.photoUrls),
      isVerifiedTenant: r.isVerifiedTenant,
      verifiedVia: r.verifiedVia,
      helpfulCount: r.helpfulCount,
      moderationStatus: r.moderationStatus,
      reviewerName: formatReviewerName(r.user?.fullName),
      reply: r.reply
        ? {
            id: r.reply.id,
            replyText: r.reply.replyText,
            ownerName: r.reply.owner?.fullName || 'Property Owner',
            createdAt: r.reply.createdAt,
            updatedAt: r.reply.updatedAt,
          }
        : null,
      alreadyReportedByOwner: r.reports.length > 0,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    res.status(200).json({
      success: true,
      data: {
        reviews,
        propertySummaries,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const reportReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { reviewId } = req.params;
    const { reason, details } = reviewReportSchema.parse(req.body);

    const review = await prisma.propertyReview.findUnique({
      where: { id: reviewId },
      include: { property: { select: { id: true, title: true } } },
    });

    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }

    const existingReport = await prisma.reviewReport.findUnique({
      where: { reviewId_reporterId: { reviewId, reporterId: req.user.id } },
    });

    if (existingReport) {
      res.status(409).json({
        success: false,
        message: 'You have already reported this review. Our moderation team is reviewing it.',
      });
      return;
    }

    // Create report without hiding negative reviews automatically; admin decides after review
    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.reviewReport.create({
        data: {
          reviewId,
          reporterId: req.user!.id,
          reason,
          details: details || null,
          status: 'PENDING',
        },
      });

      if (review.moderationStatus === 'PUBLISHED') {
        await tx.propertyReview.update({
          where: { id: reviewId },
          data: { moderationStatus: 'FLAGGED' },
        });
      }

      return created;
    });

    // Notify Admins (deduped per review report)
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', accountStatus: 'ACTIVE' },
      select: { id: true },
    });
    const linkUrl = `/dashboard/admin?tab=reviews`;
    await Promise.all(
      admins.map(async (admin) => {
        const dup = await prisma.notification.findFirst({
          where: {
            userId: admin.id,
            type: 'REVIEW_REPORT',
            isRead: false,
            message: { contains: reviewId.slice(0, 8) },
          },
        });
        if (!dup) {
          await prisma.notification.create({
            data: {
              userId: admin.id,
              type: 'REVIEW_REPORT',
              title: 'Review Reported for Moderation',
              message: `A review (${reviewId.slice(0, 8)}) on "${review.property.title}" was flagged: ${reason}.`,
              linkUrl,
            },
          });
        }
      })
    );

    await createAuditLog({
      req,
      action: 'REVIEW_REPORTED',
      entityType: 'REVIEW_REPORT',
      entityId: report.id,
      details: { reviewId, propertyId: review.propertyId, reason },
    });

    res.status(201).json({
      success: true,
      message: 'Review reported to platform moderators.',
      data: { report },
    });
  } catch (error) {
    next(error);
  }
};
