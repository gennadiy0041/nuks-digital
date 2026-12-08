import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // process.env, а не env(): так `prisma generate` работает без базы (CI, сборка образа)
    url: process.env.DATABASE_URL,
  },
});
