import { describe, expect, it } from "vitest";
import { computeLocalProgress } from "./local-progress";

const empty = { answers: 0, usefulVotes: 0, travelers: 0, poolAnswers: 0, asked: 0 };

describe("local progression", () => {
  it("starts at level one and gains XP only for answers and useful votes", () => {
    expect(computeLocalProgress(empty)).toEqual({ xp: 0, level: 1, levelXp: 0, xpPerLevel: 50, badges: [] });
    expect(computeLocalProgress({ ...empty, answers: 4, usefulVotes: 1, travelers: 1 })).toMatchObject({
      xp: 45, level: 1, levelXp: 45, badges: ["first_step"],
    });
    expect(computeLocalProgress({ ...empty, answers: 4, usefulVotes: 2, travelers: 1 })).toMatchObject({
      xp: 50, level: 2, levelXp: 0, badges: ["first_step"],
    });
  });

  it("uses distinct travelers, pool answers and both sides of the question flow", () => {
    expect(computeLocalProgress({ ...empty, answers: 20, travelers: 19, asked: 4 }).badges).toEqual(["first_step"]);
    expect(computeLocalProgress({ ...empty, answers: 4, travelers: 4, asked: 5 }).badges).toEqual(["first_step"]);
    expect(computeLocalProgress({ ...empty, answers: 20, travelers: 20, poolAnswers: 1, asked: 5 }).badges).toEqual([
      "first_step", "rabbit", "local_regular", "traveler_guide",
    ]);
  });

  it("awards the experience badge when level 30 is reached", () => {
    expect(computeLocalProgress({ ...empty, answers: 144, usefulVotes: 1, travelers: 1 })).toMatchObject({
      level: 29, badges: ["first_step"],
    });
    expect(computeLocalProgress({ ...empty, answers: 144, usefulVotes: 2, travelers: 1 })).toMatchObject({
      level: 30, badges: ["first_step", "experience"],
    });
  });
});
