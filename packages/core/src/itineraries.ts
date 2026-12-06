import { LIST_PAGE_SIZE, RepoError, type Id, type Itinerary, type ItineraryInput, type ItineraryQuery, type ListPage, type Session } from "@lokale/contracts";
import { itineraries, users } from "@lokale/db";
import { resolveRole } from "@lokale/domain";
import { and, eq } from "drizzle-orm";
import { canReceiveQuestions } from "./account-profile";
import type { CoreContext } from "./context";
import { newId } from "./ids";
import { cursorDate, descendingPageOrder, makePage, pastCursor, readPageQuery } from "./list-page";
import { withTx } from "./tx";

export async function listItineraries(ctx: CoreContext, query: ItineraryQuery): Promise<ListPage<Itinerary>> {
  const { cursor, limit = LIST_PAGE_SIZE } = readPageQuery(query);
  const rows = await ctx.db.select({
    id: itineraries.id, title: itineraries.title, text: itineraries.text, city: itineraries.city,
    createdAt: itineraries.createdAt, cursorDate: cursorDate(itineraries.createdAt),
    author: { id: users.id, name: users.name, color: users.color, avatarUrl: users.image },
  }).from(itineraries).innerJoin(users, eq(users.id, itineraries.authorId))
    .where(and(
      query.city !== undefined ? eq(itineraries.city, query.city) : eq(itineraries.authorId, query.localId),
      pastCursor(itineraries.createdAt, itineraries.id, cursor),
    ))
    .orderBy(...descendingPageOrder(itineraries.createdAt, itineraries.id))
    .limit(limit + 1);
  return makePage(rows, limit, (row) => row.id, ({ id, author, city, title, text, createdAt }) => ({
    id, author, city, title, text, createdAt: createdAt.getTime(),
  }));
}

export function createItinerary(ctx: CoreContext, session: Session, input: ItineraryInput): Promise<{ id: Id }> {
  const { user, currentCity, roleOverride } = session;
  if (resolveRole(user, currentCity, roleOverride) !== "local") {
    throw new RepoError("FORBIDDEN", "Rota paylaşmak için Lokal moduna geç.");
  }
  return withTx(ctx, async (tx) => {
    const [author] = await tx.db.select({ city: users.homeCity }).from(users)
      .where(and(eq(users.id, user.id), canReceiveQuestions(tx.db)));
    if (!author) throw new RepoError("FORBIDDEN", "Rota paylaşmak için e-posta adresini doğrula.");
    const id = newId();
    await tx.db.insert(itineraries).values({ ...input, id, authorId: user.id, city: author.city, createdAt: new Date(tx.now) });
    return { id };
  });
}

export function updateItinerary(ctx: CoreContext, actorId: Id, id: Id, input: ItineraryInput): Promise<void> {
  return withTx(ctx, async (tx) => {
    const [updated] = await tx.db.update(itineraries).set(input)
      .where(and(eq(itineraries.id, id), eq(itineraries.authorId, actorId))).returning({ id: itineraries.id });
    if (!updated) throw new RepoError("NOT_FOUND", "Düzenleyebileceğin bir rota bulunamadı.");
  });
}

export function deleteItinerary(ctx: CoreContext, actorId: Id, id: Id): Promise<void> {
  return withTx(ctx, async (tx) => {
    const [deleted] = await tx.db.delete(itineraries)
      .where(and(eq(itineraries.id, id), eq(itineraries.authorId, actorId))).returning({ id: itineraries.id });
    if (!deleted) throw new RepoError("NOT_FOUND", "Silebileceğin bir rota bulunamadı.");
  });
}
