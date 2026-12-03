import { describe, expect, it } from "vitest";
import { reconcile } from "@/lib/refine";
import type { Itinerary } from "@/lib/types";

const draft: Itinerary = {
  days: [
    { day: 1, placeIds: ["a", "b", "c"], summary: null },
    { day: 2, placeIds: ["d", "e"], summary: null },
  ],
  unassigned: [],
  source: "draft",
};

describe("reconcile", () => {
  it("AI가 만든 가짜 id와 중복은 버리고, 빠진 장소는 초안 날짜로 되돌린다", () => {
    const out = reconcile(draft, [
      { day: 1, place_ids: ["b", "a", "zzz", "a"], summary: "점심 먼저" },
      { day: 2, place_ids: ["e", "d"], summary: "저녁" },
    ]);
    expect(out.days[0].placeIds).toEqual(["b", "a", "c"]);
    expect(out.days[1].placeIds).toEqual(["e", "d"]);
    expect(out.source).toBe("ai");
  });

  it("AI가 날짜를 덜 돌려줘도 모든 장소가 남는다", () => {
    const out = reconcile(draft, [{ day: 1, place_ids: ["a"], summary: "" }]);
    expect(out.days.flatMap((d) => d.placeIds).sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
});
