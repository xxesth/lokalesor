// TanStack Query anahtarlarının hepsi burada (conventions.md).
import type { CityId, Id, ItineraryQuery, PopularQuery } from "@lokale/contracts";

export const qk = {
  all: ["lokale"] as const,
  session: () => [...qk.all, "session"] as const,
  demoUsers: () => [...qk.all, "demo-users"] as const,
  popularLists: () => [...qk.all, "popular"] as const,
  similarLists: () => [...qk.all, "similar"] as const,
  popular: (q: PopularQuery) => [...qk.popularLists(), q] as const,
  similar: (city: CityId, text: string) => [...qk.similarLists(), city, text] as const,
  summary: (question: string, answerIds: Id[]) => [...qk.all, "summary", question, answerIds] as const,
  availableLocals: (city: CityId) => [...qk.all, "available-locals", city] as const,
  myQuestions: () => [...qk.all, "my-questions"] as const,
  myQuestionPage: (scope: "waiting" | "answered" | "recent") => [...qk.myQuestions(), scope] as const,
  myQuestionStats: () => [...qk.myQuestions(), "stats"] as const,
  thread: (id: Id) => [...qk.all, "thread", id] as const,
  inbox: () => [...qk.all, "inbox"] as const,
  myArchive: () => [...qk.all, "my-archive"] as const,
  openPool: () => [...qk.all, "open-pool"] as const,
  openPoolCity: (city: CityId) => [...qk.openPool(), city] as const,
  blocked: () => [...qk.all, "blocked"] as const,
  profile: (id: Id) => [...qk.all, "profile", id] as const,
  itineraries: () => [...qk.all, "itineraries"] as const,
  itineraryList: (scope: Pick<ItineraryQuery, "city" | "localId">) => [...qk.itineraries(), scope] as const,
  notifications: () => [...qk.all, "notifications"] as const,
  debug: () => [...qk.all, "debug"] as const,
};
