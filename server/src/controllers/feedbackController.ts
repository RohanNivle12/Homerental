import { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/db';
import { uploadPrivateFeedbackAttachment } from '../config/cloudinary';
import { createAuditLog } from '../utils/auditLogger';
import { createFeedbackSchema } from '../validators/reviewFeedbackValidators';

export const uploadFeedbackAttachmentsHandler = async (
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
      res.status(400).json({ success: false, message: 'No attachment file uploaded.' });
      return;
    }

    const uploaded = await Promise.all(
      files.map(async (file) => {
        const result = await uploadPrivateFeedbackAttachment(file.path, file.originalname);
        return {
          url: result.url,
          publicId: result.publicId,
          mimeType: file.mimetype,
          originalName: file.originalname,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: { attachments: uploaded },
    });
  } catch (error) {
    next(error);
  }
};

export const createFeedback = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const data = createFeedbackSchema.parse(req.body);

    const feedback = await prisma.$transaction(async (tx) => {
      return tx.userFeedback.create({
        data: {
          userId: req.user!.id,
          category: data.category,
          subject: data.subject,
          description: data.description,
          contactPreference: data.contactPreference || null,
          status: 'NEW',
          attachments:
            data.attachments && data.attachments.length > 0
              ? {
                  create: data.attachments.map((att) => ({
                    url: att.url,
                    publicId: att.publicId || null,
                    mimeType: att.mimeType || null,
                    originalName: att.originalName || null,
                  })),
                }
              : undefined,
        },
        select: {
          id: true,
          userId: true,
          category: true,
          subject: true,
          description: true,
          contactPreference: true,
          status: true,
          adminReply: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          attachments: {
            select: {
              id: true,
              mimeType: true,
              originalName: true,
              createdAt: true,
            },
          },
        },
      });
    });

    // Notify admins when new feedback is submitted (deduped per feedback ID)
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', accountStatus: 'ACTIVE' },
      select: { id: true },
    });

    await Promise.all(
      admins.map(async (admin) => {
        const dup = await prisma.notification.findFirst({
          where: {
            userId: admin.id,
            type: 'FEEDBACK',
            isRead: false,
            message: { contains: feedback.id.slice(0, 8) },
          },
        });
        if (!dup) {
          await prisma.notification.create({
            data: {
              userId: admin.id,
              type: 'FEEDBACK',
              title: `New Feedback: ${feedback.category.replace(/_/g, ' ')}`,
              message: `[${feedback.id.slice(0, 8)}] "${feedback.subject}" submitted by ${req.user!.fullName}.`,
              linkUrl: `/dashboard/admin?tab=feedback`,
            },
          });
        }
      })
    );

    await createAuditLog({
      req,
      action: 'FEEDBACK_SUBMITTED',
      entityType: 'USER_FEEDBACK',
      entityId: feedback.id,
      details: { category: feedback.category, subject: feedback.subject },
    });

    res.status(201).json({
      success: true,
      message: 'Thank you! Your feedback has been saved and forwarded to our team.',
      data: { feedback },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyFeedback = async (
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
    const status = req.query.status as string | undefined;

    const where: any = { userId: req.user.id };
    if (status && status !== 'ALL') {
      where.status = status;
    }

    const [total, feedbacks] = await Promise.all([
      prisma.userFeedback.count({ where }),
      prisma.userFeedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        // Strictly omit internal adminNotes from non-admin users
        select: {
          id: true,
          category: true,
          subject: true,
          description: true,
          contactPreference: true,
          status: true,
          adminReply: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          attachments: {
            select: {
              id: true,
              mimeType: true,
              originalName: true,
              createdAt: true,
            },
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

export const getFeedbackAttachment = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { feedbackId, attachmentId } = req.params;
    const attachment = await prisma.feedbackAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        feedback: { select: { id: true, userId: true } },
      },
    });

    if (!attachment || attachment.feedbackId !== feedbackId) {
      res.status(404).json({ success: false, message: 'Feedback attachment not found.' });
      return;
    }

    if (attachment.feedback.userId !== req.user.id && req.user.role !== 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Private feedback attachments can only be viewed by the submitter or an administrator.',
      });
      return;
    }

    if (attachment.url.startsWith('private://feedback/') && attachment.publicId) {
      const safeName = path.basename(attachment.publicId);
      const filePath = path.join(__dirname, '../../uploads_private/feedback', safeName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'Attachment file not found on storage.' });
        return;
      }
      res.sendFile(filePath);
      return;
    }

    res.redirect(attachment.url);
  } catch (error) {
    next(error);
  }
};
