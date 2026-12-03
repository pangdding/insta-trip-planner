import { describe, expect, it } from "vitest";
import { clusterIntoDays, draftItinerary, haversineKm, orderStops, routeLengthKm } from "@/lib/route";
import type { Place } from "@/lib/types";

function place(id: string, name: string, lat: number, lng: number, category: Place["category"] = "맛집"): Place {
  return {
    id, name, category, lat, lng,
    areaHint: null, addressHint: null, countryCode: "KR", memo: null,
    address: "", provider: "kakao", providerPlaceId: id, mapUrl: "",
  };
}

// 서울 성수 3곳, 홍대 3곳
const seongsu = [
  place("s1", "어니언 성수", 37.5446, 127.0581, "카페"),
  place("s2", "대림창고", 37.5419, 127.0566, "카페"),
  place("s3", "성수 감자탕", 37.5433, 127.0560),
];
const hongdae = [
  place("h1", "홍대 라멘", 37.5563, 126.9237),
  place("h2", "연남 카페", 37.5620, 126.9250, "카페"),
  place("h3", "망원 시장", 37.5560, 126.9060, "관광"),
];

describe("haversineKm", () => {
  it("서울시청-강남역은 약 9km", () => {
    const d = haversineKm({ lat: 37.5663, lng: 126.9779 }, { lat: 37.4979, lng: 127.0276 });
    expect(d).toBeGreaterThan(8);
    expect(d).toBeLessThan(10);
  });
});

describe("clusterIntoDays", () => {
  it("멀리 떨어진 두 동네를 서로 다른 날로 나눈다", () => {
    const groups = clusterIntoDays([...hongdae, ...seongsu], 2);
    expect(groups).toHaveLength(2);
    const ids = groups.map((g) => g.map((p) => p.id).sort().join(","));
    expect(ids.sort()).toEqual(["h1,h2,h3", "s1,s2,s3"]);
  });

  it("장소보다 일수가 많으면 장소 수만큼만 나눈다", () => {
    expect(clusterIntoDays(seongsu, 5)).toHaveLength(3);
  });

  it("한 날에 몰리지 않게 용량을 제한한다", () => {
    const many = Array.from({ length: 9 }, (_, i) => place(`p${i}`, `p${i}`, 37.54 + i * 0.0001, 127.05));
    const groups = clusterIntoDays([...many, place("far", "far", 35.1, 129.0)], 2);
    for (const g of groups) expect(g.length).toBeLessThanOrEqual(6);
  });
});

describe("orderStops", () => {
  it("2-opt 결과가 입력 순서보다 길지 않다", () => {
    const zigzag = [hongdae[0], seongsu[0], hongdae[1], seongsu[1], hongdae[2], seongsu[2]];
    const ordered = orderStops(zigzag);
    expect(routeLengthKm(ordered)).toBeLessThanOrEqual(routeLengthKm(zigzag));
    expect(new Set(ordered.map((p) => p.id)).size).toBe(6);
  });
});

describe("draftItinerary", () => {
  it("숙소는 방문지에서 빼고 출발점으로 쓴다", () => {
    const hotel = place("hotel", "성수 호텔", 37.5440, 127.0570, "숙소");
    const it = draftItinerary([...seongsu, ...hongdae, hotel], 2);
    const all = it.days.flatMap((d) => d.placeIds);
    expect(all).not.toContain("hotel");
    expect(all).toHaveLength(6);
    // 숙소에서 가까운 성수가 1일차
    expect(it.days[0].placeIds.every((id) => id.startsWith("s"))).toBe(true);
    expect(it.source).toBe("draft");
  });
});
