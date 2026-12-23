import bcrypt from 'bcryptjs';
import { prisma } from '../config/db';

export interface AdminBootstrapResult {
  action: 'created' | 'updated' | 'skipped';
  email: string;
  userId?: string;
}

/**
 * Safely creates or verifies the production Administrator account using
 * environment variables (ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD) without
 * duplicating accounts or wiping existing database records.
 */
export async function ensureAdminAccount(options?: {
  requirePassword?: boolean;
}): Promise<AdminBootstrapResult> {
  const email = (process.env.ADMIN_EMAIL || 'admin@homefinder.com').trim().toLowerCase();
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();

  if (!initialPassword) {
    if (options?.requirePassword) {
      throw new Error(
        'ADMIN_INITIAL_PASSWORD environment variable is required to seed or reset the Admin account.'
      );
    }
    return { action: 'skipped', email };
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(initialPassword, salt);

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, accountStatus: true },
  });

  if (existing) {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        passwordHash,
      },
      select: { id: true, email: true },
    });
    console.log(`[AdminBootstrap] Verified/updated existing ADMIN account (${updated.email}).`);
    return { action: 'updated', email: updated.email, userId: updated.id };
  }

  const created = await prisma.user.create({
    data: {
      fullName: 'System Administrator',
      email,
      passwordHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    },
    select: { id: true, email: true },
  });

  console.log(`[AdminBootstrap] Created initial ADMIN account (${created.email}).`);
  return { action: 'created', email: created.email, userId: created.id };
}
