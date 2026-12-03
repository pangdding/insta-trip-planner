import { createHash } from "node:crypto";
import type { Place } from "./types";

/**
 * 1단계용 임시 저장소 (서버 메모리).
 * 서버가 재시작되면 사라진다. 2단계에서 Supabase(Postgres)로 바꾼다.
 */
export interface Trip {
  id: string;
  places: Place[];
  updatedAt: number;
}

const trips = new Map<string, Trip>();

/** 인스타 사용자 id를 그대로 URL에 노출하지 않도록 해시로 여행 id를 만든다. */
export function tripIdFor(senderId: string): string {
  const salt = process.env.IG_APP_SECRET ?? "dev-salt";
  return createHash("sha256").update(`${salt}:${senderId}`).digest("base64url").slice(0, 16);
}

export function getTrip(id: string): Trip | undefined {
  return trips.get(id);
}

/** 새 장소를 여행에 추가한다. 이미 있는 장소(같은 지도 id)는 건너뛴다. 추가된 장소만 돌려준다. */
export function addPlaces(id: string, places: Place[]): Place[] {
  const trip = trips.get(id) ?? { id, places: [], updatedAt: 0 };
  const existing = new Set(trip.places.map((p) => p.id));
  const added = places.filter((p) => !existing.has(p.id));
  trip.places.push(...added);
  trip.updatedAt = Date.now();
  trips.set(id, trip);
  return added;
}
