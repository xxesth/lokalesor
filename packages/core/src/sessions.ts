import { RepoError, type SessionPatch, type User } from "@lokale/contracts";
import { sessions, users, type Db } from "@lokale/db";
import { DAY, DEMO_HISTORY_TOURIST_ID, DEMO_PEOPLE, keepRoleOnCityChange } from "@lokale/domain";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { toUser } from "./mappers";

export const DEMO_START_CITY = "istanbul";
const demoEmail = (id: string) => `${id}@demo.local`;
const demoEmails = DEMO_PEOPLE.map(({ user }) => demoEmail(user.id));
export const DEMO_HISTORY_EMAIL = demoEmail(DEMO_HISTORY_TOURIST_ID);

export function isDemoAccount(id: string, email: string): boolean {
  return email === demoEmail(id) && (demoEmails.includes(email) || email === DEMO_HISTORY_EMAIL);
}

export function demoAccountFilter(includeHistory = true) {
  const emails = includeHistory ? [...demoEmails, DEMO_HISTORY_EMAIL] : demoEmails;
  return sql`(${inArray(users.email, emails)} and ${users.email} = ${users.id} || '@demo.local')`;
}

export async function seedDemoUsers(db: Pick<Db, "insert">, now = Date.now(), restore = false): Promise<void> {
  const insert = db.insert(users).values(DEMO_PEOPLE.map(({ user }) => ({
    ...user,
    email: demoEmail(user.id),
    createdAt: new Date(now - 120 * DAY),
  })));
  if (!restore) {
    await insert.onConflictDoNothing({ target: users.id });
    return;
  }
  await insert.onConflictDoUpdate({
    target: users.id,
    set: {
      name: sql`excluded.name`, color: sql`excluded.color`, image: null, homeCity: sql`excluded.home_city`,
      homeDistrict: sql`excluded.home_district`, interests: sql`excluded.interests`, verified: sql`excluded.verified`,
      dailyLimit: sql`excluded.daily_limit`, assignedToday: 0, assignedDay: null, updatedAt: new Date(now),
    },
  });
}

export async function listDemoUsers(db: Db) {
  const rows = await db.select().from(users).where(demoAccountFilter(false));
  const order = ["efe", "nevin", "mert"];
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? order.length : index;
  };
  return rows.map(toUser).sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, "tr"));
}

export async function findDemoUser(db: Db, id: string) {
  const email = demoEmail(id);
  if (!demoEmails.includes(email)) return null;
  const [row] = await db.select().from(users).where(and(eq(users.id, id), eq(users.email, email)));
  return row ? toUser(row) : null;
}

export async function findSessionUser(db: Db, id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ? toUser(row) : null;
}

export function updateSessionPreferences(db: Db, sessionId: string, patch: SessionPatch, user: Pick<User, "homeCity">) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const sessionFilter = and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now));
    const fields = { currentCity: sessions.currentCity, roleOverride: sessions.roleOverride };
    let roleOverride = patch.roleOverride;
    if (roleOverride === undefined && patch.currentCity !== undefined) {
      const [current] = await tx.select(fields).from(sessions).where(sessionFilter).for("update");
      if (!current) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
      roleOverride = keepRoleOnCityChange(user, current.currentCity, current.roleOverride, patch.currentCity);
    }
    const [updated] = await tx.update(sessions).set({ currentCity: patch.currentCity, roleOverride, updatedAt: now })
      .where(sessionFilter).returning(fields);
    if (!updated) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    return updated;
  });
}
