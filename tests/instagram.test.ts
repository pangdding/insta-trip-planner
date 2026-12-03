import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseWebhook, verifySignature } from "@/lib/instagram";

// Meta 문서의 전환기 예시 형태: 같은 게시물이 share와 ig_post 두 개로 온다
const transitionPayload = {
  object: "instagram",
  entry: [
    {
      id: "17841400000000000",
      time: 1762300000,
      messaging: [
        {
          sender: { id: "USER_IGSID" },
          recipient: { id: "17841400000000000" },
          timestamp: 1762300000000,
          message: {
            mid: "mid.1",
            attachments: [
              { type: "share", payload: { url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1&signature=x" } },
              {
                type: "ig_post",
                payload: {
                  ig_post_media_id: "18139494541428835",
                  url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1&signature=x",
                  title: "성수 맛집 정리 📍어니언 성수 📍소문난감자탕",
                },
              },
            ],
          },
        },
      ],
    },
  ],
};

describe("parseWebhook", () => {
  it("ig_post에서 캡션(title)과 media id를 꺼낸다", () => {
    const { posts } = parseWebhook(transitionPayload);
    const withCaption = posts.find((p) => p.attachmentType === "ig_post");
    expect(withCaption?.caption).toContain("어니언 성수");
    expect(withCaption?.mediaId).toBe("18139494541428835");
    expect(withCaption?.senderId).toBe("USER_IGSID");
  });

  it("텍스트 메시지는 따로 모은다", () => {
    const { texts, posts } = parseWebhook({
      object: "instagram",
      entry: [{ messaging: [{ sender: { id: "u" }, message: { mid: "m", text: " 📍 대림창고 " } }] }],
    });
    expect(posts).toHaveLength(0);
    expect(texts[0].text).toBe("📍 대림창고");
  });

  it("내가 보낸 메시지(echo)와 인스타가 아닌 웹훅은 무시한다", () => {
    expect(parseWebhook({ object: "page", entry: [] }).posts).toHaveLength(0);
    const echo = parseWebhook({
      object: "instagram",
      entry: [{ messaging: [{ sender: { id: "u" }, message: { is_echo: true, text: "hi" } }] }],
    });
    expect(echo.texts).toHaveLength(0);
  });
});

describe("verifySignature", () => {
  it("올바른 서명만 통과시킨다", () => {
    const body = JSON.stringify(transitionPayload);
    const sig = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
    expect(verifySignature(body, sig, "secret")).toBe(true);
    expect(verifySignature(body, sig, "other")).toBe(false);
    expect(verifySignature(body, null, "secret")).toBe(false);
  });
});
