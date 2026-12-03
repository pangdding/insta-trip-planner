import type { DayPlan, Itinerary, Place } from "./types";

export interface LatLng {
  lat: number;
  lng: number;
}

/** 두 좌표 사이 직선거리(km) */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function centroid(points: LatLng[]): LatLng {
  const n = points.length;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / n,
    lng: points.reduce((s, p) => s + p.lng, 0) / n,
  };
}

/**
 * 장소들을 k개 묶음(=하루)으로 나눈다.
 * 결정적(deterministic) k-means: 가장 먼 점부터 씨앗을 고르고, 하루 최대 개수를 넘지 않게 균형을 맞춘다.
 */
export function clusterIntoDays<T extends LatLng>(points: T[], k: number): T[][] {
  if (points.length === 0) return [];
  k = Math.max(1, Math.min(k, points.length));
  const cap = Math.ceil(points.length / k) + 1;

  // 씨앗: 전체 중심에서 가장 먼 점, 이후 기존 씨앗들과 가장 먼 점
  const center = centroid(points);
  const seeds: LatLng[] = [];
  let first = points[0];
  for (const p of points) if (haversineKm(p, center) > haversineKm(first, center)) first = p;
  seeds.push(first);
  while (seeds.length < k) {
    let best = points[0];
    let bestD = -1;
    for (const p of points) {
      const d = Math.min(...seeds.map((s) => haversineKm(p, s)));
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    seeds.push(best);
  }

  let centers = seeds.map((s) => ({ lat: s.lat, lng: s.lng }));
  let groups: T[][] = [];
  for (let iter = 0; iter < 25; iter++) {
    groups = centers.map(() => [] as T[]);
    // 중심에서 먼 점부터 배정해야 용량 제한이 자연스럽게 걸린다
    const order = [...points].sort(
      (a, b) =>
        Math.min(...centers.map((c) => haversineKm(b, c))) - Math.min(...centers.map((c) => haversineKm(a, c))),
    );
    for (const p of order) {
      const ranked = centers
        .map((c, i) => ({ i, d: haversineKm(p, c) }))
        .sort((a, b) => a.d - b.d);
      const target = ranked.find((r) => groups[r.i].length < cap) ?? ranked[0];
      groups[target.i].push(p);
    }
    const next = groups.map((g, i) => (g.length ? centroid(g) : centers[i]));
    const moved = next.some((c, i) => haversineKm(c, centers[i]) > 0.01);
    centers = next;
    if (!moved) break;
  }
  return groups.filter((g) => g.length > 0);
}

/** 출발점에서 가까운 순서로 방문 순서를 잡고 2-opt로 꼬인 구간을 푼다. */
export function orderStops<T extends LatLng>(stops: T[], start?: LatLng | null): T[] {
  if (stops.length <= 2) return [...stops];
  const remaining = [...stops];
  const route: T[] = [];
  let cur: LatLng = start ?? remaining[0];
  while (remaining.length) {
    let bi = 0;
    for (let i = 1; i < remaining.length; i++) {
      if (haversineKm(cur, remaining[i]) < haversineKm(cur, remaining[bi])) bi = i;
    }
    cur = remaining.splice(bi, 1)[0];
    route.push(cur as T);
  }

  const pathLen = (r: T[]) =>
    (start ? haversineKm(start, r[0]) : 0) + r.slice(1).reduce((s, p, i) => s + haversineKm(r[i], p), 0);

  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const cand = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)];
        if (pathLen(cand) + 1e-9 < pathLen(route)) {
          route.splice(0, route.length, ...cand);
          improved = true;
        }
      }
    }
  }
  return route;
}

export function routeLengthKm(stops: LatLng[], start?: LatLng | null): number {
  if (!stops.length) return 0;
  return (
    (start ? haversineKm(start, stops[0]) : 0) +
    stops.slice(1).reduce((s, p, i) => s + haversineKm(stops[i], p), 0)
  );
}

/**
 * 거리 기반 초안 동선. AI 호출 없이 돌아가므로 비용이 0원이다.
 * 숙소(lodging)가 있으면 매일 숙소에서 출발한다. 숙소 카테고리 장소는 방문지에서 뺀다.
 */
export function draftItinerary(places: Place[], days: number, lodging?: LatLng | null): Itinerary {
  const lodgingPlace = places.find((p) => p.category === "숙소");
  const start = lodging ?? lodgingPlace ?? null;
  const stops = places.filter((p) => p.category !== "숙소");

  const groups = clusterIntoDays(stops, days);
  // 숙소에서 가까운 묶음을 먼저 배치(첫날 이동 부담을 줄임)
  if (start) groups.sort((a, b) => haversineKm(start, centroid(a)) - haversineKm(start, centroid(b)));

  const dayPlans: DayPlan[] = groups.map((g, i) => ({
    day: i + 1,
    placeIds: orderStops(g, start).map((p) => p.id),
    summary: null,
  }));
  return { days: dayPlans, unassigned: [], source: "draft" };
}
