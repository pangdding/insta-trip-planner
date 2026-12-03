import { ItineraryView } from "@/components/ItineraryView";
import { planTripCached } from "@/lib/pipeline";
import { getTrip } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { id } = await params;
  const { days: daysParam } = await searchParams;
  const trip = getTrip(id);
  if (!trip || !trip.places.length) {
    return (
      <main>
        <h1>아직 저장된 장소가 없어요</h1>
        <p className="muted">인스타에서 가고 싶은 게시물을 DM으로 공유해 주세요.</p>
      </main>
    );
  }
  const days = Math.min(7, Math.max(1, Number(daysParam) || 2));
  const itinerary = await planTripCached(trip.id, trip.places, days);

  return (
    <main>
      <h1>내 여행 동선</h1>
      <p className="muted">
        저장한 장소 {trip.places.length}곳 ·{" "}
        {[1, 2, 3, 4].map((n) => (
          <a key={n} href={`?days=${n}`} style={{ marginRight: 8, fontWeight: n === days ? 700 : 400 }}>
            {n}일
          </a>
        ))}
      </p>
      <ItineraryView itinerary={itinerary} places={trip.places} />
    </main>
  );
}
