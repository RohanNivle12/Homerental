import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';

export const getStates = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const states = await prisma.state.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        lgdCode: true,
        name: true,
        nameLocal: true,
        type: true,
        _count: {
          select: { districts: true, properties: true },
        },
      },
    });

    res.set('Cache-Control', 'public, max-age=300');
    res.status(200).json({
      success: true,
      data: { states },
    });
  } catch (error) {
    next(error);
  }
};

export const getDistricts = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { stateId, stateCode, region, includeInactive } = req.query;

    const where: any = {};
    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    if (stateId) {
      where.stateId = String(stateId).trim();
    } else if (stateCode) {
      const state = await prisma.state.findUnique({
        where: { code: String(stateCode).toUpperCase().trim() },
      });
      if (state) {
        where.stateId = state.id;
      }
    }

    if (region) {
      where.region = String(region).trim();
    }

    const districts = await prisma.district.findMany({
      where,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        stateId: true,
        name: true,
        nameLocal: true,
        headquarters: true,
        region: true,
        lgdCode: true,
        lgdFullCode: true,
        census2011Code: true,
        aliases: true,
        isActive: true,
        _count: {
          select: { subdistricts: { where: { isActive: true } }, properties: true },
        },
      },
    });

    res.set('Cache-Control', 'public, max-age=300');
    res.status(200).json({
      success: true,
      data: { districts },
    });
  } catch (error) {
    next(error);
  }
};

export const getSubdistricts = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { districtId, includeInactive } = req.query;

    if (!districtId) {
      res.status(400).json({
        success: false,
        message: 'districtId query parameter is required',
      });
      return;
    }

    const where: any = { districtId: String(districtId).trim() };
    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    const subdistricts = await prisma.subdistrict.findMany({
      where,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        districtId: true,
        name: true,
        nameLocal: true,
        lgdCode: true,
        lgdFullCode: true,
        census2011Code: true,
        aliases: true,
        isActive: true,
        _count: {
          select: { villages: { where: { isActive: true } }, properties: true },
        },
      },
    });

    res.set('Cache-Control', 'public, max-age=300');
    res.status(200).json({
      success: true,
      data: { subdistricts },
    });
  } catch (error) {
    next(error);
  }
};

export const getVillages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { subdistrictId, districtId, includeInactive } = req.query;

    const where: any = {};
    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    if (subdistrictId) {
      where.subdistrictId = String(subdistrictId).trim();
    } else if (districtId) {
      where.subdistrict = { districtId: String(districtId).trim(), isActive: true };
    } else {
      res.status(400).json({
        success: false,
        message: 'subdistrictId or districtId query parameter is required',
      });
      return;
    }

    const villages = await prisma.village.findMany({
      where,
      orderBy: [{ isUrban: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        subdistrictId: true,
        name: true,
        nameLocal: true,
        lgdCode: true,
        lgdFullCode: true,
        census2011Code: true,
        isUrban: true,
        isActive: true,
        _count: {
          select: { properties: true },
        },
      },
    });

    res.set('Cache-Control', 'public, max-age=300');
    res.status(200).json({
      success: true,
      data: { villages },
    });
  } catch (error) {
    next(error);
  }
};

export const getLocalities = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { districtId, subdistrictId, villageId } = req.query;

    if (!districtId && !subdistrictId && !villageId) {
      res.status(400).json({
        success: false,
        message: 'districtId, subdistrictId, or villageId query parameter is required',
      });
      return;
    }

    const where: any = { isActive: true };
    if (districtId) where.districtId = String(districtId).trim();
    if (subdistrictId) where.subdistrictId = String(subdistrictId).trim();
    if (villageId) where.villageId = String(villageId).trim();

    const localities = await prisma.locality.findMany({
      where,
      orderBy: { name: 'asc' },
      select: {
        id: true,
        districtId: true,
        subdistrictId: true,
        villageId: true,
        name: true,
        pincode: true,
        isVerified: true,
      },
    });

    res.set('Cache-Control', 'public, max-age=300');
    res.status(200).json({
      success: true,
      data: { localities },
    });
  } catch (error) {
    next(error);
  }
};

