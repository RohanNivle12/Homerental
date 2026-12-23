import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface RawVillage {
  name: string;
  nameLocal?: string | null;
  lgdCode?: string | null;
  lgdFullCode?: string | null;
  census2011Code?: string | null;
  isUrban?: boolean;
  isActive?: boolean;
}

interface RawTaluka {
  name: string;
  nameLocal?: string | null;
  lgdCode?: string | null;
  lgdFullCode?: string | null;
  census2011Code?: string | null;
  aliases?: string[];
  isActive?: boolean;
  villages?: RawVillage[];
}

interface RawDistrict {
  name: string;
  nameLocal?: string | null;
  headquarters?: string | null;
  region: string;
  lgdCode?: string | null;
  lgdFullCode?: string | null;
  census2011Code?: string | null;
  aliases?: string[];
  isActive?: boolean;
  talukas: RawTaluka[];
}

interface RawLocality {
  districtLgd: string;
  talukaLgd: string | null;
  name: string;
  pincode?: string | null;
}

interface MaharashtraDataset {
  metadata: {
    stateCode: string;
    stateLgdCode: string;
    stateName: string;
    stateNameLocal: string;
    source: string;
    verifiedAt: string;
    totalRegions: number;
    totalDistricts: number;
    totalTalukas: number;
  };
  regions: string[];
  districts: RawDistrict[];
  localities: RawLocality[];
}

export interface ImportSummary {
  stateId: string;
  districtsProcessed: number;
  districtsCreated: number;
  districtsUpdated: number;
  talukasProcessed: number;
  talukasCreated: number;
  talukasUpdated: number;
  villagesCreated: number;
  villagesUpdated: number;
  localitiesProcessed: number;
  legacyPropertiesLinked: number;
}

