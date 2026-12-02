import { RepoError } from "@lokale/contracts";
import { accounts, users, type DbTx } from "@lokale/db";
import { CITIES } from "@lokale/domain";
import { and, eq, notExists, or, sql } from "drizzle-orm";

export function validateAccountLocation(cityId: string, districtId?: string): void {
  const city = CITIES.find(({ id }) => id === cityId);
  if (!city || (districtId && !city.districts.some(({ id }) => id === districtId))) {
    throw new RepoError("VALIDATION", "Yaşadığın şehir ve semti listeden seç.");
  }
}

export function canReceiveQuestions(db: DbTx) {
  const passwordAccount = db.select({ one: sql`1` }).from(accounts)
    .where(and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")));
  return or(users.emailVerified, notExists(passwordAccount));
}
