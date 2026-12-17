import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';

describe('HomeFinder — Property Listings, Status & Private Energy Bill Tests', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let ownerId: string;
  let createdPropertyId: string;
  const testEnergyBillUrl = 'https://res.cloudinary.com/demo/image/upload/sample_bill.jpg';

  beforeAll(async () => {
    // Authenticate Owner
    const ownerRes = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' });
    expect(ownerRes.status).toBe(200);
    ownerCookie = ownerRes.headers['set-cookie']?.[0] || '';
    ownerId = ownerRes.body.data.user.id;

    // Authenticate Tenant
    const tenantRes = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rahul.mehta@homefinder.com', password: 'Tenant@123456' });
    expect(tenantRes.status).toBe(200);
    tenantCookie = tenantRes.headers['set-cookie']?.[0] || '';
  });

  it('1. Owner creates a listing with an energy bill and it persists in MySQL', async () => {
    const res = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: 'Luxury 3BHK Penthouse with Private Terrace',
        description: 'Spectacular panoramic city views, modern fittings, automated lighting and covered parking.',
        propertyType: 'PENTHOUSE',
        address: '100 Feet Road, Indiranagar',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        latitude: 12.9784,
        longitude: 77.6408,
        monthlyRent: 85000,
        securityDeposit: 250000,
        bedrooms: 3,
        bathrooms: 3,
        area: 2400,
        furnishing: 'FURNISHED',
        status: 'AVAILABLE',
        imageUrls: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1000'],
        energyBillUrl: testEnergyBillUrl,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.property.id).toBeDefined();
    createdPropertyId = res.body.data.property.id;

    // Check DB directly
    const dbProp = await prisma.property.findUnique({ where: { id: createdPropertyId } });
    expect(dbProp).not.toBeNull();
    expect(dbProp?.energyBillUrl).toBe(testEnergyBillUrl);
    expect(dbProp?.status).toBe('AVAILABLE');
    expect(dbProp?.moderationStatus).toBe('APPROVED');
  });

  it('2. Active listing appears immediately on public Explore Rentals (GET /api/properties)', async () => {
    const res = await request(app)
      .get('/api/properties')
      .query({ search: 'Luxury 3BHK Penthouse' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const found = res.body.data.properties.find((p: any) => p.id === createdPropertyId);
    expect(found).toBeDefined();
    expect(found.title).toContain('Luxury 3BHK Penthouse');
  });

  it('3. Private energy bill is strictly excluded from public listings API', async () => {
    const res = await request(app)
      .get('/api/properties')
      .query({ search: 'Luxury 3BHK Penthouse' });

    expect(res.status).toBe(200);
    const found = res.body.data.properties.find((p: any) => p.id === createdPropertyId);
    expect(found).toBeDefined();
    // energyBillUrl must NEVER be exposed in public search
    expect(found.energyBillUrl).toBeUndefined();
  });

  it('4. Owner can deactivate property -> immediately hidden from Explore Rentals', async () => {
    // Owner sets status to PAUSED (inactive)
    const patchRes = await request(app)
      .patch(`/api/properties/${createdPropertyId}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'PAUSED' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.property.status).toBe('PAUSED');

    // Public search must NOT return deactivated property
    const searchRes = await request(app)
      .get('/api/properties')
      .query({ search: 'Luxury 3BHK Penthouse' });

    const found = searchRes.body.data.properties.find((p: any) => p.id === createdPropertyId);
    expect(found).toBeUndefined();
  });

  it('5. Owner can reactivate property -> immediately reappears on Explore Rentals', async () => {
    // Owner sets status back to AVAILABLE
    const patchRes = await request(app)
      .patch(`/api/properties/${createdPropertyId}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'AVAILABLE' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.property.status).toBe('AVAILABLE');

    // Public search must now return it
    const searchRes = await request(app)
      .get('/api/properties')
      .query({ search: 'Luxury 3BHK Penthouse' });

    const found = searchRes.body.data.properties.find((p: any) => p.id === createdPropertyId);
    expect(found).toBeDefined();
  });

  it('6. Owner marks property as RENTED -> excluded from search, details page shows RENTED', async () => {
    const patchRes = await request(app)
      .patch(`/api/properties/${createdPropertyId}/status`)
      .set('Cookie', ownerCookie)
      .send({ status: 'RENTED' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.property.status).toBe('RENTED');

    // Excluded from public search
    const searchRes = await request(app)
      .get('/api/properties')
      .query({ search: 'Luxury 3BHK Penthouse' });

    const found = searchRes.body.data.properties.find((p: any) => p.id === createdPropertyId);
    expect(found).toBeUndefined();

    // Direct detail lookup returns status RENTED
    const detailRes = await request(app).get(`/api/properties/${createdPropertyId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.property.status).toBe('RENTED');
  });

  it('7. Private Energy Bill Authorization: Owner can access, Tenant is blocked (403)', async () => {
    // Owner access -> 200 OK
    const ownerAccess = await request(app)
      .get(`/api/properties/${createdPropertyId}/energy-bill`)
      .set('Cookie', ownerCookie);

    expect(ownerAccess.status).toBe(200);
    expect(ownerAccess.body.data.energyBillUrl).toBe(testEnergyBillUrl);

    // Tenant access -> 403 Forbidden
    const tenantAccess = await request(app)
      .get(`/api/properties/${createdPropertyId}/energy-bill`)
      .set('Cookie', tenantCookie);

    expect(tenantAccess.status).toBe(403);
    expect(tenantAccess.body.success).toBe(false);

    // Unauthenticated access -> 401 Unauthorized
    const unauthAccess = await request(app)
      .get(`/api/properties/${createdPropertyId}/energy-bill`);

    expect(unauthAccess.status).toBe(401);
  });
});
