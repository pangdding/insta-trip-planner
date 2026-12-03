"use client";

import { useState } from "react";
import { ItineraryView } from "@/components/ItineraryView";
import type { ExtractedPlace, Itinerary, Place } from "@/lib/types";

interface PlanResponse {
  places: Place[];
  unmatched: ExtractedPlace[];
  itinerary: Itinerary;
  error?: string;
}

export default function Home() {
  const [text, setText] = useState("");
  const [days, setDays] = useState(2);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, days }),
      });
      const body = (await res.json()) as PlanResponse;
      if (!res.ok) throw new Error(body.error ?? "요청 실패");
      setResult(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "요청 실패");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1>맛집 동선 메이커</h1>
      <p className="muted">인스타 게시물 캡션을 붙여넣으면 가게를 찾아 날짜별 동선을 짜드려요.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"예) 성수 카페 투어 ☕️\n📍 어니언 성수\n📍 대림창고\n점심은 #소문난성수감자탕"}
      />
      <div className="row">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}일
            </option>
          ))}
        </select>
        <button disabled={loading || !text.trim()} onClick={submit}>
          {loading ? "동선 짜는 중…" : "동선 짜기"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {result && (
        <>
          <ItineraryView itinerary={result.itinerary} places={result.places} />
          {result.unmatched.length > 0 && (
            <p className="muted">지도에서 못 찾은 곳: {result.unmatched.map((u) => u.name).join(", ")}</p>
          )}
        </>
      )}
    </main>
  );
}
