import { answerLikes, answers, ratings } from "@lokale/db";
import { sql } from "drizzle-orm";

// An asker's useful rating and explicit like count as one vote.
export const usefulCount = sql<number>`(
  select count(*)::int from (
    select ${answerLikes.userId} from ${answerLikes} where ${answerLikes.answerId} = ${answers.id}
    union
    select ${ratings.touristId} from ${ratings} where ${ratings.answerId} = ${answers.id} and ${ratings.useful} is true
  ) as voters
)`;
