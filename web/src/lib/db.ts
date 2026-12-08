import "server-only";
import { createPrismaClient, type Db } from "./db-client";

const globalForPrisma = globalThis as unknown as { __nuksPrisma?: Db };

/** Единственный Prisma-клиент приложения (переживает hot reload в dev). */
export const prisma: Db = globalForPrisma.__nuksPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.__nuksPrisma = prisma;
