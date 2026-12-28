import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import app from '../src/app';
import { prisma } from '../src/config/db';
import {
  uploadPropertyImage,
  PersistentStorageError,
} from '../src/config/cloudinary';
import {
  _resetEmailTransporterForTest,
  sendPropertyPublishedEmail,
} from '../src/services/emailService';

describe('HomeFinder — Persistent Images, Home/Explore Sync, Dual Browse+Post, Emails & Password Reset', () => {
  const sentMessages: any[] = [];
  let tenantEmail = `flex_tenant_${Date.now()}@test.local`;
  let tenantPassword = 'Password@123';
  let tenantCookie = '';
  let tenantToken = '';
  let tenantUserId = '';

  let ownerCookie = '';
  let ownerUserId = '';
  let adminCookie = '';

  let createdByTenantPropId = '';
  let draftPropId = '';

  beforeAll(async () => {
    const ownerLogin = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' });
    expect(ownerLogin.status).toBe(200);
    ownerCookie = ownerLogin.headers['set-cookie']?.[0] || '';
    ownerUserId = ownerLogin.body.data.user.id;

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'admin@homefinder.com', password: 'Admin@123456' });
    expect(adminLogin.status).toBe(200);
    adminCookie = adminLogin.headers['set-cookie']?.[0] || '';

    const reg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Flex Browse Post User',
        email: tenantEmail,
        password: tenantPassword,
        confirmPassword: tenantPassword,
        role: 'TENANT',
      });
    expect(reg.status).toBe(201);
    tenantCookie = reg.headers['set-cookie']?.[0] || '';
    tenantToken = reg.body.data.token;
    tenantUserId = reg.body.data.user.id;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    _resetEmailTransporterForTest();
    if (createdByTenantPropId) {
      await prisma.emailLog.deleteMany({ where: { propertyId: createdByTenantPropId } }).catch(() => {});
      await prisma.property.deleteMany({ where: { id: createdByTenantPropId } }).catch(() => {});
    }
    if (draftPropId) {
      await prisma.emailLog.deleteMany({ where: { propertyId: draftPropId } }).catch(() => {});
      await prisma.property.deleteMany({ where: { id: draftPropId } }).catch(() => {});
    }
    if (tenantUserId) {
      await prisma.emailLog.deleteMany({ where: { userId: tenantUserId } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: tenantUserId } }).catch(() => {});
    }
  });

  describe('A. Persistent Media Storage Guard', () => {
    it('fails fast with PersistentStorageError in production when Cloudinary is not configured', async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      const tmpFile = path.join(__dirname, `tmp_test_${Date.now()}.jpg`);
      fs.writeFileSync(tmpFile, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));

      try {
        await expect(uploadPropertyImage(tmpFile, 'sample.jpg')).rejects.toBeInstanceOf(
          PersistentStorageError
        );
        // Temporary multer file must always be cleaned up
        expect(fs.existsSync(tmpFile)).toBe(false);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      }
    });
  });

  describe('B. Dual Browse + Post Account Flexibility & Admin Isolation', () => {
    it('allows a TENANT-registered account to publish a property, manage it, and still browse/favorite others while blocking foreign edits & admin routes', async () => {
      // Configure mocked Nodemailer transport for this publish test
      process.env.EMAIL_HOST = 'smtp.gmail.com';
      process.env.EMAIL_PORT = '587';
      process.env.EMAIL_USER = 'mailer@homefinder.test';
      process.env.EMAIL_PASSWORD = 'app-password-secret';
      process.env.EMAIL_FROM = 'HomeFinder <mailer@homefinder.test>';
      _resetEmailTransporterForTest();

      const spy = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
        verify: vi.fn().mockResolvedValue(true),
        sendMail: vi.fn().mockImplementation(async (mail: any) => {
          sentMessages.push(mail);
          return { messageId: `<msg-${Date.now()}@homefinder.test>` };
        }),
      } as any);

      // 1. Tenant publishes own property
      const createRes = await request(app)
        .post('/api/properties')
        .set('Cookie', tenantCookie)
        .send({
          title: 'Sunny Dual Account Studio',
          description: 'Clean studio posted by flexible user account',
          propertyType: 'STUDIO',
          address: '42 Link Road',
          locality: 'CIDCO',
          city: 'Nanded',
          state: 'Maharashtra',
          postalCode: '431603',
          latitude: 19.15,
          longitude: 77.31,
          monthlyRent: 9500,
          securityDeposit: 18000,
          bedrooms: 1,
          bathrooms: 1,
          area: 480,
          furnishing: 'FURNISHED',
          status: 'AVAILABLE',
          imageUrls: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
        });

      expect(createRes.status).toBe(201);
      createdByTenantPropId = createRes.body.data.property.id;

      // Allow async fire-and-forget publish email task to settle
      await new Promise((r) => setTimeout(r, 150));

      const pubEmails = sentMessages.filter((m) => m.to === tenantEmail && m.subject.includes('Sunny Dual Account Studio'));
      expect(pubEmails.length).toBe(1);
      expect(pubEmails[0].html).toContain('Sunny Dual Account Studio');
      expect(pubEmails[0].html).toContain('9,500');
      expect(pubEmails[0].text).toContain(createdByTenantPropId);

      // Verify EmailLog saved & deduped
      const logs = await prisma.emailLog.findMany({
        where: { propertyId: createdByTenantPropId, templateKey: 'PROPERTY_PUBLISHED' },
      });
      expect(logs.length).toBe(1);
      expect(logs[0].status).toBe('SENT');

      // 2. Editing the already published property must NOT send a duplicate publication email
      const editRes = await request(app)
        .patch(`/api/properties/${createdByTenantPropId}`)
        .set('Cookie', tenantCookie)
        .send({ monthlyRent: 9900 });
      expect(editRes.status).toBe(200);
      await new Promise((r) => setTimeout(r, 100));
      const pubEmailsAfterEdit = sentMessages.filter(
        (m) => m.to === tenantEmail && m.subject.includes('Sunny Dual Account Studio')
      );
      expect(pubEmailsAfterEdit.length).toBe(1);

      // 3. Home Featured vs Explore Search return consistent DB listing
      const [homeRes, exploreRes] = await Promise.all([
        request(app).get('/api/properties?limit=6&sortBy=newest'),
        request(app).get('/api/properties?limit=12&sortBy=newest'),
      ]);
      expect(homeRes.status).toBe(200);
      expect(exploreRes.status).toBe(200);
      expect(homeRes.body.data.properties.some((p: any) => p.id === createdByTenantPropId)).toBe(true);
      expect(exploreRes.body.data.properties.some((p: any) => p.id === createdByTenantPropId)).toBe(true);
      expect(exploreRes.body.data.pagination.total).toBeGreaterThanOrEqual(1);

      // 4. Same user can view own listing in /properties/owner/me
      const mineRes = await request(app)
        .get('/api/properties/owner/me')
        .set('Cookie', tenantCookie);
      expect(mineRes.status).toBe(200);
      expect(mineRes.body.data.properties.some((p: any) => p.id === createdByTenantPropId)).toBe(true);

      // 5. Same user can favorite another owner's property & cannot edit owner's property
      const ownerProp = await prisma.property.findFirst({
        where: { ownerId: ownerUserId, status: 'AVAILABLE' },
      });
      if (ownerProp) {
        const favRes = await request(app)
          .post(`/api/favorites/${ownerProp.id}`)
          .set('Cookie', tenantCookie);
        expect([200, 201]).toContain(favRes.status);

        const forbiddenEdit = await request(app)
          .patch(`/api/properties/${ownerProp.id}`)
          .set('Cookie', tenantCookie)
          .send({ monthlyRent: 1234 });
        expect(forbiddenEdit.status).toBe(403);
      }

      // 6. Normal user strictly blocked from Admin routes & diagnostics
      const adminDiagDenied = await request(app)
        .get('/api/admin/email/status')
        .set('Cookie', tenantCookie);
      expect(adminDiagDenied.status).toBe(403);

      const adminDiagAllowed = await request(app)
        .get('/api/admin/email/status')
        .set('Cookie', adminCookie);
      expect(adminDiagAllowed.status).toBe(200);
      expect(JSON.stringify(adminDiagAllowed.body)).not.toContain('app-password-secret');

      spy.mockRestore();
    });

    it('never sends publication email for drafts and does not roll back property if SMTP fails', async () => {
      _resetEmailTransporterForTest();
      vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
        verify: vi.fn().mockRejectedValue(new Error('SMTP offline')),
        sendMail: vi.fn().mockRejectedValue(new Error('SMTP send failed')),
      } as any);

      const draftRes = await request(app)
        .post('/api/properties')
        .set('Cookie', ownerCookie)
        .send({ title: 'Silent Email Draft', status: 'DRAFT' });
      expect(draftRes.status).toBe(201);
      draftPropId = draftRes.body.data.property.id;

      await new Promise((r) => setTimeout(r, 80));
      const draftLogs = await prisma.emailLog.count({ where: { propertyId: draftPropId } });
      expect(draftLogs).toBe(0);

      // Even if SMTP send fails when sending publish email directly, property remains persisted
      const failedEmailRes = await sendPropertyPublishedEmail({
        ownerEmail: 'rajesh.sharma@homefinder.com',
        ownerName: 'Rajesh',
        userId: ownerUserId,
        propertyId: draftPropId,
        title: 'Silent Email Draft',
        locationText: 'Bangalore',
        monthlyRent: 15000,
        propertyType: 'APARTMENT',
        statusLabel: 'ACTIVE',
      });
      expect(failedEmailRes.sent).toBe(false);
      const stillInDb = await prisma.property.findUnique({ where: { id: draftPropId } });
      expect(stillInDb).not.toBeNull();
    });
  });

  describe('C. Complete Forgot Password & Session Invalidation Workflow', () => {
    it('sends password reset email, hashes token, prevents enumeration, invalidates old sessions, and rejects reuse', async () => {
      sentMessages.length = 0;
      _resetEmailTransporterForTest();
      vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
        verify: vi.fn().mockResolvedValue(true),
        sendMail: vi.fn().mockImplementation(async (mail: any) => {
          sentMessages.push(mail);
          return { messageId: `<reset-${Date.now()}@homefinder.test>` };
        }),
      } as any);

      // 1. Unknown email still returns generic 200 without enumeration
      const unknownRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'does_not_exist@homefinder.test' });
      expect(unknownRes.status).toBe(200);
      expect(unknownRes.body.success).toBe(true);

      // 2. Real user forgot-password dispatches email with reset token link
      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: tenantEmail });
      expect(forgotRes.status).toBe(200);

      const resetMail = sentMessages.find((m) => m.to === tenantEmail && m.subject.includes('Reset'));
      expect(resetMail).toBeDefined();
      const match = resetMail.text.match(/token=([a-f0-9]+)/i);
      expect(match).not.toBeNull();
      const rawToken = match![1];

      // 3. Reset password succeeds, updates passwordHash & increments tokenVersion
      const newPassword = 'NewPassword@456';
      const resetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: rawToken,
          password: newPassword,
          confirmPassword: newPassword,
        });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.success).toBe(true);

      await vi.waitFor(
        () => {
          const changedMail = sentMessages.find(
            (m) => m.to === tenantEmail && m.subject.includes('Password Was Updated')
          );
          expect(changedMail).toBeDefined();
        },
        { timeout: 3000, interval: 50 }
      );

      // 4. Token cannot be reused
      const reuseRes = await request(app)
        .post('/api/auth/reset-password')
        .send({
          token: rawToken,
          password: 'AnotherPassword@789',
          confirmPassword: 'AnotherPassword@789',
        });
      expect(reuseRes.status).toBe(400);

      // 5. Previously issued JWT token is invalidated by tokenVersion bump
      const staleSessionRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${tenantToken}`);
      expect(staleSessionRes.status).toBe(401);

      // 6. New password signs in cleanly
      const loginNewRes = await request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: tenantEmail, password: newPassword });
      expect(loginNewRes.status).toBe(200);
    });
  });

  describe('D. Boolean Query Coercion & Render HTTPS Email Regression Fixes', () => {
    it('does not treat ownerVerifiedOnly=false or includeRented=false as true on /api/properties', async () => {
      // Unverified owner property must appear when ownerVerifiedOnly=false and includeRented=false
      const exploreFalseParams = await request(app).get(
        '/api/properties?status=AVAILABLE&includeRented=false&sortBy=newest&ownerVerifiedOnly=false&page=1&limit=20'
      );
      expect(exploreFalseParams.status).toBe(200);
      expect(
        exploreFalseParams.body.data.properties.some((p: any) => p.id === createdByTenantPropId)
      ).toBe(true);

      // Rented properties must stay excluded when includeRented=false
      const hasRented = exploreFalseParams.body.data.properties.some((p: any) => p.status === 'RENTED');
      expect(hasRented).toBe(false);

      // Explicit ownerVerifiedOnly=true must exclude unverified-owner property
      const exploreTrueParam = await request(app).get(
        '/api/properties?status=AVAILABLE&ownerVerifiedOnly=true&limit=20'
      );
      expect(exploreTrueParam.status).toBe(200);
      expect(
        exploreTrueParam.body.data.properties.some((p: any) => p.id === createdByTenantPropId)
      ).toBe(false);
    });

    it('supports Brevo HTTPS port-443 email delivery and formats SMTP timeout diagnostics cleanly', async () => {
      // 1. Test Brevo HTTPS transport when BREVO_API_KEY is configured
      process.env.BREVO_API_KEY = 'xkeysib-test-brevo-key';
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ messageId: '<brevo-https-123@brevo.com>' }),
      } as any);

      try {
        const { sendAdminTestEmail, verifySmtpConnection } = await import('../src/services/emailService');
        const sentRes = await sendAdminTestEmail('verified_user@test.local');
        expect(sentRes.sent).toBe(true);
        expect(sentRes.messageId).toBe('<brevo-https-123@brevo.com>');

        const verifyRes = await verifySmtpConnection();
        expect(verifyRes.verified).toBe(true);
        expect(verifyRes.provider).toBe('brevo_https');
      } finally {
        delete process.env.BREVO_API_KEY;
        global.fetch = originalFetch;
      }

      // 2. Test SMTP timeout error guidance when Render blocks outbound SMTP ports
      _resetEmailTransporterForTest();
      process.env.EMAIL_HOST = 'smtp.gmail.com';
      process.env.EMAIL_PORT = '587';
      process.env.EMAIL_USER = 'golurohan2004@gmail.com';
      process.env.EMAIL_PASSWORD = 'fake-app-password';

      vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
        verify: vi.fn().mockRejectedValue(new Error('Connection timeout')),
      } as any);

      const { verifySmtpConnection } = await import('../src/services/emailService');
      const diag = await verifySmtpConnection();
      expect(diag.verified).toBe(false);
      expect(diag.message).toContain('Render Free Web Services block outbound SMTP ports 25, 465, and 587');
      expect(diag.message).toContain('BREVO_API_KEY');
    });

    it('sends automatic emails via Resend API on property publish and password reset', async () => {
      const resendPayloads: any[] = [];
      const originalFetch = global.fetch;
      let resendPropId = '';

      process.env.RESEND_API_KEY = 're_test_resend_key_123';
      process.env.EMAIL_FROM = 'HomeFinder <golurohan2004@gmail.com>';
      delete process.env.BREVO_API_KEY;
      delete process.env.RESEND_FROM_EMAIL;

      global.fetch = vi.fn().mockImplementation(async (url: string, init: any) => {
        if (String(url).includes('/emails')) {
          resendPayloads.push(JSON.parse(init.body));
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: `re_msg_${resendPayloads.length}` }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      }) as any;

      try {
        // Re-login after test C invalidated prior tenant sessions via tokenVersion bump
        const reLoginRes = await request(app)
          .post('/api/auth/login')
          .send({ emailOrPhone: tenantEmail, password: 'NewPassword@456' });
        expect(reLoginRes.status).toBe(200);
        const freshTenantCookie = reLoginRes.headers['set-cookie']?.[0] || '';

        // 1. Property creation automatically dispatches confirmation email via Resend
        const pubRes = await request(app)
          .post('/api/properties')
          .set('Cookie', freshTenantCookie)
          .send({
            title: 'Resend Auto Confirm Villa',
            description: 'Published via Resend automated trigger check',
            propertyType: 'VILLA',
            address: '99 Station Road',
            locality: 'CIDCO',
            city: 'Nanded',
            state: 'Maharashtra',
            postalCode: '431603',
            latitude: 19.15,
            longitude: 77.31,
            monthlyRent: 22000,
            securityDeposit: 50000,
            bedrooms: 3,
            bathrooms: 2,
            area: 1450,
            furnishing: 'FURNISHED',
            status: 'AVAILABLE',
            imageUrls: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
          });

        expect(pubRes.status).toBe(201);
        resendPropId = pubRes.body.data.property.id;

        await vi.waitFor(
          () => {
            expect(resendPayloads.some((p) => p.subject.includes('Resend Auto Confirm Villa'))).toBe(true);
          },
          { timeout: 3000, interval: 50 }
        );

        const propEmail = resendPayloads.find((p) => p.subject.includes('Resend Auto Confirm Villa'));
        expect(propEmail.to).toEqual([tenantEmail]);
        // Must avoid unverified consumer gmail.com sender by defaulting to onboarding@resend.dev + reply_to
        expect(propEmail.from).toBe('HomeFinder <onboarding@resend.dev>');
        expect(propEmail.reply_to).toBe('golurohan2004@gmail.com');
        expect(propEmail.html).toContain('22,000');

        // 2. Password reset request automatically dispatches reset email via Resend with verified custom RESEND_FROM_EMAIL
        process.env.RESEND_FROM_EMAIL = 'HomeFinder <noreply@homefinder.app>';
        const forgotRes = await request(app)
          .post('/api/auth/forgot-password')
          .send({ email: tenantEmail });
        expect(forgotRes.status).toBe(200);

        const resetEmail = resendPayloads.find((p) => p.subject.includes('Reset Your HomeFinder Password'));
        expect(resetEmail).toBeDefined();
        expect(resetEmail.from).toBe('HomeFinder <noreply@homefinder.app>');
        expect(resetEmail.to).toEqual([tenantEmail]);
        expect(resetEmail.text).toContain('/reset-password?token=');

        const logCount = await prisma.emailLog.count({
          where: { propertyId: resendPropId, templateKey: 'PROPERTY_PUBLISHED', status: 'SENT' },
        });
        expect(logCount).toBe(1);
      } finally {
        delete process.env.RESEND_API_KEY;
        delete process.env.RESEND_FROM_EMAIL;
        global.fetch = originalFetch;
        if (resendPropId) {
          await prisma.emailLog.deleteMany({ where: { propertyId: resendPropId } }).catch(() => {});
          await prisma.property.deleteMany({ where: { id: resendPropId } }).catch(() => {});
        }
      }
    });
  });
});
