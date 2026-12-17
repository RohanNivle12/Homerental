import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const NANDED_TALUKAS = [
  {
    name: 'Nanded',
    villages: [
      { name: 'Nanded City', isUrban: true },
      { name: 'Nanded Waghala', isUrban: true },
      { name: 'CIDCO', isUrban: true },
      { name: 'Taroda', isUrban: true },
      { name: 'Vishnupuri', isUrban: true },
      { name: 'Anand Nagar', isUrban: true },
      { name: 'Workshop', isUrban: true },
      { name: 'Dhanegaon', isUrban: false },
      { name: 'Wasarni', isUrban: false },
      { name: 'Tugaon', isUrban: false },
    ],
  },
  {
    name: 'Ardhapur',
    villages: [
      { name: 'Ardhapur', isUrban: true },
      { name: 'Dabhad', isUrban: false },
      { name: 'Malegaon', isUrban: false },
      { name: 'Loni', isUrban: false },
      { name: 'Pangri', isUrban: false },
    ],
  },
  {
    name: 'Bhokar',
    villages: [
      { name: 'Bhokar', isUrban: true },
      { name: 'Matul', isUrban: false },
      { name: 'Pardi', isUrban: false },
      { name: 'Kini', isUrban: false },
      { name: 'Somthana', isUrban: false },
    ],
  },
  {
    name: 'Biloli',
    villages: [
      { name: 'Biloli', isUrban: true },
      { name: 'Kundalwadi', isUrban: true },
      { name: 'Badur', isUrban: false },
      { name: 'Dhangarwadi', isUrban: false },
      { name: 'Kasrali', isUrban: false },
    ],
  },
  {
    name: 'Deglur',
    villages: [
      { name: 'Deglur', isUrban: true },
      { name: 'Karadkhed', isUrban: false },
      { name: 'Shahapur', isUrban: false },
      { name: 'Hanegaon', isUrban: false },
      { name: 'Benzarga', isUrban: false },
    ],
  },
  {
    name: 'Dharmabad',
    villages: [
      { name: 'Dharmabad', isUrban: true },
      { name: 'Karegaon', isUrban: false },
      { name: 'Chincholi', isUrban: false },
      { name: 'Patoda', isUrban: false },
      { name: 'Samapur', isUrban: false },
    ],
  },
  {
    name: 'Hadgaon',
    villages: [
      { name: 'Hadgaon', isUrban: true },
      { name: 'Tamsa', isUrban: true },
      { name: 'Nivgha', isUrban: false },
      { name: 'Pardi', isUrban: false },
      { name: 'Rohi', isUrban: false },
    ],
  },
  {
    name: 'Himayatnagar',
    villages: [
      { name: 'Himayatnagar', isUrban: true },
      { name: 'Sarsam', isUrban: false },
      { name: 'Parmeshwar', isUrban: false },
      { name: 'Wadhona', isUrban: false },
      { name: 'Siranjani', isUrban: false },
    ],
  },
  {
    name: 'Kandhar',
    villages: [
      { name: 'Kandhar', isUrban: true },
      { name: 'Barul', isUrban: false },
      { name: 'Usman Nagar', isUrban: false },
      { name: 'Kurula', isUrban: false },
      { name: 'Shekapur', isUrban: false },
    ],
  },
  {
    name: 'Kinwat',
    villages: [
      { name: 'Kinwat', isUrban: true },
      { name: 'Bodhadi', isUrban: true },
      { name: 'Mandvi', isUrban: false },
      { name: 'Shivani', isUrban: false },
      { name: 'Jaldhara', isUrban: false },
    ],
  },
  {
    name: 'Loha',
    villages: [
      { name: 'Loha', isUrban: true },
      { name: 'Malakoli', isUrban: false },
      { name: 'Pokharni', isUrban: false },
      { name: 'Sonkhed', isUrban: false },
      { name: 'Betmogra', isUrban: false },
    ],
  },
  {
    name: 'Mahur',
    villages: [
      { name: 'Mahur', isUrban: true },
      { name: 'Vanu Tanda', isUrban: false },
      { name: 'Sindkhed', isUrban: false },
      { name: 'Wai', isUrban: false },
      { name: 'Anjankhed', isUrban: false },
    ],
  },
  {
    name: 'Mudkhed',
    villages: [
      { name: 'Mudkhed', isUrban: true },
      { name: 'Mugat', isUrban: false },
      { name: 'Rohi', isUrban: false },
      { name: 'Barad', isUrban: false },
      { name: 'Chikala', isUrban: false },
    ],
  },
  {
    name: 'Mukhed',
    villages: [
      { name: 'Mukhed', isUrban: true },
      { name: 'Jambhali', isUrban: false },
      { name: 'Chandola', isUrban: false },
      { name: 'Bhingoli', isUrban: false },
      { name: 'Ravankola', isUrban: false },
    ],
  },
  {
    name: 'Naigaon',
    villages: [
      { name: 'Naigaon', isUrban: true },
      { name: 'Kahala', isUrban: false },
      { name: 'Narangal', isUrban: false },
      { name: 'Manjram', isUrban: false },
      { name: 'Sujlegaon', isUrban: false },
    ],
  },
  {
    name: 'Umri',
    villages: [
      { name: 'Umri', isUrban: true },
      { name: 'Golegaon', isUrban: false },
      { name: 'Somthana', isUrban: false },
      { name: 'Beldara', isUrban: false },
      { name: 'Hunda', isUrban: false },
    ],
  },
];

