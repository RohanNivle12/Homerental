import dotenv from 'dotenv';
dotenv.config();

import { prisma } from '../config/db';
import { seedLocations } from './seedLocations';
import { runMaharashtraLgdImport } from './importMaharashtraLgd';
import { ensureAdminAccount } from '../utils/adminBootstrap';

export const DEFAULT_AMENITIES = [
  { name: 'WiFi', iconKey: 'wifi', category: 'CONNECTIVITY' },
  { name: 'Air Conditioning', iconKey: 'wind', category: 'COMFORT' },
  { name: 'Parking', iconKey: 'car', category: 'FACILITY' },
  { name: 'Power Backup', iconKey: 'zap', category: 'UTILITY' },
  { name: 'Lift / Elevator', iconKey: 'arrow-up-circle', category: 'FACILITY' },
  { name: '24x7 Security', iconKey: 'shield-check', category: 'SECURITY' },
  { name: 'CCTV Surveillance', iconKey: 'video', category: 'SECURITY' },
  { name: '24x7 Water Supply', iconKey: 'droplets', category: 'UTILITY' },
  { name: 'Modular Kitchen', iconKey: 'utensils', category: 'INTERIOR' },
  { name: 'Geyser', iconKey: 'flame', category: 'UTILITY' },
  { name: 'Washing Machine', iconKey: 'refresh-cw', category: 'APPLIANCE' },
  { name: 'Balcony', iconKey: 'sun', category: 'FEATURE' },
  { name: 'Gymnasium', iconKey: 'dumbbell', category: 'LIFESTYLE' },
  { name: 'Swimming Pool', iconKey: 'waves', category: 'LIFESTYLE' },
  { name: 'Meals Included', iconKey: 'coffee', category: 'PG' },
];

export async function seedAmenitiesIdempotent(): Promise<number> {
  let count = 0;
  for (const am of DEFAULT_AMENITIES) {
    await prisma.amenity.upsert({
      where: { name: am.name },
      update: { iconKey: am.iconKey, category: am.category },
      create: am,
    });
    count++;
  }
  return count;
}

export async function seedProductionDatabase(options?: { requireAdminPassword?: boolean }) {
  console.log('=== HomeFinder Safe Production Database Seeding ===');

  await seedLocations();
  const mhSummary = await runMaharashtraLgdImport();
  const amenitiesCount = await seedAmenitiesIdempotent();
  const adminRes = await ensureAdminAccount({
    requirePassword: options?.requireAdminPassword ?? true,
  });

  const [states, districts, subdistricts, villages, localities, pincodes] = await Promise.all([
    prisma.state.count({ where: { isActive: true } }),
    prisma.district.count({ where: { isActive: true } }),
    prisma.subdistrict.count({ where: { isActive: true } }),
    prisma.village.count({ where: { isActive: true } }),
    prisma.locality.count({ where: { isActive: true } }),
    prisma.pincodeDirectory.count(),
  ]);

  console.log('Production seed finished safely (all existing records preserved):', {
    states,
    districts,
    subdistricts,
    villages,
    localities,
    pincodes,
    amenities: amenitiesCount,
    mhDistrictsProcessed: mhSummary.districtsProcessed,
    mhTalukasProcessed: mhSummary.talukasProcessed,
    adminStatus: `${adminRes.action} (${adminRes.email})`,
  });
}

if (require.main === module) {
  seedProductionDatabase({ requireAdminPassword: true })
    .then(async () => {
      await prisma.$disconnect();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Production seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
