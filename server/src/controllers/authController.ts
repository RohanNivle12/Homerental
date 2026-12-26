import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../config/db';
import { signToken, setAuthCookie, clearAuthCookie } from '../utils/jwt';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
} from '../validators/authValidators';
import { createAuditLog } from '../utils/auditLogger';
import {
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
} from '../services/emailService';

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validatedData = registerSchema.parse(req.body);

    // Explicit security check: Never allow ADMIN role through public registration
    if ((validatedData.role as string) === 'ADMIN') {
      res.status(403).json({
        success: false,
        message: 'Administrator registration is not permitted through public portal.',
      });
      return;
    }

    // Check existing email
    const existingUser = await prisma.user.findUnique({
      where: { email: validatedData.email.toLowerCase() },
    });

    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'An account with this email address already exists.',
      });
      return;
    }

    // Check existing phone if provided
    if (validatedData.phone) {
      const existingPhone = await prisma.user.findUnique({
        where: { phone: validatedData.phone },
      });
      if (existingPhone) {
        res.status(409).json({
          success: false,
          message: 'An account with this phone number already exists.',
        });
        return;
      }
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(validatedData.password, salt);

    // Create user
    const user = await prisma.user.create({
      data: {
        fullName: validatedData.fullName.trim(),
        email: validatedData.email.toLowerCase().trim(),
        phone: validatedData.phone ? validatedData.phone.trim() : null,
        passwordHash,
        role: validatedData.role,
        accountStatus: 'ACTIVE',
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        avatarUrl: true,
        tokenVersion: true,
        createdAt: true,
      },
    });

    // Create initial welcome notification
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: 'SYSTEM',
        title: 'Welcome to HomeFinder!',
        message: `Welcome ${user.fullName}! Explore verified homes and connect directly with ${user.role === 'TENANT' ? 'landlords' : 'tenants'}.`,
        linkUrl: user.role === 'TENANT' ? '/search' : '/dashboard/owner/create-listing',
      },
    });

    // Generate JWT and set secure cookie
    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      tokenVersion: user.tokenVersion,
    });
    setAuthCookie(res, token);

    await createAuditLog({
      performedById: user.id,
      action: 'USER_REGISTERED',
      entityType: 'USER',
      entityId: user.id,
      details: { role: user.role, email: user.email },
      req,
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: {
        user,
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const validatedData = loginSchema.parse(req.body);
    const identifier = validatedData.emailOrPhone.trim();

    // Find by email or phone
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          { phone: identifier },
        ],
      },
    });

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.',
      });
      return;
    }

    if (user.accountStatus === 'SUSPENDED') {
      res.status(403).json({
        success: false,
        message: 'This account has been suspended. Please contact support.',
      });
      return;
    }

    const isMatch = await bcrypt.compare(validatedData.password, user.passwordHash);
    if (!isMatch) {
      res.status(401).json({
        success: false,
        message: 'Invalid email/phone or password.',
      });
      return;
    }

    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      tokenVersion: user.tokenVersion,
    });
    setAuthCookie(res, token);

    const safeUser = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    };

    await createAuditLog({
      performedById: user.id,
      action: 'USER_LOGIN',
      entityType: 'USER',
      entityId: user.id,
      details: { email: user.email },
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      data: {
        user: safeUser,
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (req.user) {
      await createAuditLog({
        performedById: req.user.id,
        action: 'USER_LOGOUT',
        entityType: 'USER',
        entityId: req.user.id,
        req,
      });
    }
    clearAuthCookie(res);
    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Not authenticated',
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        avatarUrl: true,
        createdAt: true,
        ownerVerification: {
          select: {
            status: true,
            documentType: true,
          },
        },
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: 'User not found',
      });
      return;
    }

    // Get unread notification count
    const unreadNotifications = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });

    // Get favorite property IDs
    const favorites = await prisma.favorite.findMany({
      where: { userId: user.id },
      select: { propertyId: true },
    });

    res.status(200).json({
      success: true,
      data: {
        user,
        unreadNotifications,
        favoritePropertyIds: favorites.map((f) => f.propertyId),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always respond with success message for security to prevent user enumeration
    if (!user) {
      res.status(200).json({
        success: true,
        message: 'If an account exists with this email, a password reset link has been dispatched.',
      });
      return;
    }

    // Generate secure single-use reset token (stored hashed)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    const frontendBase = (process.env.FRONTEND_URL || '')
      .split(',')[0]
      .trim()
      .replace(/\/$/, '') ||
      (process.env.NODE_ENV === 'production'
        ? 'https://homerental-8s7o.vercel.app'
        : 'http://localhost:5173');
    const resetUrl = `${frontendBase}/reset-password?token=${rawToken}`;

    if (process.env.NODE_ENV === 'development') {
      console.log(`[PASSWORD RESET DEV LINK]: ${resetUrl}`);
    }

    await sendPasswordResetEmail({
      userId: user.id,
      email: user.email,
      userName: user.fullName,
      resetUrl,
      expiryMinutes: 60,
    });

    res.status(200).json({
      success: true,
      message: 'If an account exists with this email, a password reset link has been dispatched.',
      // In development only, include reset link for local testing when SMTP is unconfigured
      ...(process.env.NODE_ENV === 'development' ? { devResetUrl: resetUrl } : {}),
    });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { token, password } = resetPasswordSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
      },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
      res.status(400).json({
        success: false,
        message: 'Password reset link is invalid or has expired.',
      });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
        },
      }),
      prisma.passwordResetToken.updateMany({
        where: { userId: resetRecord.userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);

    void sendPasswordChangedEmail({
      userId: resetRecord.user.id,
      email: resetRecord.user.email,
      userName: resetRecord.user.fullName,
    }).catch((err) => {
      console.error('[PasswordChangedEmailError]', err?.message || err);
    });

    res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You may now sign in.',
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, role: true, email: true, fullName: true, tokenVersion: true },
    });

    const freshToken = signToken({
      userId: updatedUser.id,
      role: updatedUser.role,
      email: updatedUser.email,
      tokenVersion: updatedUser.tokenVersion,
    });
    setAuthCookie(res, freshToken);

    void sendPasswordChangedEmail({
      userId: updatedUser.id,
      email: updatedUser.email,
      userName: updatedUser.fullName,
    }).catch((err) => {
      console.error('[PasswordChangedEmailError]', err?.message || err);
    });

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
      data: { token: freshToken },
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const { fullName, phone, avatarUrl } = updateProfileSchema.parse(req.body);

    const updatedUser = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(phone !== undefined ? { phone: phone ? phone.trim() : null } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl ? avatarUrl.trim() : null } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        avatarUrl: true,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: { user: updatedUser },
    });
  } catch (error) {
    next(error);
  }
};
