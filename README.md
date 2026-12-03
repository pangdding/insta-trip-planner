# 맛집 동선 메이커 (insta-trip-planner)

인스타그램에서 가고 싶은 맛집·가게 게시물을 **서비스 계정에 DM으로 공유**하면, 캡션 속 가게를 찾아 저장하고 **날짜별 여행 동선**을 짜주는 웹서비스입니다.

## 동작 흐름

1. 사용자가 인스타 게시물을 서비스 계정에 DM으로 공유
2. Meta 웹훅이 `/api/instagram/webhook`으로 캡션(`ig_post` 첨부의 `title`)을 전달
3. Claude가 캡션에서 가게 이름·카테고리·지역 단서를 추출 (`src/lib/extract.ts`)
4. 국내는 카카오 로컬, 해외는 Google Places로 좌표를 찾음 (`src/lib/geocode.ts`)
5. 거리 기반 알고리즘으로 날짜별 초안 동선을 만듦, 비용 0원 (`src/lib/route.ts`)
6. Claude가 식사 흐름에 맞게 순서를 다듬고 하루 요약을 붙임 (`src/lib/refine.ts`)
7. 봇이 "N곳 저장했어요 + 내 여행 링크"로 DM 답장, 링크(`/trip/[id]`)에서 동선 확인

인스타 연결 없이도 첫 화면(`/`)에 캡션을 붙여넣어 시험할 수 있습니다.

## 지금 상태 (1단계)

- [x] 캡션 → 장소 추출 → 지도 매칭 → 날짜별 동선
- [x] 인스타 DM 웹훅 수신, 서명 검증, DM 답장
- [x] 단위 테스트 (동선 알고리즘, 웹훅 파싱, 지도 검색, AI 결과 검증)
- [ ] 실제 키로 정확도 측정 (키 준비 후)
- [ ] 릴스 공유 시 캡션이 오는지 실제 확인 (Meta 문서에 릴스 언급 없음)
- [ ] 저장소를 Supabase로 교체 (지금은 서버 메모리라 재시작하면 사라짐) → 2단계
- [ ] 지도 화면, 애매한 매칭 직접 고르기, 광고 배너 자리 → 2단계

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # 키 채우기
npm test                     # 단위 테스트 (키 없이 실행됨)
npm run try -- "📍어니언 성수 📍대림창고 점심은 소문난감자탕" 2   # 터미널에서 전체 흐름 시험
npm run dev                  # http://localhost:3000
```

## 준비해야 할 계정과 키

| 무엇 | 어디서 | `.env.local` 이름 |
|---|---|---|
| Claude API 키 | platform.claude.com → API Keys | `ANTHROPIC_API_KEY` |
| 카카오 REST API 키 | developers.kakao.com → 내 애플리케이션 → 앱 키 | `KAKAO_REST_API_KEY` |
| Google Places API (New) 키 | console.cloud.google.com → Places API (New) 사용 설정 → 사용자 인증 정보 | `GOOGLE_MAPS_API_KEY` |
| 인스타 비즈니스/크리에이터 계정 | 인스타 앱 → 설정 → 계정 유형 전환 | - |
| Meta 앱 (Instagram API with Instagram Login) | developers.facebook.com → 앱 만들기 → Instagram 제품 추가 | `IG_APP_SECRET`, `IG_ACCESS_TOKEN` |
| 웹훅 확인 문자열 | 직접 아무 문자열이나 정함 | `IG_VERIFY_TOKEN` |

Meta 앱 설정에서 웹훅 콜백 URL을 `https://<배포 주소>/api/instagram/webhook`으로, 확인 토큰을 `IG_VERIFY_TOKEN`과 같은 값으로 넣고 `messages` 필드를 구독합니다. 일반 사용자에게 열려면 `instagram_business_manage_messages` 권한 앱 검수가 필요합니다. 검수 전에는 앱에 등록한 테스터 계정만 쓸 수 있습니다.

## 비용 메모

- 동선 초안은 AI 없이 계산하고, AI는 다듬기와 요약에만 씁니다.
- `/trip/[id]`는 같은 장소·일수면 AI를 다시 부르지 않습니다.
- 기본 모델은 `claude-haiku-5-5`(`EXTRACT_MODEL`, `ROUTE_MODEL`)이고, 여행 페이지에서 "다시 짜줘"를 누를 때만 `claude-opus-5-5`(`REROUTE_MODEL`)를 씁니다. 정확도가 부족하면 환경변수로 바꿔 비교하세요.
