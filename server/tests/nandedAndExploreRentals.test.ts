import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';

describe('HomeFinder — Nanded Administrative Hierarchy, Explore Rentals & PG Integration Tests', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let maharashtraStateId: string;
  let nandedDistrictId: string;
  let createdPgPropertyId: string;
  let createdNandedPropertyId: string;

  beforeAll(async () => {
    // Authenticate Owner
    const ownerLogin = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' });
    ownerCookie = ownerLogin.headers['set-cookie']?.[0] || '';

    // Authenticate Tenant
    const tenantLogin = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rahul.mehta@homefinder.com', password: 'Tenant@123456' });
    tenantCookie = tenantLogin.headers['set-cookie']?.[0] || '';

    // Fetch Maharashtra State ID
    const mh = await prisma.state.findUnique({ where: { code: 'MH' } });
    expect(mh).toBeDefined();
    maharashtraStateId = mh!.id;

    // Fetch Nanded District ID
    const nanded = await prisma.district.findFirst({
      where: { stateId: maharashtraStateId, name: 'Nanded' },
    });
    expect(nanded).toBeDefined();
    nandedDistrictId = nanded!.id;
  });

  describe('1. Nanded District Administrative Hierarchy', () => {
    it('GET /api/locations/subdistricts?districtId=... should return all 16 official talukas for Nanded', async () => {
      const res = await request(app)
        .get(`/api/locations/subdistricts?districtId=${nandedDistrictId}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.subdistricts.length).toBeGreaterThanOrEqual(16);

      const talukaNames = res.body.data.subdistricts.map((s: any) => s.name);
      expect(talukaNames).toContain('Nanded');
      expect(talukaNames).toContain('Ardhapur');
      expect(talukaNames).toContain('Bhokar');
      expect(talukaNames).toContain('Biloli');
      expect(talukaNames).toContain('Deglur');
      expect(talukaNames).toContain('Dharmabad');
      expect(talukaNames).toContain('Hadgaon');
      expect(talukaNames).toContain('Himayatnagar');
      expect(talukaNames).toContain('Kandhar');
      expect(talukaNames).toContain('Kinwat');
      expect(talukaNames).toContain('Loha');
      expect(talukaNames).toContain('Mahur');
      expect(talukaNames).toContain('Mudkhed');
      expect(talukaNames).toContain('Mukhed');
      expect(talukaNames).toContain('Naigaon (Khairgaon)');
      expect(talukaNames).toContain('Umri');
    });

    it('GET /api/locations/villages should return settlements for Nanded taluka', async () => {
      const nandedTaluka = await prisma.subdistrict.findFirst({
        where: { districtId: nandedDistrictId, name: 'Nanded' },
      });
      expect(nandedTaluka).toBeDefined();

      const res = await request(app)
        .get(`/api/locations/villages?subdistrictId=${nandedTaluka!.id}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.villages.length).toBeGreaterThan(0);

      const villageNames = res.body.data.villages.map((v: any) => v.name);
      expect(villageNames).toContain('Taroda');
      expect(villageNames).toContain('CIDCO');
    });
  });

  describe('2. Explore Rentals — Nanded Search & Property Visibility', () => {
    it('POST /api/properties should publish a verified listing in Nanded, Maharashtra', async () => {
      const nandedTaluka = await prisma.subdistrict.findFirst({
        where: { districtId: nandedDistrictId, name: 'Nanded' },
      });
      const cidcoVillage = await prisma.village.findFirst({
        where: { subdistrictId: nandedTaluka!.id, name: 'CIDCO' },
      });

      const res = await request(app)
        .post('/api/properties')
        .set('Cookie', ownerCookie)
        .send({
          title: 'Modern 2 BHK Apartment in CIDCO Nanded',
          description: 'Spacious flat near VIP road in CIDCO Nanded with lift, continuous water, and security.',
          propertyType: 'APARTMENT',
          address: 'Plot 12, Sector 4, Near New High School',
          locality: 'CIDCO',
          city: 'Nanded',
          state: 'Maharashtra',
          postalCode: '431603',
          stateId: maharashtraStateId,
          districtId: nandedDistrictId,
          subdistrictId: nandedTaluka!.id,
          villageId: cidcoVillage?.id,
          latitude: 19.1624,
          longitude: 77.3195,
          monthlyRent: 12500,
          securityDeposit: 30000,
          bedrooms: 2,
          bathrooms: 2,
          area: 950,
          furnishing: 'SEMI_FURNISHED',
          status: 'AVAILABLE',
          imageUrls: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1000'],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.id).toBeDefined();
      createdNandedPropertyId = res.body.data.property.id;
    });

    it('GET /api/properties?districtId=... should return the newly published Nanded property', async () => {
      const res = await request(app)
        .get(`/api/properties?districtId=${nandedDistrictId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.properties.length).toBeGreaterThan(0);

      const found = res.body.data.properties.find((p: any) => p.id === createdNandedPropertyId);
      expect(found).toBeDefined();
      expect(found.title).toContain('CIDCO Nanded');
      expect(found.city).toBe('Nanded');
    });

    it('GET /api/properties?stateId=...&districtId=... should match and not return 0 homes', async () => {
      const res = await request(app)
        .get(`/api/properties?stateId=${maharashtraStateId}&districtId=${nandedDistrictId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.properties.length).toBeGreaterThanOrEqual(1);
    });

    it('GET /api/properties?search=CIDCO should match the Nanded property via keyword search', async () => {
      const res = await request(app)
        .get('/api/properties?search=CIDCO');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.properties.find((p: any) => p.id === createdNandedPropertyId);
      expect(found).toBeDefined();
    });
  });

  describe('3. PG (Paying Guest) & Co-Living Listing and Filters', () => {
    it('POST /api/properties should successfully create a PG listing with all accommodation fields', async () => {
      const res = await request(app)
        .post('/api/properties')
        .set('Cookie', ownerCookie)
        .send({
          title: 'Premium Boys PG with Food near Nanded Station',
          description: 'Comfortable air-conditioned PG for college students and working professionals. 3 meals included daily.',
          propertyType: 'PG',
          address: 'Station Road, Opposite Bus Stand',
          locality: 'Station Road',
          city: 'Nanded',
          state: 'Maharashtra',
          postalCode: '431601',
          stateId: maharashtraStateId,
          districtId: nandedDistrictId,
          latitude: 19.155,
          longitude: 77.315,
          monthlyRent: 6500,
          securityDeposit: 10000,
          bedrooms: 1,
          bathrooms: 1,
          area: 250,
          furnishing: 'FURNISHED',
          status: 'AVAILABLE',
          accommodationType: 'BACHELOR_MALE',
          pgSharingType: 'DOUBLE',
          pgGender: 'MALE',
          pgFoodIncluded: true,
          pgFoodType: 'VEG',
          pgTotalBeds: 12,
          pgAvailableBeds: 4,
          pgAttachedBathroom: true,
          pgRules: 'Gate closes at 10 PM. No alcohol permitted.',
          imageUrls: ['https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1000'],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.property.propertyType).toBe('PG');
      expect(res.body.data.property.pgGender).toBe('MALE');
      expect(res.body.data.property.pgSharingType).toBe('DOUBLE');
      expect(res.body.data.property.pgFoodIncluded).toBe(true);
      createdPgPropertyId = res.body.data.property.id;
    });

    it('GET /api/properties?propertyType=PG should return PG properties', async () => {
      const res = await request(app)
        .get('/api/properties?propertyType=PG');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.properties.find((p: any) => p.id === createdPgPropertyId);
      expect(found).toBeDefined();
      expect(found.propertyType).toBe('PG');
    });

    it('GET /api/properties?propertyType=PG&pgGender=MALE should filter by boys PG', async () => {
      const res = await request(app)
        .get('/api/properties?propertyType=PG&pgGender=MALE');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.properties.find((p: any) => p.id === createdPgPropertyId);
      expect(found).toBeDefined();
    });

    it('GET /api/properties?propertyType=PG&pgGender=FEMALE should exclude boys PG', async () => {
      const res = await request(app)
        .get('/api/properties?propertyType=PG&pgGender=FEMALE');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.properties.find((p: any) => p.id === createdPgPropertyId);
      expect(found).toBeUndefined();
    });

    it('GET /api/properties?propertyType=PG&pgFoodIncluded=true should match PG with meals', async () => {
      const res = await request(app)
        .get('/api/properties?propertyType=PG&pgFoodIncluded=true');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const found = res.body.data.properties.find((p: any) => p.id === createdPgPropertyId);
      expect(found).toBeDefined();
    });
  });

  describe('4. Rental Status & Include Rented Property Visibility', () => {
    let rentedPropertyId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/properties')
        .set('Cookie', ownerCookie)
        .send({
          title: 'Occupied 1 BHK House in Nanded Old Town',
          description: 'Fully furnished independent floor, currently occupied by tenant.',
          propertyType: 'INDEPENDENT_HOUSE',
          address: 'Main Bazaar Road, Near Raj Corner',
          locality: 'Old Town',
          city: 'Nanded',
          state: 'Maharashtra',
          postalCode: '431604',
          stateId: maharashtraStateId,
          districtId: nandedDistrictId,
          latitude: 19.148,
          longitude: 77.312,
          monthlyRent: 8000,
          securityDeposit: 20000,
          bedrooms: 1,
          bathrooms: 1,
          area: 550,
          furnishing: 'FURNISHED',
          status: 'RENTED',
          imageUrls: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1000'],
        });

      expect(res.status).toBe(201);
      rentedPropertyId = res.body.data.property.id;
    });

    it('GET /api/properties (default) should EXCLUDE rented properties', async () => {
      const res = await request(app).get('/api/properties');
      expect(res.status).toBe(200);
      const found = res.body.data.properties.find((p: any) => p.id === rentedPropertyId);
      expect(found).toBeUndefined();
    });

    it('GET /api/properties?status=RENTED should return only rented properties', async () => {
      const res = await request(app).get('/api/properties?status=RENTED');
      expect(res.status).toBe(200);
      const found = res.body.data.properties.find((p: any) => p.id === rentedPropertyId);
      expect(found).toBeDefined();
      expect(found.status).toBe('RENTED');
    });

    it('GET /api/properties?includeRented=true should return both available and rented properties', async () => {
      const res = await request(app).get('/api/properties?includeRented=true');
      expect(res.status).toBe(200);
      const foundRented = res.body.data.properties.find((p: any) => p.id === rentedPropertyId);
      const foundAvailable = res.body.data.properties.find((p: any) => p.id === createdNandedPropertyId);
      expect(foundRented).toBeDefined();
      expect(foundAvailable).toBeDefined();
    });
  });
});
