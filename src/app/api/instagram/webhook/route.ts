import { after, NextResponse } from "next/server";
import { parseWebhook, sendDm, verifySignature, type SharedPost, type TextMessage } from "@/lib/instagram";
import { processCaption } from "@/lib/pipeline";
import { addPlaces, tripIdFor } from "@/lib/store";

export const runtime = "nodejs";

/** Meta 웹훅 등록 시 한 번 호출되는 확인 요청 */
export function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === process.env.IG_VERIFY_TOKEN && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.IG_APP_SECRET;
  if (secret && !verifySignature(raw, req.headers.get("x-hub-signature-256"), secret)) {
    return new Response("bad signature", { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const { posts, texts } = parseWebhook(body);

  // 1단계 검증용 로그: 게시물/릴스 공유 때 캡션이 실제로 오는지 확인한다.
  for (const p of posts) {
    console.log(
      `[ig-share] type=${p.attachmentType} media=${p.mediaId ?? "-"} caption=${p.caption ? `${p.caption.length}자` : "없음"}`,
    );
  }

  // Meta는 빠른 200 응답을 기대하므로, 무거운 처리는 응답 뒤에 한다.
  after(async () => {
    for (const p of posts) await handleShare(p);
    for (const t of texts) await handleText(t);
  });

  return NextResponse.json({ ok: true });
}

function tripLink(senderId: string) {
  const base = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";
  return `${base}/trip/${tripIdFor(senderId)}`;
}

async function saveAndReply(senderId: string, caption: string, sourceUrl: string | null) {
  const { extracted, matched, unmatched } = await processCaption(caption, sourceUrl);
  const added = addPlaces(tripIdFor(senderId), matched);

  if (!extracted.length) {
    await sendDm(senderId, "이 게시물에서는 가게 이름을 찾지 못했어요. 가게 이름이나 주소를 메시지로 보내주시면 저장할게요.");
    return;
  }
  const names = added.map((p) => `· ${p.name} (${p.category})`).join("\n");
  const missed = unmatched.length ? `\n지도에서 못 찾은 곳: ${unmatched.map((u) => u.name).join(", ")}` : "";
  const head = added.length ? `${added.length}곳을 저장했어요.\n${names}` : "이미 저장된 곳이에요.";
  await sendDm(senderId, `${head}${missed}\n\n내 여행 동선 보기: ${tripLink(senderId)}`);
}

async function handleShare(p: SharedPost) {
  if (!p.caption) {
    await sendDm(p.senderId, "이 게시물은 캡션을 받아오지 못했어요. 캡션을 복사해서 메시지로 보내주세요.");
    return;
  }
  await saveAndReply(p.senderId, p.caption, p.url);
}

async function handleText(t: TextMessage) {
  await saveAndReply(t.senderId, t.text, null);
}
