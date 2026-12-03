import { NextResponse } from "next/server";
import { z } from "zod";
import { planTrip, processCaption } from "@/lib/pipeline";

export const runtime = "nodejs";

const Body = z.object({
  text: z.string().min(1).max(5000),
  days: z.number().int().min(1).max(7).default(2),
  useAi: z.boolean().default(true),
});

/** 웹에서 캡션을 붙여넣어 바로 테스트하는 엔드포인트 (인스타 연결 없이) */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "text(1~5000자)와 days(1~7)가 필요합니다" }, { status: 400 });
  const { text, days, useAi } = parsed.data;

  const { extracted, matched, unmatched } = await processCaption(text);
  const itinerary = await planTrip(matched, days, useAi);
  return NextResponse.json({ extracted, places: matched, unmatched, itinerary });
}
