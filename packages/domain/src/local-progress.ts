import { LOCAL_BADGES, type LocalBadge, type LocalProgress } from "@lokale/contracts";

const XP_PER_ANSWER = 10;
const XP_PER_USEFUL_VOTE = 5;
const XP_PER_LEVEL = 50;

export const LOCAL_BADGE_LABELS: Record<LocalBadge, { name: string; requirement: string }> = {
  first_step: { name: "İlk Adım", requirement: "Bir turiste cevap ver." },
  rabbit: { name: "Tavşan", requirement: "Açık havuzdaki bir soruya cevap ver." },
  local_regular: { name: "Buranın Yerlisi", requirement: "20 farklı turiste cevap ver." },
  traveler_guide: { name: "Gezen mi Bilir Gezdiren mi?", requirement: "Turist olarak 5 soru sor, lokal olarak 5 soru cevapla." },
  experience: { name: "Tecrübe konuşuyor", requirement: "30. seviyeye ulaş." },
};

export function computeLocalProgress(counts: {
  answers: number; usefulVotes: number; travelers: number; poolAnswers: number; asked: number;
}): LocalProgress {
  const xp = counts.answers * XP_PER_ANSWER + counts.usefulVotes * XP_PER_USEFUL_VOTE;
  const level = 1 + Math.floor(xp / XP_PER_LEVEL);
  const earned: Record<LocalBadge, boolean> = {
    first_step: counts.answers >= 1,
    rabbit: counts.poolAnswers >= 1,
    local_regular: counts.travelers >= 20,
    traveler_guide: counts.asked >= 5 && counts.answers >= 5,
    experience: level >= 30,
  };
  return { xp, level, levelXp: xp % XP_PER_LEVEL, xpPerLevel: XP_PER_LEVEL, badges: LOCAL_BADGES.filter((badge) => earned[badge]) };
}