export const searchLocations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = String(req.query.q || '').trim().replace(/\s+/g, ' ');

    if (query.length < 2) {
      res.status(200).json({
        success: true,
        data: { results: [] },
      });
      return;
    }

    // Parallel search across hierarchy levels (including aliases, localities, and user-entered manual locations)
    const [villages, subdistricts, districts, states, localities, pincodes, manualEntries] = await Promise.all([
      prisma.village.findMany({
        where: { name: { contains: query }, isActive: true },
        take: 8,
        include: {
          subdistrict: {
            include: {
              district: {
                include: { state: true },
              },
            },
          },
        },
      }),
      prisma.subdistrict.findMany({
        where: {
          isActive: true,
          OR: [{ name: { contains: query } }, { aliases: { contains: query } }],
        },
        take: 6,
        include: {
          district: {
            include: { state: true },
          },
        },
      }),
      prisma.district.findMany({
        where: {
          isActive: true,
          OR: [{ name: { contains: query } }, { aliases: { contains: query } }],
        },
        take: 6,
        include: { state: true },
      }),
      prisma.state.findMany({
        where: { name: { contains: query }, isActive: true },
        take: 4,
      }),
      prisma.locality.findMany({
        where: { name: { contains: query }, isActive: true },
        take: 6,
        include: {
          district: { include: { state: true } },
          subdistrict: true,
        },
      }),
      prisma.pincodeDirectory.findMany({
        where: {
          OR: [
            { pincode: { startsWith: query } },
            { officeName: { contains: query } },
          ],
        },
        take: 6,
      }),
      prisma.unverifiedLocationEntry.findMany({
        where: {
          status: { in: ['UNVERIFIED', 'APPROVED'] },
          OR: [
            { enteredName: { contains: query } },
            { correctedName: { contains: query } },
            { normalizedName: { contains: query.toLowerCase() } },
          ],
        },
        include: {
          stateRel: { select: { id: true, name: true } },
          districtRel: { select: { id: true, name: true } },
          subdistrictRel: { select: { id: true, name: true } },
        },
        orderBy: [{ submissionCount: 'desc' }, { updatedAt: 'desc' }],
        take: 8,
      }),
    ]);

    const results = [
      ...localities.map((l) => ({
        type: 'LOCALITY',
        id: l.id,
        name: l.name,
        breadcrumb: `${l.name}, ${l.subdistrict ? `${l.subdistrict.name}, ` : ''}${l.district.name}, ${l.district.state.name}`,
        stateId: l.district.state.id,
        stateName: l.district.state.name,
        districtId: l.district.id,
        districtName: l.district.name,
        subdistrictId: l.subdistrictId || undefined,
        subdistrictName: l.subdistrict?.name || undefined,
        localityId: l.id,
        locality: l.name,
        pincode: l.pincode || undefined,
      })),
      ...villages.map((v) => ({
        type: 'VILLAGE',
        id: v.id,
        name: v.name,
        breadcrumb: `${v.name}, ${v.subdistrict.name}, ${v.subdistrict.district.name}, ${v.subdistrict.district.state.name}`,
        stateId: v.subdistrict.district.state.id,
        stateName: v.subdistrict.district.state.name,
        districtId: v.subdistrict.district.id,
        districtName: v.subdistrict.district.name,
        subdistrictId: v.subdistrict.id,
        subdistrictName: v.subdistrict.name,
        villageId: v.id,
        villageName: v.name,
      })),
      ...subdistricts.map((s) => ({
        type: 'SUBDISTRICT',
        id: s.id,
        name: s.name,
        breadcrumb: `${s.name} (Taluka), ${s.district.name}, ${s.district.state.name}`,
        stateId: s.district.state.id,
        stateName: s.district.state.name,
        districtId: s.district.id,
        districtName: s.district.name,
        subdistrictId: s.id,
        subdistrictName: s.name,
      })),
      ...districts.map((d) => ({
        type: 'DISTRICT',
        id: d.id,
        name: d.name,
        breadcrumb: `${d.name}${d.region ? ` (${d.region})` : ' (District)'}, ${d.state.name}`,
        stateId: d.state.id,
        stateName: d.state.name,
        districtId: d.id,
        districtName: d.name,
      })),
      ...states.map((st) => ({
        type: 'STATE',
        id: st.id,
        name: st.name,
        breadcrumb: `${st.name} (${st.type === 'UT' ? 'Union Territory' : 'State'})`,
        stateId: st.id,
        stateName: st.name,
      })),
      ...pincodes.map((p) => ({
        type: 'PINCODE',
        id: p.id,
        name: `${p.pincode} - ${p.officeName}`,
        breadcrumb: `${p.officeName} (${p.pincode}), ${p.taluk || ''}, ${p.districtName}, ${p.stateName}`,
        pincode: p.pincode,
        stateName: p.stateName,
        districtName: p.districtName,
        latitude: p.latitude,
        longitude: p.longitude,
      })),
      ...manualEntries.map((m) => {
        const displayName = m.correctedName || m.enteredName;
        const parentParts = [
          m.subdistrictRel?.name,
          m.districtRel?.name,
          m.stateRel?.name,
        ].filter(Boolean);
        return {
          type: 'MANUAL',
          id: m.id,
          name: displayName,
          level: m.level,
          status: m.status,
          breadcrumb: `${displayName} (${m.level.toLowerCase()} · ${m.status === 'UNVERIFIED' ? 'User-listed / Unverified' : 'User-added'})${parentParts.length ? `, ${parentParts.join(', ')}` : ''}`,
          stateId: m.stateId || undefined,
          stateName: m.stateRel?.name || undefined,
          districtId: m.districtId || undefined,
          districtName: m.districtRel?.name || undefined,
          subdistrictId: m.subdistrictId || undefined,
          subdistrictName: m.subdistrictRel?.name || undefined,
          pincode: m.pincode || undefined,
        };
      }),
    ];

    res.status(200).json({
      success: true,
      data: { results },
    });
  } catch (error) {
    next(error);
  }
};

