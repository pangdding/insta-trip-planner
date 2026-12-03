import type { Itinerary, Place } from "@/lib/types";

export function ItineraryView({ itinerary, places }: { itinerary: Itinerary; places: Place[] }) {
  const byId = new Map(places.map((p) => [p.id, p]));
  return (
    <>
      {itinerary.days.map((d) => (
        <section className="day" key={d.day}>
          <h2>{d.day}일차</h2>
          {d.summary && <p className="muted">{d.summary}</p>}
          <ol>
            {d.placeIds.map((id) => {
              const p = byId.get(id);
              if (!p) return null;
              return (
                <li key={id}>
                  <a href={p.mapUrl} target="_blank" rel="noreferrer">
                    {p.name}
                  </a>
                  <span className="tag">{p.category}</span>
                  {p.memo && <div className="muted">{p.memo}</div>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}
