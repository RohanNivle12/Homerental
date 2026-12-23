import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';
import { ensureAdminAccount } from '../src/utils/adminBootstrap';

describe('HomeFinder — Production Validation, Short Descriptions & Dynamic Admin Location Tests', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let adminCookie: string;
  let ownerId: string;
  let tenantId: string;
  let mhStateId: string;
  let nandedDistrictId: string;
  let shortPropId: string;

  const tag = Date.now().toString().slice(-6);
  const testOwnerEmail = `prod_owner_${tag}@test.local`;
  const testTenantEmail = `prod_tenant_${tag}@test.local`;

  beforeAll(async () => {
    const [ownerReg, tenantReg, adminRes] = await Promise.all([
      request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Prod Test Owner',
          email: testOwnerEmail,
          password: 'OwnerTest@123',
          confirmPassword: 'OwnerTest@123',
          role: 'OWNER',
        }),
      request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Prod Test Tenant',
          email: testTenantEmail,
          password: 'TenantTest@123',
          confirmPassword: 'TenantTest@123',
          role: 'TENANT',
        }),
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'admin@homefinder.com', password: 'Admin@123456' }),
    ]);

    expect(ownerReg.status).toBe(201);
    expect(tenantReg.status).toBe(201);
    expect(adminRes.status).toBe(200);

    ownerCookie = ownerReg.headers['set-cookie']?.[0] || '';
    tenantCookie = tenantReg.headers['set-cookie']?.[0] || '';
    adminCookie = adminRes.headers['set-cookie']?.[0] || '';
    ownerId = ownerReg.body.data.user.id;
    tenantId = tenantReg.body.data.user.id;

    const mh = await prisma.state.findUnique({ where: { code: 'MH' } });
    expect(mh).toBeTruthy();
    mhStateId = mh!.id;

    const nanded = await prisma.district.findFirst({
      where: { stateId: mhStateId, name: 'Nanded' },
    });
    expect(nanded).toBeTruthy();
    nandedDistrictId = nanded!.id;
  });

  afterAll(async () => {
    if (shortPropId) {
      await prisma.property.deleteMany({ where: { id: shortPropId } });
    }
    const userIds = [ownerId, tenantId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  });

  it('allows posting and publishing a property with a short title, short description, and short address (no arbitrary word-count blocks)', async () => {
    const res = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: '1RK Flat',
        description: 'Clean room.',
        propertyType: 'STUDIO',
        address: 'Main Rd',
        locality: 'Taroda',
        city: 'Nanded',
        state: 'Maharashtra',
        stateId: mhStateId,
        districtId: nandedDistrictId,
        postalCode: '431605',
        latitude: 19.16,
        longitude: 77.31,
        monthlyRent: 6500,
        securityDeposit: 10000,
        bedrooms: 1,
        bathrooms: 1,
        area: 350,
        furnishing: 'SEMI_FURNISHED',
        status: 'AVAILABLE',
      });

    expect(res.status).toBe(201);
    shortPropId = res.body.data.property.id;
    expect(res.body.data.property.title).toBe('1RK Flat');
    expect(res.body.data.property.description).toBe('Clean room.');
    expect(res.body.data.property.status).toBe('AVAILABLE');
    expect(res.body.data.property.moderationStatus).toBe('APPROVED');

    // Visible in owner dashboard
    const ownerList = await request(app)
      .get('/api/properties/owner/me')
      .set('Cookie', ownerCookie);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body.data.properties.some((p: any) => p.id === shortPropId)).toBe(true);

    // Immediately visible on Explore All India & filtered Nanded search
    const allIndiaRes = await request(app).get('/api/properties').query({ search: '1RK Flat' });
    expect(allIndiaRes.status).toBe(200);
    expect(allIndiaRes.body.data.properties.some((p: any) => p.id === shortPropId)).toBe(true);

    const nandedRes = await request(app)
      .get('/api/properties')
      .query({ stateId: mhStateId, districtId: nandedDistrictId, search: '1RK Flat' });
    expect(nandedRes.status).toBe(200);
    expect(nandedRes.body.data.properties.some((p: any) => p.id === shortPropId)).toBe(true);
  });

  it('ensureAdminAccount is idempotent and does not duplicate Admin user', async () => {
    const prevEmail = process.env.ADMIN_EMAIL;
    const prevPass = process.env.ADMIN_INITIAL_PASSWORD;
    process.env.ADMIN_EMAIL = 'admin@homefinder.com';
    process.env.ADMIN_INITIAL_PASSWORD = 'Admin@123456';

    try {
      const first = await ensureAdminAccount({ requirePassword: true });
      const second = await ensureAdminAccount({ requirePassword: true });
      expect(first.action).toBe('updated');
      expect(second.action).toBe('updated');

      const adminCount = await prisma.user.count({ where: { email: 'admin@homefinder.com' } });
      expect(adminCount).toBe(1);
    } finally {
      process.env.ADMIN_EMAIL = prevEmail;
      process.env.ADMIN_INITIAL_PASSWORD = prevPass;
    }
  });

  it('Admin overview returns live DB locationCounts and Admin directory is blocked for tenants (403)', async () => {
    const tenantBlocked = await request(app)
      .get('/api/admin/locations/directory')
      .set('Cookie', tenantCookie);
    expect(tenantBlocked.status).toBe(403);

    const overviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Cookie', adminCookie);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.locationCounts).toBeDefined();
    expect(overviewRes.body.data.locationCounts.states).toBeGreaterThanOrEqual(36);
    expect(overviewRes.body.data.locationCounts.districts).toBeGreaterThan(0);

    const dirRes = await request(app)
      .get(`/api/admin/locations/directory?stateId=${mhStateId}&districtId=${nandedDistrictId}`)
      .set('Cookie', adminCookie);
    expect(dirRes.status).toBe(200);
    expect(dirRes.body.data.states.length).toBeGreaterThanOrEqual(36);
    expect(dirRes.body.data.districts.length).toBeGreaterThanOrEqual(36);
    expect(dirRes.body.data.subdistricts.length).toBeGreaterThanOrEqual(16);
  });
});
