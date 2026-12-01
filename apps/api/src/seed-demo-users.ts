import { seedDemoData } from "@lokale/core";
import { createDb } from "@lokale/db";

if (process.env.NODE_ENV === "production" || process.env.LOKALE_DEMO_AUTH !== "true") {
  throw new Error("Demo users can only be seeded when LOKALE_DEMO_AUTH=true outside production.");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
const { db, pool } = createDb(databaseUrl);
try {
  await seedDemoData(db);
  process.stdout.write("Demo profilleri ve senaryo verileri hazır.\n");
} finally {
  await pool.end();
}
