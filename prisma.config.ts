import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma 7 keeps the connection URL out of the schema: the CLI reads it from
 * here, and the application is handed a driver adapter instead.
 *
 * `PRISMA_DATABASE_URL` exists because the CLI's own engine and node-postgres
 * do not agree on TLS parameters. The app connects through node-postgres,
 * which understands `sslrootcert`; Prisma Studio does not, and fails to load
 * any metadata. Set it when those two need to differ, and the app's
 * DATABASE_URL stays untouched.
 */
/**
 * `pnpm db:studio` sets PRISMA_STUDIO_TRUST_RDS and has Node trust the RDS CA bundle (NODE_EXTRA_CA_CERTS). Studio
 * then verifies the database's certificate itself, so `sslrootcert`, which it cannot read and which made every query
 * fail, is left out of its URL. Verification stays on.
 */
function studioUrl(url: string): string {
  return process.env.PRISMA_STUDIO_TRUST_RDS ? url.replace(/[&?]sslrootcert=[^&]*/, "") : url;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: studioUrl(process.env.PRISMA_DATABASE_URL ?? process.env.DATABASE_URL ?? ""),
  },
});
