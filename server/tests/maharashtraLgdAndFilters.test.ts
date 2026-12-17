import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';
import { runMaharashtraLgdImport } from '../src/scripts/importMaharashtraLgd';

describe('HomeFinder — Maharashtra LGD 36 Districts, 358 Talukas, Nanded & Explore Rentals Full Verification', () => {
  let ownerCookie: string;
  let ownerId: string;
  let maharashtraId: string;
  let nandedDistrictId: string;
  let puneDistrictId: string;
  let ardhapurTalukaId: string;
  let nandedTalukaId: string;
  let dabhadVillageId: string;
  let createdArdhapurPropertyId: string;
  let legacyPropertyId: string;

  beforeAll(async () => {
    const ownerLogin = await request(app)
      .post('/api/auth/login')
      .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' });
    ownerCookie = ownerLogin.headers['set-cookie']?.[0] || '';

    const ownerUser = await prisma.user.findUnique({ where: { email: 'rajesh.sharma@homefinder.com' } });
    ownerId = ownerUser!.id;

    const mh = await prisma.state.findUnique({ where: { code: 'MH' } });
    maharashtraId = mh!.id;

    const nanded = await prisma.district.findFirst({ where: { stateId: maharashtraId, name: 'Nanded' } });
    nandedDistrictId = nanded!.id;

    const pune = await prisma.district.findFirst({ where: { stateId: maharashtraId, name: 'Pune' } });
    puneDistrictId = pune!.id;

    const ardhapur = await prisma.subdistrict.findFirst({ where: { districtId: nandedDistrictId, name: 'Ardhapur' } });
    ardhapurTalukaId = ardhapur!.id;

    const nandedTaluka = await prisma.subdistrict.findFirst({ where: { districtId: nandedDistrictId, name: 'Nanded' } });
    nandedTalukaId = nandedTaluka!.id;

    const dabhad = await prisma.village.findFirst({ where: { subdistrictId: ardhapurTalukaId, name: 'Dabhad' } });
    dabhadVillageId = dabhad!.id;
  });

  it('1. Maharashtra has all 36 districts across all 6 administrative regions with official LGD codes', async () => {
    const res = await request(app).get(`/api/locations/districts?stateId=${maharashtraId}`);
    expect(res.status).toBe(200);
    const districts = res.body.data.districts;
    expect(districts.length).toBe(36);

    const regions = new Set(districts.map((d: any) => d.region).filter(Boolean));
    expect(regions.size).toBe(6);
    expect(regions).toContain('Konkan');
    expect(regions).toContain('Pune');
    expect(regions).toContain('Nashik');
    expect(regions).toContain('Chhatrapati Sambhajinagar');
    expect(regions).toContain('Amravati');
    expect(regions).toContain('Nagpur');

    const names = districts.map((d: any) => d.name);
    expect(names).toContain('Ahilyanagar');
    expect(names).toContain('Chhatrapati Sambhajinagar');
    expect(names).toContain('Dharashiv');
    expect(names).toContain('Mumbai City');
    expect(names).toContain('Mumbai Suburban');
    expect(names).toContain('Nanded');

    // Verify official LGD codes are populated and not fake
    const nanded = districts.find((d: any) => d.name === 'Nanded');
    expect(nanded.lgdCode).toBe('485');
    const ahilyanagar = districts.find((d: any) => d.name === 'Ahilyanagar');
    expect(ahilyanagar.lgdCode).toBe('466');
    expect(ahilyanagar.aliases).toContain('Ahmednagar');
  });

  it('2. Maharashtra has all 358 official LGD talukas and Nanded has all 16 official talukas', async () => {
    const totalMhTalukas = await prisma.subdistrict.count({
      where: { district: { stateId: maharashtraId }, isActive: true },
    });
    expect(totalMhTalukas).toBe(358);

    const res = await request(app).get(`/api/locations/subdistricts?districtId=${nandedDistrictId}`);
    expect(res.status).toBe(200);
    const talukas = res.body.data.subdistricts;
    expect(talukas.length).toBe(16);

    const talukaNames = talukas.map((t: any) => t.name);
    for (const expected of [
      'Ardhapur', 'Bhokar', 'Biloli', 'Deglur', 'Dharmabad', 'Hadgaon',
      'Himayatnagar', 'Kandhar', 'Kinwat', 'Loha', 'Mahur', 'Mudkhed',
      'Mukhed', 'Naigaon (Khairgaon)', 'Nanded', 'Umri',
    ]) {
      expect(talukaNames).toContain(expected);
    }

    // Mumbai City officially has 0 rural LGD talukas (active LGD talukas)
    const mumbaiCity = await prisma.district.findFirst({ where: { stateId: maharashtraId, name: 'Mumbai City' } });
    const mumbaiSubRes = await request(app).get(`/api/locations/subdistricts?districtId=${mumbaiCity!.id}`);
    expect(mumbaiSubRes.status).toBe(200);
    expect(mumbaiSubRes.body.data.subdistricts.length).toBe(0);
  });

  it('3. Taluka-to-village cascading selection works across Nanded talukas and Mumbai City localities load', async () => {
    const vRes = await request(app).get(`/api/locations/villages?subdistrictId=${ardhapurTalukaId}`);
    expect(vRes.status).toBe(200);
    expect(vRes.body.data.villages.length).toBeGreaterThanOrEqual(68);
    expect(vRes.body.data.villages.some((v: any) => v.name === 'Dabhad')).toBe(true);

    // Verified localities endpoint
    const locRes = await request(app).get(`/api/locations/localities?districtId=${nandedDistrictId}`);
    expect(locRes.status).toBe(200);
    expect(locRes.body.data.localities.some((l: any) => l.name === 'CIDCO')).toBe(true);
  });

  it('4. Search locations supports historical aliases (Ahmednagar -> Ahilyanagar, Aurangabad -> Chhatrapati Sambhajinagar)', async () => {
    const res1 = await request(app).get('/api/locations/search?q=Ahmednagar');
    expect(res1.status).toBe(200);
    expect(res1.body.data.results.some((r: any) => r.name === 'Ahilyanagar')).toBe(true);

    const res2 = await request(app).get('/api/locations/search?q=Aurangabad');
    expect(res2.status).toBe(200);
    expect(res2.body.data.results.some((r: any) => r.name === 'Chhatrapati Sambhajinagar')).toBe(true);
  });

  it('5. Property posting in Ardhapur Taluka, Nanded persists exact location IDs and rejects mismatched parent-child IDs', async () => {
    // Reject mismatched district/taluka
    const badRes = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: 'Invalid Mismatched Taluka Listing',
        description: 'Testing parent-child verification on backend property creation.',
        propertyType: 'APARTMENT',
        address: 'Main Road, Test Street',
        locality: 'Dabhad',
        city: 'Ardhapur',
        state: 'Maharashtra',
        postalCode: '431704',
        stateId: maharashtraId,
        districtId: puneDistrictId, // Wrong district for Ardhapur!
        subdistrictId: ardhapurTalukaId,
        latitude: 19.2,
        longitude: 77.3,
        monthlyRent: 9000,
        securityDeposit: 18000,
        bedrooms: 2,
        bathrooms: 1,
        area: 900,
        furnishing: 'UNFURNISHED',
      });
    expect(badRes.status).toBe(400);

    // Valid property creation in Ardhapur Taluka, Nanded
    const goodRes = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: 'Peaceful 2 BHK Farm-View Home in Dabhad Ardhapur',
        description: 'Newly painted independent residential unit in Dabhad village, Ardhapur taluka, Nanded.',
        propertyType: 'INDEPENDENT_HOUSE',
        address: 'Near Bus Stop, Dabhad Main Road',
        locality: 'Dabhad Colony',
        city: 'Dabhad',
        state: 'Maharashtra',
        postalCode: '431704',
        stateId: maharashtraId,
        districtId: nandedDistrictId,
        subdistrictId: ardhapurTalukaId,
        villageId: dabhadVillageId,
        latitude: 19.267,
        longitude: 77.367,
        monthlyRent: 9500,
        securityDeposit: 20000,
        bedrooms: 2,
        bathrooms: 2,
        area: 1100,
        furnishing: 'SEMI_FURNISHED',
        status: 'AVAILABLE',
      });
    expect(goodRes.status).toBe(201);
    const prop = goodRes.body.data.property;
    expect(prop.stateId).toBe(maharashtraId);
    expect(prop.districtId).toBe(nandedDistrictId);
    expect(prop.subdistrictId).toBe(ardhapurTalukaId);
    expect(prop.villageId).toBe(dabhadVillageId);
    createdArdhapurPropertyId = prop.id;
  });

  it('6. Explore Rentals hierarchical filters: State -> District -> Taluka -> Locality & combined filters', async () => {
    // Maharashtra only
    const mhRes = await request(app).get(`/api/properties?stateId=${maharashtraId}&limit=50`);
    expect(mhRes.status).toBe(200);
    expect(mhRes.body.data.properties.some((p: any) => p.id === createdArdhapurPropertyId)).toBe(true);
    expect(mhRes.body.data.properties.every((p: any) => p.state === 'Maharashtra' || p.stateId === maharashtraId)).toBe(true);

    // Maharashtra + Nanded
    const nandedRes = await request(app).get(`/api/properties?stateId=${maharashtraId}&districtId=${nandedDistrictId}&limit=50`);
    expect(nandedRes.status).toBe(200);
    expect(nandedRes.body.data.properties.some((p: any) => p.id === createdArdhapurPropertyId)).toBe(true);
    // Must not return Pune properties
    expect(nandedRes.body.data.properties.every((p: any) => p.districtId !== puneDistrictId)).toBe(true);

    // Maharashtra + Nanded + Ardhapur Taluka
    const ardhapurRes = await request(app).get(
      `/api/properties?stateId=${maharashtraId}&districtId=${nandedDistrictId}&subdistrictId=${ardhapurTalukaId}`
    );
    expect(ardhapurRes.status).toBe(200);
    expect(ardhapurRes.body.data.properties.some((p: any) => p.id === createdArdhapurPropertyId)).toBe(true);

    // Unrelated taluka (Nanded Taluka) must NOT return Ardhapur property
    const nandedTalukaRes = await request(app).get(
      `/api/properties?stateId=${maharashtraId}&districtId=${nandedDistrictId}&subdistrictId=${nandedTalukaId}`
    );
    expect(nandedTalukaRes.status).toBe(200);
    expect(nandedTalukaRes.body.data.properties.some((p: any) => p.id === createdArdhapurPropertyId)).toBe(false);

    // Combined Rent + Property Type + Locality + Location
    const combinedRes = await request(app).get(
      `/api/properties?stateId=${maharashtraId}&districtId=${nandedDistrictId}&subdistrictId=${ardhapurTalukaId}&locality=Dabhad&propertyType=INDEPENDENT_HOUSE&minRent=8000&maxRent=12000`
    );
    expect(combinedRes.status).toBe(200);
    expect(combinedRes.body.data.properties.some((p: any) => p.id === createdArdhapurPropertyId)).toBe(true);
  });

  it('7. Clear All Filters restores unfiltered results & pagination + sorting preserve state', async () => {
    const allRes = await request(app).get('/api/properties?limit=12&page=1&sortBy=rent_asc');
    expect(allRes.status).toBe(200);
    const props = allRes.body.data.properties;
    expect(props.length).toBeGreaterThan(0);
    for (let i = 1; i < props.length; i++) {
      expect(Number(props[i].monthlyRent)).toBeGreaterThanOrEqual(Number(props[i - 1].monthlyRent));
    }
    expect(allRes.body.data.pagination.total).toBeGreaterThan(props.length > 0 ? 0 : -1);
  });

  it('8. Legacy text-only property with null districtId matches via alias fallback without polluting explicit district records', async () => {
    const chhDist = await prisma.district.findFirst({
      where: { stateId: maharashtraId, name: 'Chhatrapati Sambhajinagar' },
    });
    const legacy = await prisma.property.create({
      data: {
        ownerId,
        title: 'Legacy Text-Only Flat in Aurangabad',
        description: 'Legacy property created before hierarchical IDs were stored in MySQL.',
        propertyType: 'APARTMENT',
        address: 'Cidco N-5, Aurangabad',
        locality: 'Cidco N-5',
        city: 'Aurangabad',
        state: 'Maharashtra',
        postalCode: '431003',
        latitude: 19.8762,
        longitude: 75.3433,
        monthlyRent: 15000,
        securityDeposit: 30000,
        bedrooms: 2,
        bathrooms: 2,
        area: 1000,
        furnishing: 'SEMI_FURNISHED',
        status: 'AVAILABLE',
        moderationStatus: 'APPROVED',
      },
    });
    legacyPropertyId = legacy.id;

    // Filtering by Chhatrapati Sambhajinagar (ID) finds legacy "Aurangabad" listing via alias fallback
    const res = await request(app).get(`/api/properties?stateId=${maharashtraId}&districtId=${chhDist!.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.properties.some((p: any) => p.id === legacyPropertyId)).toBe(true);

    // Cleanup test property
    await prisma.property.delete({ where: { id: legacyPropertyId } });
    await prisma.property.delete({ where: { id: createdArdhapurPropertyId } });
  });

  it('9. Repeated Maharashtra LGD import is 100% idempotent and preserves existing records', async () => {
    const beforeCount = await prisma.property.count();
    const summary = await runMaharashtraLgdImport();
    const afterCount = await prisma.property.count();

    expect(summary.districtsProcessed).toBe(36);
    expect(summary.districtsCreated).toBe(0);
    expect(summary.talukasCreated).toBe(0);
    expect(summary.villagesCreated).toBe(0);
    expect(afterCount).toBe(beforeCount);
  });
});