export const lookupPincode = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { pincode } = req.params;

    if (!pincode || !/^\d{6}$/.test(pincode)) {
      res.status(400).json({
        success: false,
        message: 'A valid 6-digit Indian PIN code is required.',
      });
      return;
    }

    const matches = await prisma.pincodeDirectory.findMany({
      where: { pincode },
    });

    if (matches.length === 0) {
      res.status(404).json({
        success: false,
        message: 'No directory records found for this PIN code.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { pincode, records: matches },
    });
  } catch (error) {
    next(error);
  }
};

export const importLocations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { records } = req.body;

    if (!Array.isArray(records) || records.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Array of location records expected: { stateCode, stateName, districtName, subdistrictName?, villageName? }',
      });
      return;
    }

    let inserted = 0;
    for (const rec of records) {
      if (!rec.stateCode || !rec.stateName || !rec.districtName) continue;

      const state = await prisma.state.upsert({
        where: { code: rec.stateCode.toUpperCase() },
        update: { name: rec.stateName },
        create: { code: rec.stateCode.toUpperCase(), name: rec.stateName },
      });

      const district = await prisma.district.upsert({
        where: {
          stateId_name: {
            stateId: state.id,
            name: rec.districtName,
          },
        },
        update: {},
        create: {
          stateId: state.id,
          name: rec.districtName,
        },
      });

      if (rec.subdistrictName) {
        const subdistrict = await prisma.subdistrict.upsert({
          where: {
            districtId_name: {
              districtId: district.id,
              name: rec.subdistrictName,
            },
          },
          update: {},
          create: {
            districtId: district.id,
            name: rec.subdistrictName,
          },
        });

        if (rec.villageName) {
          const villageExists = await prisma.village.findFirst({
            where: {
              subdistrictId: subdistrict.id,
              name: rec.villageName,
            },
          });

          if (!villageExists) {
            await prisma.village.create({
              data: {
                subdistrictId: subdistrict.id,
                name: rec.villageName,
                isUrban: rec.isUrban ?? false,
              },
            });
          }
        }
      }
      inserted++;
    }

    res.status(200).json({
      success: true,
      message: `Successfully processed ${inserted} location records.`,
    });
  } catch (error) {
    next(error);
  }
};