const NANDED_PINCODES = [
  { pincode: '431601', officeName: 'Nanded H.O', taluk: 'Nanded', latitude: 19.1558, longitude: 77.3168 },
  { pincode: '431602', officeName: 'Nanded City', taluk: 'Nanded', latitude: 19.1620, longitude: 77.3190 },
  { pincode: '431603', officeName: 'CIDCO Nanded', taluk: 'Nanded', latitude: 19.1764, longitude: 77.3082 },
  { pincode: '431604', officeName: 'Taroda Nanded', taluk: 'Nanded', latitude: 19.1820, longitude: 77.2950 },
  { pincode: '431605', officeName: 'Vishnupuri Nanded', taluk: 'Nanded', latitude: 19.1170, longitude: 77.2910 },
  { pincode: '431606', officeName: 'Nanded Waghala', taluk: 'Nanded', latitude: 19.1600, longitude: 77.3100 },
  { pincode: '431701', officeName: 'Mukhed S.O', taluk: 'Mukhed', latitude: 18.7180, longitude: 77.3680 },
  { pincode: '431703', officeName: 'Dharmabad S.O', taluk: 'Dharmabad', latitude: 18.9050, longitude: 77.8500 },
  { pincode: '431707', officeName: 'Kandhar S.O', taluk: 'Kandhar', latitude: 18.8950, longitude: 77.1950 },
  { pincode: '431708', officeName: 'Loha S.O', taluk: 'Loha', latitude: 18.9550, longitude: 77.1250 },
  { pincode: '431710', officeName: 'Biloli S.O', taluk: 'Biloli', latitude: 18.7750, longitude: 77.7450 },
  { pincode: '431715', officeName: 'Mudkhed S.O', taluk: 'Mudkhed', latitude: 19.1680, longitude: 77.5180 },
  { pincode: '431717', officeName: 'Deglur S.O', taluk: 'Deglur', latitude: 18.5550, longitude: 77.5850 },
  { pincode: '431741', officeName: 'Ardhapur S.O', taluk: 'Ardhapur', latitude: 19.2780, longitude: 77.3980 },
  { pincode: '431804', officeName: 'Kinwat S.O', taluk: 'Kinwat', latitude: 19.6350, longitude: 78.2050 },
];

async function seedNanded() {
  console.log('Seeding Nanded Administrative Hierarchy...');

  // 1. Ensure Maharashtra state exists
  let state = await prisma.state.findFirst({ where: { name: 'Maharashtra' } });
  if (!state) {
    state = await prisma.state.create({
      data: { code: 'MH', name: 'Maharashtra', type: 'STATE' },
    });
  }

  // 2. Ensure Nanded district exists
  let district = await prisma.district.findFirst({
    where: { stateId: state.id, name: 'Nanded' },
  });
  if (!district) {
    district = await prisma.district.create({
      data: {
        stateId: state.id,
        name: 'Nanded',
        headquarters: 'Nanded',
      },
    });
  }

  console.log(`District Nanded ID: ${district.id}`);

  // 3. Upsert all 16 Talukas/Subdistricts
  for (const talukaData of NANDED_TALUKAS) {
    let subdistrict = await prisma.subdistrict.findFirst({
      where: { districtId: district.id, name: talukaData.name },
    });

    if (!subdistrict) {
      subdistrict = await prisma.subdistrict.create({
        data: {
          districtId: district.id,
          name: talukaData.name,
        },
      });
      console.log(`Created Subdistrict: ${talukaData.name} (${subdistrict.id})`);
    } else {
      console.log(`Existing Subdistrict: ${talukaData.name} (${subdistrict.id})`);
    }

    // 4. Upsert Villages/Settlements
    for (const vData of talukaData.villages) {
      const existingVillage = await prisma.village.findFirst({
        where: { subdistrictId: subdistrict.id, name: vData.name },
      });

      if (!existingVillage) {
        await prisma.village.create({
          data: {
            subdistrictId: subdistrict.id,
            name: vData.name,
            isUrban: vData.isUrban,
          },
        });
      }
    }
  }

  // 5. Upsert PIN codes
  for (const pinData of NANDED_PINCODES) {
    const existing = await prisma.pincodeDirectory.findFirst({
      where: { pincode: pinData.pincode, districtName: 'Nanded' },
    });

    if (!existing) {
      await prisma.pincodeDirectory.create({
        data: {
          pincode: pinData.pincode,
          officeName: pinData.officeName,
          taluk: pinData.taluk,
          districtName: 'Nanded',
          stateName: 'Maharashtra',
          latitude: pinData.latitude,
          longitude: pinData.longitude,
        },
      });
    }
  }

  // 6. Link any existing properties in Nanded to the Nanded taluka if subdistrictId is null
  const nandedTaluka = await prisma.subdistrict.findFirst({
    where: { districtId: district.id, name: 'Nanded' },
  });

  if (nandedTaluka) {
    const updatedProps = await prisma.property.updateMany({
      where: {
        districtId: district.id,
        subdistrictId: null,
      },
      data: {
        subdistrictId: nandedTaluka.id,
      },
    });
    console.log(`Updated ${updatedProps.count} existing Nanded properties with default subdistrictId.`);
  }

  console.log('Successfully seeded Nanded administrative hierarchy!');
}

seedNanded()
  .catch((err) => {
    console.error('Error seeding Nanded:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
