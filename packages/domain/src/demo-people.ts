import type { User } from "@lokale/contracts";

interface DemoProfile {
  user: Omit<User, "createdAt" | "avatarUrl">;
  history: { median: number; rate: number; score: number; count: number } | null;
}

const demoUser = (id: string, name: string, p: Partial<User>): Omit<User, "createdAt" | "avatarUrl"> => ({
  id,
  name,
  color: "kobalt",
  homeCity: "istanbul",
  homeDistrict: null,
  interests: [],
  verified: false,
  dailyLimit: 2,
  ...p,
});

export const DEMO_PEOPLE: readonly DemoProfile[] = [
  { user: demoUser("efe", "Efe Genç", { color: "erik", homeCity: "ankara", homeDistrict: "cankaya", interests: ["local_food", "budget"] }), history: null },
  {
    user: demoUser("mert", "Mert Özçelik", { color: "kobalt", homeDistrict: "kadikoy", interests: ["local_food", "nightlife", "route"], verified: true }),
    history: { median: 20, rate: 0.92, score: 88, count: 25 },
  },
  {
    user: demoUser("nevin", "Nevin Arslan", { color: "safran", homeDistrict: "moda", interests: ["hidden_gem", "local_food", "route"], verified: true }),
    history: { median: 25, rate: 0.95, score: 91, count: 22 },
  },
  {
    user: demoUser("merve", "Merve Güler", { color: "deniz", homeDistrict: "besiktas", interests: ["nightlife", "hidden_gem", "safe_places"], verified: true }),
    history: { median: 28, rate: 0.9, score: 85, count: 15 },
  },
  {
    user: demoUser("caglar", "Çağlar Fidan", { color: "yosun", homeDistrict: "beyoglu", interests: ["nightlife", "hidden_gem"], verified: true }),
    history: { median: 35, rate: 0.85, score: 79, count: 14 },
  },
  {
    user: demoUser("serkan", "Gündüz Serkan Dağaşan", { color: "erik", homeDistrict: "uskudar", interests: ["route", "safe_places"], verified: true, dailyLimit: 3 }),
    history: { median: 40, rate: 0.8, score: 84, count: 12 },
  },
  {
    user: demoUser("yagmur", "Yağmur Arpa", { color: "safran", homeDistrict: "sariyer", interests: ["route", "hidden_gem"], verified: false }),
    history: { median: 55, rate: 0.74, score: 76, count: 9 },
  },
  {
    user: demoUser("melike", "Melike Kaplan", { color: "yosun", homeDistrict: "fatih", interests: ["safe_places", "budget"], verified: true }),
    history: { median: 30, rate: 0.88, score: 86, count: 16 },
  },
  { user: demoUser("uzay", "Uzay Çetin", { color: "deniz", homeCity: "izmir", homeDistrict: "alsancak", interests: ["route", "nightlife"], verified: true }), history: { median: 32, rate: 0.87, score: 83, count: 11 } },
  { user: demoUser("gulcin", "Gülçin Büyüközkan Feyzioğlu", { color: "kobalt", homeCity: "paris", homeDistrict: "marais", interests: ["hidden_gem", "local_food"], verified: true }), history: { median: 45, rate: 0.82, score: 90, count: 10 } },
  { user: demoUser("fatih", "Fatih Furkan Altınkaya", { color: "yosun", homeCity: "berlin", homeDistrict: "kreuzberg", interests: ["nightlife", "budget"], verified: true }), history: { median: 38, rate: 0.86, score: 82, count: 13 } },
  { user: demoUser("okkes", "Ökkeş Donbaloğlu", { color: "kobalt", homeCity: "tokyo", homeDistrict: "shibuya", interests: ["local_food", "route"], verified: true }), history: { median: 50, rate: 0.79, score: 87, count: 9 } },
  { user: demoUser("taylan", "Taylan Poyraz Kalfalar", { color: "erik", homeCity: "newyork", homeDistrict: "brooklyn", interests: ["nightlife", "safe_places"], verified: true }), history: { median: 42, rate: 0.84, score: 80, count: 12 } },
  { user: demoUser("muhammed", "Muhammed Ali Karslı", { color: "safran", homeCity: "barselona", homeDistrict: "gracia", interests: ["local_food", "hidden_gem"], verified: false }), history: { median: 60, rate: 0.72, score: 78, count: 8 } },
];
