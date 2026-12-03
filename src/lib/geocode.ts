import { createHash } from "node:crypto";
import type { ExtractedPlace, Place } from "./types";

type Fetch = typeof fetch;

interface Candidate {
  name: string;
  address: string;
  lat: number;
  lng: number;
  providerPlaceId: string;
  mapUrl: string;
}

function buildQuery(p: ExtractedPlace, regionHint?: string | null): string {
  // 상호명 + 지역 단서. 동명 매장(체인점)을 줄이려고 지역을 붙인다.
  const area = p.areaHint ?? regionHint ?? "";
  return area && !p.name.includes(area) ? `${area} ${p.name}` : p.name;
}

/** 국내: 카카오 로컬 키워드 검색 */
export async function searchKakao(query: string, fetchImpl: Fetch = fetch): Promise<Candidate[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) return [];
  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.searchParams.set("query", query);
  url.searchParams.set("size", "5");
  const res = await fetchImpl(url, { headers: { Authorization: `KakaoAK ${key}` } });
  if (!res.ok) throw new Error(`Kakao search failed: ${res.status}`);
  const body = (await res.json()) as {
    documents: Array<{
      id: string;
      place_name: string;
      address_name: string;
      road_address_name: string;
      x: string;
      y: string;
      place_url: string;
    }>;
  };
  return body.documents.map((d) => ({
    name: d.place_name,
    address: d.road_address_name || d.address_name,
    lat: Number(d.y),
    lng: Number(d.x),
    providerPlaceId: d.id,
    mapUrl: d.place_url,
  }));
}

/** 해외: Google Places API (New) Text Search */
export async function searchGoogle(query: string, fetchImpl: Fetch = fetch): Promise<Candidate[]> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return [];
  const res = await fetchImpl("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      // 필요한 필드만 요청해야 요금 등급이 올라가지 않는다.
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
    },
    body: JSON.stringify({ textQuery: query, languageCode: "ko", pageSize: 3 }),
  });
  if (!res.ok) throw new Error(`Google Places search failed: ${res.status}`);
  const body = (await res.json()) as {
    places?: Array<{
      id: string;
      displayName?: { text: string };
      formattedAddress?: string;
      location?: { latitude: number; longitude: number };
    }>;
  };
  return (body.places ?? [])
    .filter((p) => p.location)
    .map((p) => ({
      name: p.displayName?.text ?? query,
      address: p.formattedAddress ?? "",
      lat: p.location!.latitude,
      lng: p.location!.longitude,
      providerPlaceId: p.id,
      mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        p.displayName?.text ?? query,
      )}&query_place_id=${p.id}`,
    }));
}

export function placeId(provider: string, providerPlaceId: string): string {
  return createHash("sha1").update(`${provider}:${providerPlaceId}`).digest("hex").slice(0, 12);
}

/**
 * 추출된 장소 하나를 지도 검색으로 좌표에 매칭한다.
 * 한국(또는 국가 미상)이면 카카오를 먼저, 없으면 구글로 넘어간다.
 * 첫 번째 결과를 쓰고, 애매한 매칭을 사용자가 고르는 화면은 2단계에서 붙인다.
 */
export async function geocodePlace(
  p: ExtractedPlace,
  opts: { regionHint?: string | null; sourceUrl?: string | null; fetchImpl?: Fetch } = {},
): Promise<Place | null> {
  const query = buildQuery(p, opts.regionHint);
  const domestic = p.countryCode === "KR" || p.countryCode === null;
  const order = domestic
    ? ([["kakao", searchKakao], ["google", searchGoogle]] as const)
    : ([["google", searchGoogle]] as const);

  for (const [provider, search] of order) {
    const results = await search(query, opts.fetchImpl);
    const best = results[0];
    if (best) {
      return {
        ...p,
        id: placeId(provider, best.providerPlaceId),
        lat: best.lat,
        lng: best.lng,
        address: best.address,
        provider,
        providerPlaceId: best.providerPlaceId,
        mapUrl: best.mapUrl,
        sourceUrl: opts.sourceUrl ?? null,
      };
    }
  }
  return null;
}

export async function geocodeAll(
  places: ExtractedPlace[],
  opts: { regionHint?: string | null; sourceUrl?: string | null; fetchImpl?: Fetch } = {},
): Promise<{ matched: Place[]; unmatched: ExtractedPlace[] }> {
  const results = await Promise.all(places.map((p) => geocodePlace(p, opts).catch(() => null)));
  const matched: Place[] = [];
  const unmatched: ExtractedPlace[] = [];
  const seen = new Set<string>();
  results.forEach((r, i) => {
    if (!r) unmatched.push(places[i]);
    else if (!seen.has(r.id)) {
      seen.add(r.id);
      matched.push(r);
    }
  });
  return { matched, unmatched };
}
