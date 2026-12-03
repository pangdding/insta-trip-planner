import { afterEach, describe, expect, it, vi } from "vitest";
import { geocodePlace } from "@/lib/geocode";
import type { ExtractedPlace } from "@/lib/types";

const base: ExtractedPlace = { name: "어니언 성수", category: "카페", areaHint: "성수동", addressHint: null, countryCode: "KR", memo: null };

afterEach(() => vi.unstubAllEnvs());

describe("geocodePlace", () => {
  it("국내 장소는 카카오로 찾고 지역 단서를 검색어에 붙인다", async () => {
    vi.stubEnv("KAKAO_REST_API_KEY", "k");
    const fetchImpl = vi.fn(async (url: URL | RequestInfo) => {
      expect(String(url)).toContain(encodeURIComponent("성수동 어니언 성수").replace(/%20/g, "+"));
      return new Response(
        JSON.stringify({
          documents: [{ id: "123", place_name: "어니언 성수", address_name: "서울 성동구", road_address_name: "서울 성동구 아차산로9길 8", x: "127.0581", y: "37.5446", place_url: "http://place.map.kakao.com/123" }],
        }),
      );
    }) as unknown as typeof fetch;
    const p = await geocodePlace(base, { fetchImpl });
    expect(p?.provider).toBe("kakao");
    expect(p?.lat).toBeCloseTo(37.5446);
    expect(p?.address).toContain("아차산로");
  });

  it("해외 장소는 구글 Places로 찾는다", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "g");
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ places: [{ id: "ChIJ1", displayName: { text: "Ichiran Namba" }, formattedAddress: "Osaka", location: { latitude: 34.66, longitude: 135.5 } }] })),
    ) as unknown as typeof fetch;
    const p = await geocodePlace({ ...base, name: "이치란 난바", areaHint: "오사카", countryCode: "JP" }, { fetchImpl });
    expect(p?.provider).toBe("google");
    expect(p?.mapUrl).toContain("query_place_id=ChIJ1");
  });

  it("키가 없거나 결과가 없으면 null", async () => {
    const p = await geocodePlace(base, { fetchImpl: vi.fn() as unknown as typeof fetch });
    expect(p).toBeNull();
  });
});
