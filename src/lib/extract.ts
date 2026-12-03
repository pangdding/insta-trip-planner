import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { CATEGORIES, type ExtractedPlace } from "./types";

const ExtractionSchema = z.object({
  places: z.array(
    z.object({
      name: z.string().describe("가게/장소의 정식 상호명. 지점명이 있으면 포함"),
      category: z.enum(CATEGORIES),
      area_hint: z.string().nullable().describe("동네/도시 단서"),
      address_hint: z.string().nullable().describe("캡션에 적힌 주소 그대로"),
      country_code: z.string().nullable().describe("ISO 3166-1 alpha-2, 예: KR, JP"),
      memo: z.string().nullable().describe("추천 메뉴, 웨이팅 팁 등 한 줄"),
    }),
  ),
});

const SYSTEM = `너는 인스타그램 여행·맛집 게시물 캡션에서 실제로 방문할 수 있는 장소를 뽑는 도우미다.
- 캡션에 이름이 명시된 가게, 카페, 술집, 관광지, 쇼핑 장소, 숙소만 뽑는다. 추측해서 만들어내지 않는다.
- 해시태그(#성수맛집 등)는 지역 단서로만 쓰고, 해시태그 자체를 장소로 뽑지 않는다. 단, "#가게이름" 형태로 상호가 명확하면 뽑는다.
- "📍" 뒤나 "위치:", "주소:" 뒤의 텍스트는 주소나 상호일 가능성이 높다.
- 같은 장소가 여러 번 나오면 하나로 합친다.
- 장소가 없으면 빈 배열을 돌려준다.`;

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

/** 인스타 캡션(또는 사용자가 붙여넣은 글)에서 장소 후보를 뽑는다. */
export async function extractPlaces(caption: string): Promise<ExtractedPlace[]> {
  const text = caption.trim();
  if (!text) return [];

  const response = await getClient().messages.parse({
    model: process.env.EXTRACT_MODEL ?? "claude-haiku-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(ExtractionSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `<caption>\n${text}\n</caption>` }],
  });

  if (response.stop_reason === "refusal" || !response.parsed_output) {
    return [];
  }

  return response.parsed_output.places.map((p) => ({
    name: p.name.trim(),
    category: p.category,
    areaHint: p.area_hint,
    addressHint: p.address_hint,
    countryCode: p.country_code?.toUpperCase() ?? null,
    memo: p.memo,
  }));
}
