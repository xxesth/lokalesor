import { decodeDateCursor, encodeDateCursor, LIST_PAGE_SIZE, RepoError, type ListPage, type ListPageQuery } from "@lokale/contracts";
import { sql, type SQLWrapper } from "drizzle-orm";

export function readPageQuery(query?: ListPageQuery) {
  const cursor = query?.cursor === undefined ? null : decodeDateCursor(query.cursor);
  if (query?.cursor !== undefined && !cursor) throw new RepoError("VALIDATION", "Sayfalama bilgisi geçersiz. Listeyi baştan aç.");
  return { cursor, limit: query ? query.limit ?? LIST_PAGE_SIZE : undefined };
}

export function cursorDate(column: SQLWrapper) {
  return sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

export function descendingPageOrder(time: SQLWrapper, id: SQLWrapper) {
  return [sql`${time} desc nulls last`, sql`${id} desc nulls last`] as const;
}

export function pastCursor(time: SQLWrapper, id: SQLWrapper, cursor: [string, string] | null, order: "asc" | "desc" = "desc") {
  if (!cursor) return undefined;
  const comparison = order === "desc" ? sql`<` : sql`>`;
  return sql`(${time}, ${id}) ${comparison} (${cursor[0]}::timestamptz, ${cursor[1]})`;
}

export function makePage<Row extends { cursorDate: string }, Item>(
  rows: Row[], limit: number | undefined, getId: (row: Row) => string, map: (row: Row) => Item,
): ListPage<Item> {
  const last = limit === undefined ? undefined : rows[limit - 1];
  return {
    items: rows.slice(0, limit).map(map),
    nextCursor: limit !== undefined && rows.length > limit && last ? encodeDateCursor(last.cursorDate, getId(last)) : null,
  };
}
