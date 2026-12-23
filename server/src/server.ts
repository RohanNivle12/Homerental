import dotenv from 'dotenv';
dotenv.config();

import app from './app';
import { prisma } from './config/db';
import { ensureAdminAccount } from './utils/adminBootstrap';
import { seedLocations } from './scripts/seedLocations';
import { runMaharashtraLgdImport } from './scripts/importMaharashtraLgd';
import { seedAmenitiesIdempotent } from './scripts/seedProduction';

const PORT = process.env.PORT || 5000;

async function bootstrap() {
  try {
    // Verify database connectivity
    await prisma.$connect();
    console.log('✓ Successfully connected to HomeFinder database.');

    // Safe idempotent startup bootstrap for empty production DBs & env-configured Admin
    if (process.env.ADMIN_INITIAL_PASSWORD) {
      await ensureAdminAccount({ requirePassword: false });
    }

    const [stateCount, amenityCount] = await Promise.all([
      prisma.state.count(),
      prisma.amenity.count(),
    ]);

    if (stateCount === 0) {
      console.log('[Bootstrap] Location tables empty; running safe initial location import...');
      await seedLocations();
      await runMaharashtraLgdImport();
    }
    if (amenityCount === 0) {
      await seedAmenitiesIdempotent();
    }

    app.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`🚀 HomeFinder API Server is running on port ${PORT}`);
      console.log(`📚 Swagger API Docs: http://localhost:${PORT}/api/docs`);
      console.log(`❤️  Health Check:     http://localhost:${PORT}/api/health`);
      console.log(`===============================================`);
    });
  } catch (error) {
    console.error('Failed to initialize server:', error);
    process.exit(1);
  }
}

bootstrap();
