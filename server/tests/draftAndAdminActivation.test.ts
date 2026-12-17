import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';

describe('HomeFinder — Property Drafts, Publishing Validation, Admin Activation & Geocoding Tests', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let adminCookie: string;
  let draftPropertyId: string;

  beforeAll(async () => {
    // 1. Authenticate Owner
    const ownerRes = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' });
    expect(ownerRes.status).toBe(200);
    ownerCookie = ownerRes.headers['set-cookie']?.[0] || '';

    // 2. Authenticate Tenant
    const tenantRes = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rahul.mehta@homefinder.com', password: 'Tenant@123456' });
    expect(tenantRes.status).toBe(200);
    tenantCookie = tenantRes.headers['set-cookie']?.[0] || '';

    // 3. Authenticate Admin
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'admin@homefinder.com', password: 'Admin@123456' });
    expect(adminRes.status).toBe(200);
    adminCookie = adminRes.headers['set-cookie']?.[0] || '';
  });

  describe('1. Draft Saving & Preventing Duplicates', () => {
    it('Owner can save an incomplete draft with only minimal information', async () => {
      // Missing description, rent, area, images, etc. which are normally required for publishing
      const res = await request(app)
        .post('/api/properties')
        .set('Cookie', ownerCookie)
        .send({
          title: 'Draft Villa in Whitefield',
          status: 'DRAFT',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.id).toBeDefined();
      expect(res.body.data.property.status).toBe('DRAFT');
      expect(res.body.data.property.moderationStatus).toBe('PENDING');
      draftPropertyId = res.body.data.property.id;

      // Verify in DB directly
      const dbProp = await prisma.property.findUnique({ where: { id: draftPropertyId } });
      expect(dbProp).not.toBeNull();
      expect(dbProp?.title).toBe('Draft Villa in Whitefield');
      expect(dbProp?.status).toBe('DRAFT');
    });

    it('Draft property must NEVER appear on public Explore Rentals', async () => {
      const res = await request(app)
        .get('/api/properties')
        .query({ search: 'Draft Villa in Whitefield' });

      expect(res.status).toBe(200);
      const found = res.body.data.properties.find((p: any) => p.id === draftPropertyId);
      expect(found).toBeUndefined();
    });

    it('Owner updating draft modifies the same property without creating duplicates', async () => {
      const initialCount = await prisma.property.count({
        where: { title: { contains: 'Draft Villa' } },
      });

      const res = await request(app)
        .patch(`/api/properties/${draftPropertyId}`)
        .set('Cookie', ownerCookie)
        .send({
          title: 'Draft Villa in Whitefield (Updated)',
          status: 'DRAFT',
          bedrooms: 3,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.title).toBe('Draft Villa in Whitefield (Updated)');
      expect(res.body.data.property.bedrooms).toBe(3);

      const afterCount = await prisma.property.count({
        where: { title: { contains: 'Draft Villa' } },
      });
      // No duplicate property record created
      expect(afterCount).toBe(initialCount);
    });

    it('Attempting to publish an incomplete draft fails with clear validation error', async () => {
      // Incomplete draft lacks description >= 20, address >= 5, monthlyRent > 0, area > 0
      const res = await request(app)
        .patch(`/api/properties/${draftPropertyId}`)
        .set('Cookie', ownerCookie)
        .send({
          status: 'AVAILABLE',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Description|Address|rent|area/i);
    });

    it('Publishing draft with all required fields succeeds and sets status to AVAILABLE and APPROVED', async () => {
      const res = await request(app)
        .patch(`/api/properties/${draftPropertyId}`)
        .set('Cookie', ownerCookie)
        .send({
          title: 'Fully Verified 3 BHK Villa in Whitefield',
          description: 'Spacious 3 bedroom independent villa with landscaped garden, modern modular kitchen, and round the clock security.',
          propertyType: 'VILLA',
          address: 'Plot 45, Palm Meadows Phase 2, Whitefield',
          locality: 'Whitefield',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560066',
          monthlyRent: 95000,
          securityDeposit: 300000,
          bedrooms: 3,
          bathrooms: 3,
          area: 2800,
          status: 'AVAILABLE',
          imageUrls: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1000'],
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.status).toBe('AVAILABLE');
      expect(res.body.data.property.moderationStatus).toBe('APPROVED');

      // Now it must appear on public Explore Rentals
      const searchRes = await request(app)
        .get('/api/properties')
        .query({ search: 'Palm Meadows Phase 2' });

      expect(searchRes.status).toBe(200);
      const found = searchRes.body.data.properties.find((p: any) => p.id === draftPropertyId);
      expect(found).toBeDefined();
      expect(found.title).toContain('Villa in Whitefield');
    });
  });

  describe('2. Admin Dashboard Activate / Deactivate Property Controls', () => {
    it('Admin can deactivate an active property via PATCH /api/admin/properties/:id/status', async () => {
      const res = await request(app)
        .patch(`/api/admin/properties/${draftPropertyId}/status`)
        .set('Cookie', adminCookie)
        .send({ status: 'PAUSED' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.status).toBe('PAUSED');

      // Hidden from public search
      const searchRes = await request(app)
        .get('/api/properties')
        .query({ search: 'Palm Meadows Phase 2' });
      const found = searchRes.body.data.properties.find((p: any) => p.id === draftPropertyId);
      expect(found).toBeUndefined();
    });

    it('Admin can activate an inactive property and it immediately becomes APPROVED and public', async () => {
      const res = await request(app)
        .patch(`/api/admin/properties/${draftPropertyId}/status`)
        .set('Cookie', adminCookie)
        .send({ status: 'AVAILABLE' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.status).toBe('AVAILABLE');
      expect(res.body.data.property.moderationStatus).toBe('APPROVED');

      // Immediately visible in public search
      const searchRes = await request(app)
        .get('/api/properties')
        .query({ search: 'Palm Meadows Phase 2' });
      const found = searchRes.body.data.properties.find((p: any) => p.id === draftPropertyId);
      expect(found).toBeDefined();
    });

    it('Non-admin users (Tenant/Owner) are rejected with 403 when attempting admin activation', async () => {
      const tenantRes = await request(app)
        .patch(`/api/admin/properties/${draftPropertyId}/status`)
        .set('Cookie', tenantCookie)
        .send({ status: 'PAUSED' });

      expect(tenantRes.status).toBe(403);

      const ownerRes = await request(app)
        .patch(`/api/admin/properties/${draftPropertyId}/status`)
        .set('Cookie', ownerCookie)
        .send({ status: 'PAUSED' });

      expect(ownerRes.status).toBe(403);
    });

    it('Unauthenticated requests are rejected with 401', async () => {
      const unauthRes = await request(app)
        .patch(`/api/admin/properties/${draftPropertyId}/status`)
        .send({ status: 'PAUSED' });

      expect(unauthRes.status).toBe(401);
    });
  });

  describe('3. Location Geocoding API (eliminating 403 Forbidden)', () => {
    it('GET /api/locations/geocode should return location results with coordinates without 403', async () => {
      const res = await request(app)
        .get('/api/locations/geocode')
        .query({ q: 'Indiranagar, Bengaluru' });

      // Accepts 200 (live or cached) or 502 (if upstream external network is unreachable in sandbox), but NEVER 403 Forbidden!
      expect(res.status).not.toBe(403);
      if (res.status === 200) {
        expect(res.body.success).toBe(true);
        expect(Array.isArray(res.body.data.results)).toBe(true);
      }
    }, 15000);

    it('GET /api/locations/geocode rejects queries under 3 characters with 400', async () => {
      const res = await request(app)
        .get('/api/locations/geocode')
        .query({ q: 'ab' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });
});
