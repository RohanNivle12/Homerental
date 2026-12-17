import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/db';

describe('HomeFinder — Manual Missing Locations, Search & Admin Location Verification (Section 8)', () => {
  let ownerCookie: string;
  let tenantCookie: string;
  let adminCookie: string;
  let mhStateId: string;
  let nandedDistrictId: string;
  let puneDistrictId: string;
  let ardhapurTalukaId: string;

  const createdPropertyIds: string[] = [];
  const createdUnverifiedIds: string[] = [];
  const createdVillageIds: string[] = [];
  const createdLocalityIds: string[] = [];

  const uniqueTag = Date.now().toString().slice(-5);
  const manualVillageName = `Pimpalgaon Missing ${uniqueTag}`;
  const manualLocalityName = `Shastri Ext ${uniqueTag}`;

  beforeAll(async () => {
    const [ownerLogin, tenantLogin, adminLogin] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'rajesh.sharma@homefinder.com', password: 'Owner@123456' }),
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'rahul.mehta@homefinder.com', password: 'Tenant@123456' }),
      request(app)
        .post('/api/auth/login')
        .send({ emailOrPhone: 'admin@homefinder.com', password: 'Admin@123456' }),
    ]);

    expect(ownerLogin.status).toBe(200);
    expect(tenantLogin.status).toBe(200);
    expect(adminLogin.status).toBe(200);

    ownerCookie = ownerLogin.headers['set-cookie']?.[0] || '';
    tenantCookie = tenantLogin.headers['set-cookie']?.[0] || '';
    adminCookie = adminLogin.headers['set-cookie']?.[0] || '';

    const mh = await prisma.state.findUnique({ where: { code: 'MH' } });
    expect(mh).toBeTruthy();
    mhStateId = mh!.id;

    const nanded = await prisma.district.findFirst({
      where: { stateId: mhStateId, name: 'Nanded' },
    });
    const pune = await prisma.district.findFirst({
      where: { stateId: mhStateId, name: 'Pune' },
    });
    expect(nanded).toBeTruthy();
    expect(pune).toBeTruthy();
    nandedDistrictId = nanded!.id;
    puneDistrictId = pune!.id;

    const ardhapur = await prisma.subdistrict.findFirst({
      where: { districtId: nandedDistrictId, name: 'Ardhapur' },
    });
    expect(ardhapur).toBeTruthy();
    ardhapurTalukaId = ardhapur!.id;
  });

  afterAll(async () => {
    if (createdPropertyIds.length > 0) {
      await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
    }
    if (createdUnverifiedIds.length > 0) {
      await prisma.unverifiedLocationEntry.deleteMany({ where: { id: { in: createdUnverifiedIds } } });
    }
    // Also clean any entries matching our unique tag
    await prisma.unverifiedLocationEntry.deleteMany({
      where: { enteredName: { contains: uniqueTag } },
    });
    if (createdVillageIds.length > 0) {
      await prisma.village.deleteMany({ where: { id: { in: createdVillageIds } } });
    }
    if (createdLocalityIds.length > 0) {
      await prisma.locality.deleteMany({ where: { id: { in: createdLocalityIds } } });
    }
  });

  it('1 & 2. Verifies Nanded district and Nanded taluka selection from official DB hierarchy', async () => {
    const distRes = await request(app).get(`/api/locations/districts?stateId=${mhStateId}`);
    expect(distRes.status).toBe(200);
    expect(distRes.body.data.districts.some((d: any) => d.id === nandedDistrictId && d.name === 'Nanded')).toBe(true);

    const talRes = await request(app).get(`/api/locations/subdistricts?districtId=${nandedDistrictId}`);
    expect(talRes.status).toBe(200);
    expect(talRes.body.data.subdistricts.some((s: any) => s.id === ardhapurTalukaId && s.name === 'Ardhapur')).toBe(true);
  });

  it('3. Allows posting a property with verified State + Nanded District + Ardhapur Taluka and manually entered missing Village', async () => {
    const res = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: `Farmhouse Plot in ${manualVillageName}`,
        description: 'Spacious verified parent with manually entered missing village in Nanded.',
        propertyType: 'INDEPENDENT_HOUSE',
        address: 'Near Gram Panchayat Water Tank, Main Road',
        stateId: mhStateId,
        districtId: nandedDistrictId,
        subdistrictId: ardhapurTalukaId,
        manualVillageName,
        latitude: 19.28,
        longitude: 77.35,
        monthlyRent: 11000,
        securityDeposit: 20000,
        bedrooms: 2,
        bathrooms: 2,
        area: 1200,
        furnishing: 'SEMI_FURNISHED',
        status: 'AVAILABLE',
      });

    expect(res.status).toBe(201);
    const prop = res.body.data.property;
    createdPropertyIds.push(prop.id);

    expect(prop.stateId).toBe(mhStateId);
    expect(prop.districtId).toBe(nandedDistrictId);
    expect(prop.subdistrictId).toBe(ardhapurTalukaId);
    expect(prop.manualVillageName).toBe(manualVillageName);
    expect(prop.locationVerificationStatus).toBe('UNVERIFIED');
  });

  it('4. Allows posting a PG property with manually entered missing Locality (and optional blank PIN code)', async () => {
    const res = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: `Cozy Girls PG in ${manualLocalityName}`,
        description: 'Safe co-living PG accommodation near college campus with meals and WiFi.',
        propertyType: 'PG',
        accommodationType: 'PG',
        pgGender: 'FEMALE',
        pgSharingType: 'DOUBLE',
        pgFoodIncluded: true,
        pgTotalBeds: 12,
        pgAvailableBeds: 4,
        address: 'Lane 3, Behind Arts College Road',
        stateId: mhStateId,
        districtId: nandedDistrictId,
        manualLocalityName,
        latitude: 19.16,
        longitude: 77.31,
        monthlyRent: 7500,
        securityDeposit: 7500,
        bedrooms: 1,
        bathrooms: 1,
        area: 250,
        furnishing: 'FURNISHED',
        status: 'AVAILABLE',
      });

    expect(res.status).toBe(201);
    const prop = res.body.data.property;
    createdPropertyIds.push(prop.id);

    expect(prop.districtId).toBe(nandedDistrictId);
    expect(prop.manualLocalityName).toBe(manualLocalityName);
    expect(prop.locationVerificationStatus).toBe('UNVERIFIED');
  });

  it('5. Search finds the property by exact manually entered village name', async () => {
    const res = await request(app).get(
      `/api/properties?locationText=${encodeURIComponent(manualVillageName)}`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.properties.some((p: any) => p.id === createdPropertyIds[0])).toBe(true);
  });

  it('6. Search supports partial spelling, case-insensitivity, whitespace normalization & location suggestions', async () => {
    const partialRes = await request(app).get(
      `/api/properties?locationText=${encodeURIComponent(`  pimpalgaon   missing ${uniqueTag.slice(0, 3)}  `)}`
    );
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.properties.some((p: any) => p.id === createdPropertyIds[0])).toBe(true);

    const suggestRes = await request(app).get(
      `/api/locations/search?q=${encodeURIComponent(`Pimpalgaon Missing ${uniqueTag.slice(0, 3)}`)}`
    );
    expect(suggestRes.status).toBe(200);
    expect(
      suggestRes.body.data.results.some((r: any) => r.type === 'MANUAL' && r.name === manualVillageName)
    ).toBe(true);
  });

  it('7. Search combines Nanded District + manual village correctly and excludes unrelated districts', async () => {
    const matchRes = await request(app).get(
      `/api/properties?districtId=${nandedDistrictId}&locationText=${encodeURIComponent(manualVillageName)}`
    );
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.properties.some((p: any) => p.id === createdPropertyIds[0])).toBe(true);

    const wrongDistrictRes = await request(app).get(
      `/api/properties?districtId=${puneDistrictId}&locationText=${encodeURIComponent(manualVillageName)}`
    );
    expect(wrongDistrictRes.status).toBe(200);
    expect(wrongDistrictRes.body.data.properties.some((p: any) => p.id === createdPropertyIds[0])).toBe(false);
  });

  it('8. Search combines manual locality with rent range and PG propertyType filters', async () => {
    const res = await request(app).get(
      `/api/properties?locationText=${encodeURIComponent(`shastri ext ${uniqueTag}`)}&minRent=6000&maxRent=9000&propertyType=PG`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.properties.some((p: any) => p.id === createdPropertyIds[1])).toBe(true);

    const outOfRange = await request(app).get(
      `/api/properties?locationText=${encodeURIComponent(`shastri ext ${uniqueTag}`)}&minRent=15000&propertyType=PG`
    );
    expect(outOfRange.status).toBe(200);
    expect(outOfRange.body.data.properties.some((p: any) => p.id === createdPropertyIds[1])).toBe(false);
  });

  it('10. Submitting the same manual village multiple times deduplicates into a single UnverifiedLocationEntry', async () => {
    const dupRes = await request(app)
      .post('/api/properties')
      .set('Cookie', ownerCookie)
      .send({
        title: `Second Cottage in ${manualVillageName}`,
        description: 'Duplicate manual village submission should increment submission count without creating duplicate master rows.',
        propertyType: 'VILLA',
        address: 'Plot 22, Canal Side Road',
        stateId: mhStateId,
        districtId: nandedDistrictId,
        subdistrictId: ardhapurTalukaId,
        manualVillageName: `  ${manualVillageName.toLowerCase()}  `,
        latitude: 19.281,
        longitude: 77.351,
        monthlyRent: 14000,
        securityDeposit: 25000,
        bedrooms: 3,
        bathrooms: 2,
        area: 1500,
        furnishing: 'FURNISHED',
        status: 'AVAILABLE',
      });

    expect(dupRes.status).toBe(201);
    createdPropertyIds.push(dupRes.body.data.property.id);

    const entries = await prisma.unverifiedLocationEntry.findMany({
      where: {
        level: 'VILLAGE',
        normalizedName: manualVillageName.toLowerCase(),
        districtId: nandedDistrictId,
        subdistrictId: ardhapurTalukaId,
      },
    });
    expect(entries.length).toBe(1);
    expect(entries[0].submissionCount).toBe(2);
    createdUnverifiedIds.push(entries[0].id);
  });

  it('9. Admin can review, correct spelling, approve (without fake LGD code), and audit-log manual locations while tenants are blocked (403)', async () => {
    // Tenant blocked
    const forbiddenRes = await request(app)
      .get('/api/admin/locations/unverified')
      .set('Cookie', tenantCookie);
    expect(forbiddenRes.status).toBe(403);

    // Admin lists unverified entries
    const listRes = await request(app)
      .get('/api/admin/locations/unverified?status=UNVERIFIED')
      .set('Cookie', adminCookie);
    expect(listRes.status).toBe(200);

    const targetEntry = listRes.body.data.entries.find(
      (e: any) => e.level === 'VILLAGE' && e.enteredName === manualVillageName
    );
    expect(targetEntry).toBeTruthy();
    expect(targetEntry.property).toBeTruthy();
    expect(targetEntry.districtRel?.name).toBe('Nanded');
    expect(targetEntry.subdistrictRel?.name).toBe('Ardhapur');

    // Approve with corrected spelling
    const correctedSpelling = `Pimpalgaon Verified ${uniqueTag}`;
    const approveRes = await request(app)
      .patch(`/api/admin/locations/${targetEntry.id}/verify`)
      .set('Cookie', adminCookie)
      .send({
        action: 'APPROVE',
        correctedName: correctedSpelling,
        adminNotes: 'Verified against gram panchayat record',
      });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.entry.status).toBe('APPROVED');
    expect(approveRes.body.data.entry.correctedName).toBe(correctedSpelling);
    expect(approveRes.body.data.affectedProperties).toBeGreaterThanOrEqual(2);

    const createdVillageId = approveRes.body.data.entry.matchedLocationId;
    expect(createdVillageId).toBeTruthy();
    createdVillageIds.push(createdVillageId);

    // Verify no fake LGD code was created
    const villageRow = await prisma.village.findUnique({ where: { id: createdVillageId } });
    expect(villageRow).toBeTruthy();
    expect(villageRow!.name).toBe(correctedSpelling);
    expect(villageRow!.lgdCode).toBeNull();

    // Verify both properties linked to this manual village were updated to VERIFIED and linked to the village
    const prop1 = await prisma.property.findUnique({ where: { id: createdPropertyIds[0] } });
    const propDup = await prisma.property.findUnique({ where: { id: createdPropertyIds[2] } });
    expect(prop1?.locationVerificationStatus).toBe('VERIFIED');
    expect(prop1?.villageId).toBe(createdVillageId);
    expect(propDup?.locationVerificationStatus).toBe('VERIFIED');
    expect(propDup?.villageId).toBe(createdVillageId);

    // Verify AuditLog was written
    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: 'UNVERIFIED_LOCATION',
        entityId: targetEntry.id,
        action: 'MANUAL_LOCATION_APPROVE',
      },
    });
    expect(audit).toBeTruthy();
  });
});
