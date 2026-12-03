import { createHmac, timingSafeEqual } from "node:crypto";

/** 사용자가 서비스 계정에 DM으로 공유한 게시물 한 건 */
export interface SharedPost {
  senderId: string;
  mediaId: string | null;
  url: string | null;
  /** 게시물 캡션. Meta가 attachment payload의 title로 보내준다. */
  caption: string | null;
  attachmentType: string;
  timestamp: number;
}

/** 사용자가 DM으로 보낸 일반 텍스트(캡션을 직접 붙여넣은 경우 등) */
export interface TextMessage {
  senderId: string;
  text: string;
  timestamp: number;
}

interface WebhookAttachment {
  type?: string;
  payload?: { ig_post_media_id?: string; reel_video_id?: string; url?: string; title?: string };
}

interface WebhookMessaging {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: WebhookAttachment[] };
}

interface WebhookBody {
  object?: string;
  entry?: Array<{ id?: string; messaging?: WebhookMessaging[] }>;
}

/**
 * 게시물 공유로 보는 attachment 종류.
 * - ig_post: 2025-11-03 도입, 2026-02-01부터 게시물 공유의 표준 타입 (Meta 문서 확인)
 * - share: 구 타입 (호환용)
 * - ig_reel: 릴스 공유. 문서에 캡션 포함 여부가 없어 실제 수신으로 확인 필요
 */
const SHARE_TYPES = new Set(["ig_post", "share", "ig_reel"]);

export function parseWebhook(body: unknown): { posts: SharedPost[]; texts: TextMessage[] } {
  const posts: SharedPost[] = [];
  const texts: TextMessage[] = [];
  const b = body as WebhookBody;
  if (b?.object !== "instagram") return { posts, texts };

  for (const entry of b.entry ?? []) {
    for (const m of entry.messaging ?? []) {
      const senderId = m.sender?.id;
      if (!senderId || !m.message || m.message.is_echo) continue;
      const timestamp = m.timestamp ?? Date.now();

      // 같은 게시물이 ig_post와 share 두 개로 올 수 있어 media id/url로 중복 제거
      const seen = new Set<string>();
      for (const a of m.message.attachments ?? []) {
        if (!a.type || !SHARE_TYPES.has(a.type)) continue;
        const mediaId = a.payload?.ig_post_media_id ?? a.payload?.reel_video_id ?? null;
        const key = mediaId ?? a.payload?.url ?? "";
        if (seen.has(key)) continue;
        seen.add(key);
        posts.push({
          senderId,
          mediaId,
          url: a.payload?.url ?? null,
          caption: a.payload?.title?.trim() || null,
          attachmentType: a.type,
          timestamp,
        });
      }
      if (m.message.text?.trim()) texts.push({ senderId, text: m.message.text.trim(), timestamp });
    }
  }
  return { posts, texts };
}

/** Meta가 보낸 웹훅인지 X-Hub-Signature-256 헤더로 확인한다. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const got = header.slice("sha256=".length);
  if (got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

/**
 * 사용자에게 DM으로 답장한다 (Instagram API with Instagram Login 기준).
 * [확인 필요] 엔드포인트와 버전은 Meta 앱 설정 방식에 따라 다를 수 있다.
 */
export async function sendDm(recipientId: string, text: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token) {
    console.warn("IG_ACCESS_TOKEN not set; skipping DM reply:", text);
    return;
  }
  const version = process.env.IG_GRAPH_VERSION ?? "v24.0";
  const res = await fetchImpl(`https://graph.instagram.com/${version}/me/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
  });
  if (!res.ok) console.error("sendDm failed", res.status, await res.text());
}
