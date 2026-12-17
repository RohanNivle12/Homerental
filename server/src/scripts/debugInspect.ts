import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const p = await prisma.property.findUnique({
    where: { id: '5c71e364-248b-4625-a499-195a28758b7a' },
    include: {
      owner: { select: { id: true, fullName: true, email: true, accountStatus: true } },
      stateRel: true,
      districtRel: true,
      subdistrictRel: true,
      images: true,
    },
  });
  console.log('Nanded property details:', JSON.stringify(p, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
