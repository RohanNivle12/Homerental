import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const mh = await prisma.state.findUnique({ where: { code: 'MH' } });
  if (!mh) throw new Error('Maharashtra state missing in DB');

  const districts = await prisma.district.findMany({
    where: { stateId: mh.id },
    include: {
      subdistricts: {
        where: { isActive: true },
        include: {
          _count: { select: { villages: { where: { isActive: true } } } },
        },
      },
    },
    orderBy: [{ region: 'asc' }, { name: 'asc' }],
  });

  const regionsSummary: Record<string, { districts: number; talukas: number }> = {};
  let verifiedDistrictCodes = 0;
  let unverifiedDistrictCodes = 0;
  let verifiedTalukaCodes = 0;
  let unverifiedTalukaCodes = 0;
  let talukasWithVillages = 0;
  let talukasWithoutVillages = 0;

  for (const d of districts) {
    const reg = d.region || 'Unassigned';
    if (!regionsSummary[reg]) regionsSummary[reg] = { districts: 0, talukas: 0 };
    regionsSummary[reg].districts++;
    regionsSummary[reg].talukas += d.subdistricts.length;

    if (d.lgdCode) verifiedDistrictCodes++;
    else unverifiedDistrictCodes++;

    for (const t of d.subdistricts) {
      if (t.lgdCode) verifiedTalukaCodes++;
      else unverifiedTalukaCodes++;
      if (t._count.villages > 0) talukasWithVillages++;
      else talukasWithoutVillages++;
    }
  }

  const totalVillages = await prisma.village.count({
    where: { subdistrict: { district: { stateId: mh.id } }, isActive: true },
  });
  const verifiedVillageCodes = await prisma.village.count({
    where: { subdistrict: { district: { stateId: mh.id } }, isActive: true, lgdCode: { not: null } },
  });
  const localitiesCount = await prisma.locality.count({
    where: { district: { stateId: mh.id }, isActive: true },
  });

  const unverifiedTalukas = await prisma.subdistrict.findMany({
    where: { district: { stateId: mh.id }, isActive: true, lgdCode: null },
    include: { district: { select: { name: true } }, _count: { select: { properties: true, villages: true } } },
  });

  console.log('=== MAHARASHTRA LGD VALIDATION REPORT ===');
  console.log('State:', mh.name, `(code=${mh.code}, lgdCode=${mh.lgdCode})`);
  console.log('Regions breakdown:', regionsSummary);
  console.log(`Districts: ${districts.length} total (${verifiedDistrictCodes} verified LGD codes, ${unverifiedDistrictCodes} null)`);
  console.log(`Active Talukas: ${verifiedTalukaCodes + unverifiedTalukaCodes} total (${verifiedTalukaCodes} verified LGD codes, ${unverifiedTalukaCodes} null)`);
  if (unverifiedTalukas.length > 0) {
    console.log('Unverified/Extra Active Talukas:', unverifiedTalukas.map(t => `${t.district.name} -> ${t.name} (id=${t.id}, props=${t._count.properties}, villages=${t._count.villages})`));
  }
  console.log(`Talukas with villages: ${talukasWithVillages}, without villages: ${talukasWithoutVillages}`);
  console.log(`Villages: ${totalVillages} total (${verifiedVillageCodes} verified LGD codes, ${totalVillages - verifiedVillageCodes} urban/local unverified null)`);
  console.log(`Verified Urban Localities: ${localitiesCount}`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