export async function runMaharashtraLgdImport(): Promise<ImportSummary> {
  const distDataPath = path.resolve(__dirname, '../data/maharashtraLgdData.json');
  const srcFallbackPath = path.resolve(__dirname, '../../src/data/maharashtraLgdData.json');
  const dataPath = fs.existsSync(distDataPath) ? distDataPath : srcFallbackPath;
  const raw = fs.readFileSync(dataPath, 'utf8');
  const dataset: MaharashtraDataset = JSON.parse(raw);

  const summary: ImportSummary = {
    stateId: '',
    districtsProcessed: 0,
    districtsCreated: 0,
    districtsUpdated: 0,
    talukasProcessed: 0,
    talukasCreated: 0,
    talukasUpdated: 0,
    villagesCreated: 0,
    villagesUpdated: 0,
    localitiesProcessed: 0,
    legacyPropertiesLinked: 0,
  };

  // 1. Ensure Maharashtra State exists with LGD Code 27
  const state = await prisma.state.upsert({
    where: { code: dataset.metadata.stateCode },
    update: {
      name: dataset.metadata.stateName,
      nameLocal: dataset.metadata.stateNameLocal,
      lgdCode: dataset.metadata.stateLgdCode,
      type: 'STATE',
      isActive: true,
    },
    create: {
      code: dataset.metadata.stateCode,
      lgdCode: dataset.metadata.stateLgdCode,
      name: dataset.metadata.stateName,
      nameLocal: dataset.metadata.stateNameLocal,
      type: 'STATE',
      isActive: true,
    },
  });
  summary.stateId = state.id;

  const districtIdByLgd = new Map<string, string>();
  const talukaIdByLgd = new Map<string, string>();

  // 2. Process each District + its Talukas inside an atomic transaction per district
  for (const distData of dataset.districts) {
    await prisma.$transaction(
      async (tx) => {
        const candidateNames = [distData.name, ...(distData.aliases || [])];
        let existingDistrict = null;

        if (distData.lgdCode) {
          existingDistrict = await tx.district.findFirst({
            where: { stateId: state.id, lgdCode: distData.lgdCode },
          });
        }

        if (!existingDistrict) {
          existingDistrict = await tx.district.findFirst({
            where: {
              stateId: state.id,
              name: { in: candidateNames },
            },
          });
        }

        const aliasesString = (distData.aliases || []).length > 0 ? distData.aliases!.join('|') : null;
        let districtId: string;

        if (existingDistrict) {
          const updated = await tx.district.update({
            where: { id: existingDistrict.id },
            data: {
              name: distData.name,
              nameLocal: distData.nameLocal || null,
              headquarters: distData.headquarters || existingDistrict.headquarters || distData.name,
              region: distData.region,
              lgdCode: distData.lgdCode || null,
              lgdFullCode: distData.lgdFullCode || null,
              census2011Code: distData.census2011Code || null,
              aliases: aliasesString,
              isActive: distData.isActive ?? true,
            },
          });
          districtId = updated.id;
          summary.districtsUpdated++;
        } else {
          const created = await tx.district.create({
            data: {
              stateId: state.id,
              name: distData.name,
              nameLocal: distData.nameLocal || null,
              headquarters: distData.headquarters || distData.name,
              region: distData.region,
              lgdCode: distData.lgdCode || null,
              lgdFullCode: distData.lgdFullCode || null,
              census2011Code: distData.census2011Code || null,
              aliases: aliasesString,
              isActive: distData.isActive ?? true,
            },
          });
          districtId = created.id;
          summary.districtsCreated++;
        }

        summary.districtsProcessed++;
        if (distData.lgdCode) {
          districtIdByLgd.set(distData.lgdCode, districtId);
        }

        // Special handling for Mumbai City (LGD 482): mark non-LGD rural placeholder 'South Mumbai' inactive if it exists with 0 LGD code
        if (distData.lgdCode === '482') {
          await tx.subdistrict.updateMany({
            where: { districtId, lgdCode: null },
            data: { isActive: false },
          });
        }

        // Process Talukas for this District
        const existingSubdistricts = await tx.subdistrict.findMany({
          where: { districtId },
        });

        for (const tData of distData.talukas) {
          const tCandidates = [tData.name, ...(tData.aliases || [])].map((n) => n.toLowerCase());
          let existingTaluka = existingSubdistricts.find(
            (s) => tData.lgdCode && s.lgdCode === tData.lgdCode
          );
          if (!existingTaluka) {
            existingTaluka = existingSubdistricts.find((s) =>
              tCandidates.includes(s.name.toLowerCase())
            );
          }

          const tAliases = (tData.aliases || []).length > 0 ? tData.aliases!.join('|') : null;
          let talukaId: string;

          if (existingTaluka) {
            const updatedT = await tx.subdistrict.update({
              where: { id: existingTaluka.id },
              data: {
                name: tData.name,
                nameLocal: tData.nameLocal || null,
                lgdCode: tData.lgdCode || null,
                lgdFullCode: tData.lgdFullCode || null,
                census2011Code: tData.census2011Code || null,
                aliases: tAliases,
                isActive: tData.isActive ?? true,
              },
            });
            talukaId = updatedT.id;
            summary.talukasUpdated++;
          } else {
            const createdT = await tx.subdistrict.create({
              data: {
                districtId,
                name: tData.name,
                nameLocal: tData.nameLocal || null,
                lgdCode: tData.lgdCode || null,
                lgdFullCode: tData.lgdFullCode || null,
                census2011Code: tData.census2011Code || null,
                aliases: tAliases,
                isActive: tData.isActive ?? true,
              },
            });
            talukaId = createdT.id;
            summary.talukasCreated++;
          }

          summary.talukasProcessed++;
          if (tData.lgdCode) {
            talukaIdByLgd.set(tData.lgdCode, talukaId);
          }

          // Merge any duplicate alias taluka rows (e.g. Maval vs Mawal) cleanly without losing properties/villages
          const duplicateAliases = existingSubdistricts.filter(
            (s) => s.id !== talukaId && tCandidates.includes(s.name.toLowerCase()) && !s.lgdCode
          );
          for (const dup of duplicateAliases) {
            await tx.property.updateMany({
              where: { subdistrictId: dup.id },
              data: { subdistrictId: talukaId },
            });
            await tx.locality.updateMany({
              where: { subdistrictId: dup.id },
              data: { subdistrictId: talukaId },
            });
            await tx.village.updateMany({
              where: { subdistrictId: dup.id },
              data: { subdistrictId: talukaId },
            });
            await tx.subdistrict.delete({ where: { id: dup.id } });
          }

          // Process Verified Villages (batch-wise diffing against existing records in this taluka)
          if (tData.villages && tData.villages.length > 0) {
            const existingVillages = await tx.village.findMany({
              where: { subdistrictId: talukaId },
            });
            const byLgd = new Map(
              existingVillages.filter((v) => v.lgdCode).map((v) => [v.lgdCode!, v])
            );
            const byName = new Map(
              existingVillages.map((v) => [v.name.toLowerCase(), v])
            );

            const toCreate: Array<{
              subdistrictId: string;
              name: string;
              nameLocal: string | null;
              lgdCode: string | null;
              lgdFullCode: string | null;
              census2011Code: string | null;
              isUrban: boolean;
              isActive: boolean;
            }> = [];

            for (const vData of tData.villages) {
              const match =
                (vData.lgdCode ? byLgd.get(vData.lgdCode) : undefined) ||
                byName.get(vData.name.toLowerCase());

              if (match) {
                // Only update if metadata changed
                if (
                  match.name !== vData.name ||
                  match.lgdCode !== (vData.lgdCode || null) ||
                  match.nameLocal !== (vData.nameLocal || null)
                ) {
                  await tx.village.update({
                    where: { id: match.id },
                    data: {
                      name: vData.name,
                      nameLocal: vData.nameLocal || null,
                      lgdCode: vData.lgdCode || null,
                      lgdFullCode: vData.lgdFullCode || null,
                      census2011Code: vData.census2011Code || null,
                      isUrban: vData.isUrban ?? match.isUrban,
                      isActive: vData.isActive ?? true,
                    },
                  });
                  summary.villagesUpdated++;
                }
              } else {
                toCreate.push({
                  subdistrictId: talukaId,
                  name: vData.name,
                  nameLocal: vData.nameLocal || null,
                  lgdCode: vData.lgdCode || null,
                  lgdFullCode: vData.lgdFullCode || null,
                  census2011Code: vData.census2011Code || null,
                  isUrban: vData.isUrban ?? false,
                  isActive: vData.isActive ?? true,
                });
              }
            }

            if (toCreate.length > 0) {
              await tx.village.createMany({
                data: toCreate,
                skipDuplicates: true,
              });
              summary.villagesCreated += toCreate.length;
            }
          }
        }
      },
      { timeout: 60000 }
    );
  }

  // 3. Import Verified Urban Localities
  if (dataset.localities && dataset.localities.length > 0) {
    for (const loc of dataset.localities) {
      const districtId = districtIdByLgd.get(loc.districtLgd);
      if (!districtId) continue;
      const subdistrictId = loc.talukaLgd ? talukaIdByLgd.get(loc.talukaLgd) || null : null;

      await prisma.locality.upsert({
        where: {
          districtId_name: {
            districtId,
            name: loc.name,
          },
        },
        update: {
          subdistrictId,
          pincode: loc.pincode || null,
          isVerified: true,
          isActive: true,
        },
        create: {
          districtId,
          subdistrictId,
          name: loc.name,
          pincode: loc.pincode || null,
          isVerified: true,
          isActive: true,
        },
      });
      summary.localitiesProcessed++;
    }
  }

  // 4. Safe Legacy Property Link Normalization for Maharashtra
  const mhProperties = await prisma.property.findMany({
    where: {
      OR: [{ stateId: state.id }, { state: { contains: 'Maharashtra' } }],
    },
    select: {
      id: true,
      state: true,
      city: true,
      locality: true,
      stateId: true,
      districtId: true,
      subdistrictId: true,
      localityId: true,
    },
  });

  const allMhDistricts = await prisma.district.findMany({
    where: { stateId: state.id },
    include: { subdistricts: true, localities: true },
  });

  for (const prop of mhProperties) {
    const updates: any = {};
    if (!prop.stateId) updates.stateId = state.id;

    // Match district if missing
    let matchedDist = prop.districtId
      ? allMhDistricts.find((d) => d.id === prop.districtId)
      : undefined;

    if (!matchedDist && prop.city) {
      const cLower = prop.city.toLowerCase().trim();
      matchedDist = allMhDistricts.find(
        (d) =>
          d.name.toLowerCase() === cLower ||
          (d.aliases && d.aliases.toLowerCase().split('|').includes(cLower))
      );
      if (matchedDist) updates.districtId = matchedDist.id;
    }

    // Match localityId if missing and matched in Locality directory
    if (matchedDist && !prop.localityId && prop.locality) {
      const locLower = prop.locality.toLowerCase().trim();
      const matchedLoc = matchedDist.localities.find(
        (l) => l.name.toLowerCase() === locLower
      );
      if (matchedLoc) {
        updates.localityId = matchedLoc.id;
        if (!prop.subdistrictId && matchedLoc.subdistrictId) {
          updates.subdistrictId = matchedLoc.subdistrictId;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await prisma.property.update({
        where: { id: prop.id },
        data: updates,
      });
      summary.legacyPropertiesLinked++;
    }
  }

  return summary;
}

if (require.main === module) {
  runMaharashtraLgdImport()
    .then((summary) => {
      console.log('✓ Maharashtra LGD Import Complete:', JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error('✗ Maharashtra LGD Import Failed:', err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
