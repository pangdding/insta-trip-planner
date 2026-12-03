export const CATEGORIES = ["맛집", "카페", "술집", "관광", "쇼핑", "숙소", "기타"] as const;
export type Category = (typeof CATEGORIES)[number];

/** 캡션에서 AI가 뽑아낸, 아직 위치를 모르는 장소 후보 */
export interface ExtractedPlace {
  name: string;
  category: Category;
  /** 지역 단서: "성수동", "오사카 난바" 등 */
  areaHint: string | null;
  /** 캡션에 적힌 주소가 있으면 그대로 */
  addressHint: string | null;
  /** ISO 3166-1 alpha-2. 모르면 null */
  countryCode: string | null;
  /** 추천 메뉴, 영업 팁 등 */
  memo: string | null;
}

export type GeoProvider = "kakao" | "google";

/** 지도 검색까지 끝나서 좌표가 있는 장소 */
export interface Place extends ExtractedPlace {
  id: string;
  lat: number;
  lng: number;
  address: string;
  provider: GeoProvider;
  providerPlaceId: string;
  mapUrl: string;
  /** 어느 게시물에서 왔는지 */
  sourceUrl?: string | null;
}

export interface DayPlan {
  day: number;
  /** 방문 순서대로 장소 id */
  placeIds: string[];
  /** AI가 붙인 하루 요약 (없으면 null) */
  summary: string | null;
}

export interface Itinerary {
  days: DayPlan[];
  /** 동선에 넣지 못한 장소 id (좌표 없음 등) */
  unassigned: string[];
  /** "draft" = 거리 기반 알고리즘만, "ai" = AI가 다듬음 */
  source: "draft" | "ai";
}
