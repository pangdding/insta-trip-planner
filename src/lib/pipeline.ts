import { extractPlaces } from "./extract";
import { geocodeAll } from "./geocode";
import { refineItinerary } from "./refine";
import { draftItinerary } from "./route";
import type { ExtractedPlace, Itinerary, Place } from "./types";

export interface CaptionResult {
  extracted: ExtractedPlace[];
  matched: Place[];
  unmatched: ExtractedPlace[];
}

/** 캡션 하나 → 장소 추출 → 지도 매칭 */
export async function processCaption(caption: string, sourceUrl?: string | null): Promise<CaptionResult> {
  const extracted = await extractPlaces(caption);
  const { matched, unmatched } = await geocodeAll(extracted, { sourceUrl });
  return { extracted, matched, unmatched };
}

/**
 * 장소 목록 → 날짜별 동선.
 * 거리 기반 초안(무료)을 먼저 만들고, useAi가 true면 AI가 식사 흐름을 다듬고 요약을 붙인다.
 */
export async function planTrip(places: Place[], days: number, useAi = true, model?: string): Promise<Itinerary> {
  const draft = draftItinerary(places, days);
  return useAi ? refineItinerary(places, draft, model) : draft;
}

const planCache = new Map<string, Itinerary>();

/** 같은 여행·같은 일수·같은 장소 목록이면 AI를 다시 부르지 않는다 (페이지 새로고침 비용 방지). */
export async function planTripCached(
  key: string,
  places: Place[],
  days: number,
  opts: { redo?: boolean } = {},
): Promise<Itinerary> {
  const cacheKey = `${key}:${days}:${places.map((p) => p.id).join(",")}`;
  const hit = planCache.get(cacheKey);
  if (hit && !opts.redo) return hit;
  // "다시 짜줘"를 누를 때만 더 큰 모델(REROUTE_MODEL)을 쓴다.
  const model = opts.redo ? (process.env.REROUTE_MODEL ?? "claude-opus-5-5") : undefined;
  const plan = await planTrip(places, days, true, model);
  planCache.set(cacheKey, plan);
  return plan;
}
