/**
 * 캡션 하나로 전체 흐름을 터미널에서 시험한다.
 * 사용법: npm run try -- "캡션 텍스트" [일수]
 * 필요한 키: ANTHROPIC_API_KEY, KAKAO_REST_API_KEY (해외면 GOOGLE_MAPS_API_KEY)
 */
import { planTrip, processCaption } from "../src/lib/pipeline";

const [caption, daysArg] = process.argv.slice(2);
if (!caption) {
  console.error('사용법: npm run try -- "캡션 텍스트" [일수]');
  process.exit(1);
}

const { extracted, matched, unmatched } = await processCaption(caption);
console.log(`추출 ${extracted.length}곳 / 지도 매칭 ${matched.length}곳 / 실패 ${unmatched.length}곳`);
for (const p of matched) console.log(`  ✓ ${p.name} (${p.category}) → ${p.address} [${p.provider}]`);
for (const u of unmatched) console.log(`  ✗ ${u.name} (${u.areaHint ?? "지역 단서 없음"})`);

const plan = await planTrip(matched, Number(daysArg) || 2);
const byId = new Map(matched.map((p) => [p.id, p]));
for (const d of plan.days) {
  console.log(`\n${d.day}일차${d.summary ? ` - ${d.summary}` : ""}`);
  d.placeIds.forEach((id, i) => console.log(`  ${i + 1}. ${byId.get(id)?.name}`));
}
