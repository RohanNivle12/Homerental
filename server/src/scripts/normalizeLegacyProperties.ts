import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function normalizeLegacyProperties() {
  console.log('Starting legacy property normalization...');
  const properties = await prisma.property.findMany({
    include: { stateRel: true, districtRel: true },
  });

  const states = await prisma.state.findMany();
  const districts = await prisma.district.findMany();

  let updatedCount = 0;

  for (const prop of properties) {
    let stateIdToSet = prop.stateId;
    let districtIdToSet = prop.districtId;

    // 1. Link stateId if null
    if (!stateIdToSet && prop.state) {
      const matchedState = states.find(
        (s) => s.name.toLowerCase() === prop.state.trim().toLowerCase()
      );
      if (matchedState) {
        stateIdToSet = matchedState.id;
      }
    }

    // 2. Link districtId if null
    if (!districtIdToSet && prop.city) {
      const matchedDistrict = districts.find(
        (d) =>
          d.name.toLowerCase() === prop.city.trim().toLowerCase() ||
          prop.address.toLowerCase().includes(d.name.toLowerCase()) ||
          prop.locality.toLowerCase().includes(d.name.toLowerCase())
      );
      if (matchedDistrict) {
        districtIdToSet = matchedDistrict.id;
        if (!stateIdToSet) {
          stateIdToSet = matchedDistrict.stateId;
        }
      }
    }

    if (stateIdToSet !== prop.stateId || districtIdToSet !== prop.districtId) {
      await prisma.property.update({
        where: { id: prop.id },
        data: {
          stateId: stateIdToSet || undefined,
          districtId: districtIdToSet || undefined,
        },
      });
      updatedCount++;
      console.log(`Normalized Property: "${prop.title}" -> stateId: ${stateIdToSet}, districtId: ${districtIdToSet}`);
    }
  }

  console.log(`Normalization complete. Updated ${updatedCount} properties.`);
}

normalizeLegacyProperties()
  .catch((err) => {
    console.error('Normalization error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
