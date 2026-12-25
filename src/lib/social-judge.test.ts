import { describe, expect, it } from "vitest";

import { type Content, socialPrompt } from "@/lib/social";
import { judgeMessage, parseReviews } from "@/lib/social-judge";

const content = JSON.parse(/\{"title":.*\}/.exec(socialPrompt())![0]) as Content;
const post = { kind: "mistake" as const, content, caption: "Oi" };
const good = { score: 9, why: "It works.", image: "Picture 2: two puzzle pieces.", sound: "Hear them join.", words: ["na praia", "not in the post"], slide: 2 };

describe("the judge's answer", () => {
  it("keeps the score and the ideas, and only words that are in the post", () => {
    expect(parseReviews(`Here: ${JSON.stringify([good])}`, [post])).toEqual([{ ...good, words: ["na praia"] }]);
  });
  it("leaves sound out when none of its words are there, or a picture number that isn't", () => {
    expect(parseReviews(JSON.stringify([{ ...good, words: ["outra"] }]), [post])[0]).toEqual({ score: 9, why: "It works.", image: good.image });
    expect(parseReviews(JSON.stringify([{ ...good, slide: 9 }]), [post])[0]).not.toHaveProperty("slide");
  });
  it("never puts a score on the wrong post", () => {
    expect(parseReviews(JSON.stringify([good]), [post, post])).toEqual([null, null]);
    expect(parseReviews("no", [post])).toEqual([null]);
    expect(parseReviews(JSON.stringify([{ ...good, score: 11 }]), [post])).toEqual([null]);
  });
  it("reads what a follower sees, not where it came from", () => {
    expect(judgeMessage([post])).toContain('Post 1, type mistake:\n{"title":"Em + a = na"');
  });
});
