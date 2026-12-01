import { describe, expect, it } from "vitest";
import { hitAt, percentile, precisionAt, prf, recallAt, reciprocalRank } from "./metrics";

describe("metrikler", () => {
  const rel = new Set(["a", "c"]);
  it("hit, precision, recall, MRR", () => {
    expect(hitAt(["x", "c", "y"], rel, 1)).toBe(0);
    expect(hitAt(["x", "c", "y"], rel, 3)).toBe(1);
    expect(precisionAt(["a", "x", "c"], rel, 3)).toBeCloseTo(2 / 3);
    expect(recallAt(["a", "x", "y"], rel, 3)).toBe(0.5);
    expect(reciprocalRank(["x", "y", "c"], rel)).toBeCloseTo(1 / 3);
    expect(reciprocalRank(["x"], rel)).toBe(0);
  });
  it("yüzdelik ve PRF", () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(prf(8, 2, 2)).toEqual({ precision: 0.8, recall: 0.8, f1: 0.8000000000000002 });
  });
});
