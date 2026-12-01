// local_stats materialized view'ını yeniler (Fatih'in görünümü, 0005). worker 5 dk'da bir çağırır.
// CONCURRENTLY: yenileme sırasında okumalar (eşleştirme, profil) beklemez; benzersiz index (0006) bunun için.
// Birden fazla worker kopyası aynı anda yenilemesin: transaction'a bağlı advisory kilit; alamayan turu atlar.
import { sql } from "drizzle-orm";
import type { CoreContext } from "./context";

/** advisory kilit anahtarı (projede başka bir yerde kullanılmıyor) */
const REFRESH_LOCK = 7_243_001;

/** Yenilediyse true, başka bir kopya yeniliyorsa false. */
export async function refreshLocalStats(ctx: CoreContext): Promise<boolean> {
  return ctx.db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ got: boolean }>(sql`select pg_try_advisory_xact_lock(${REFRESH_LOCK}) as got`);
    if (!rows[0]?.got) return false;
    await tx.execute(sql`refresh materialized view concurrently local_stats`);
    return true;
  });
}
