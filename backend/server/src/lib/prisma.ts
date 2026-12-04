import { PrismaClient } from '@prisma/client';

// One client per process. DATABASE_URL (the Neon direct endpoint) is read by Prisma itself.
export const prisma = new PrismaClient();
