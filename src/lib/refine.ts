import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Itinerary, Place } from "./types";

const RefineSchema = z.object({
  days: z.array(
    z.object({
      day: z.number().int(),
      place_ids: z.array(z.string()),
      summary: z.string().describe("그날 동선을 한두 문장으로. 왜 이 순서인지 포함"),
    }),
  ),
});

const SYSTEM = `너는 여행 동선을 다듬는 플래너다. 거리 기반 알고리즘이 만든 초안을 받는다.
- 초안의 날짜 묶음은 거리 기준이라 대체로 맞다. 꼭 필요할 때만 장소를 다른 날로 옮긴다.
- 식사 흐름을 맞춘다: 맛집은 점심(2~3번째)과 저녁(마지막 쪽)에, 카페는 식사 뒤에, 술집은 하루의 끝에 둔다.
- 같은 날 맛집이 3곳 이상이면 다른 날로 나누는 것을 고려한다.
- 모든 장소 id를 정확히 한 번씩 쓴다. 새 id를 만들지 않는다.
- summary는 한국어로, 사용자에게 말하듯 짧게 쓴다.`;

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

/** AI 결과가 모든 장소를 정확히 한 번씩 쓰는지 확인하고, 빠진 장소는 초안의 날짜로 되돌린다. */
export function reconcile(draft: Itinerary, aiDays: { day: number; place_ids: string[]; summary: string }[]): Itinerary {
  const valid = new Set(draft.days.flatMap((d) => d.placeIds));
  const used = new Set<string>();
  const days = aiDays
    .slice(0, draft.days.length)
    .map((d, i) => ({
      day: i + 1,
      placeIds: d.place_ids.filter((id) => valid.has(id) && !used.has(id) && used.add(id)),
      summary: d.summary || null,
    }));
  while (days.length < draft.days.length) days.push({ day: days.length + 1, placeIds: [], summary: null });

  for (const d of draft.days) {
    for (const id of d.placeIds) {
      if (!used.has(id)) {
        days[d.day - 1].placeIds.push(id);
        used.add(id);
      }
    }
  }
  return { days: days.filter((d) => d.placeIds.length), unassigned: draft.unassigned, source: "ai" };
}

/** 초안 동선을 AI가 식사 흐름 중심으로 다듬고 하루 요약을 붙인다. 실패하면 초안을 그대로 돌려준다. */
export async function refineItinerary(
  places: Place[],
  draft: Itinerary,
  model: string = process.env.ROUTE_MODEL ?? "claude-haiku-5-5",
): Promise<Itinerary> {
  if (!draft.days.length) return draft;
  const byId = new Map(places.map((p) => [p.id, p]));
  const lines = draft.days.map(
    (d) =>
      `Day ${d.day}: ` +
      d.placeIds
        .map((id) => {
          const p = byId.get(id)!;
          return `[${id}] ${p.name} (${p.category}${p.memo ? `, ${p.memo}` : ""}) @${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
        })
        .join(" -> "),
  );

  try {
    const response = await getClient().messages.parse({
      model,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(RefineSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: `초안 동선 (${draft.days.length}일):\n${lines.join("\n")}` }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return draft;
    return reconcile(draft, response.parsed_output.days);
  } catch (err) {
    console.error("refineItinerary failed, using draft", err);
    return draft;
  }
}
