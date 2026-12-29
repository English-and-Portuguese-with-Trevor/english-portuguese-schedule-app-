import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { type Earlier, endingFiles, ENDINGS, finish, FIRST_LESSONS, hasName, type Kind, type Lesson, openings, parsePosts, pickEndings, pickTopics, type Plan, socialMessage, socialPrompt, textFor, type Topic } from "@/lib/social";

const lesson = (id: string, title = id): Lesson => ({ id, title, deck: `pt-lesson-${id}` });
const material = {
  lessons: [...FIRST_LESSONS.map((id) => lesson(id)), lesson("review-ar-er-ir"), lesson("ser-estar", "Ser vs. Estar — To Be"), lesson("pix"), lesson("cafezinho"), lesson("weather"), lesson("texting"), lesson("family")],
  expressions: [
    { front: "bora", back: "let's go" },
    { front: "encher o saco", back: "to annoy someone" },
  ],
};
const at = new Date("2027-01-04T16:00:00Z");
const WEEK: Kind[] = ["verb", "mistake", "words", "choice", "expression", "quiz", "verb", "meaning", "words", "fill", "culture", "mistake", "question", "expression", "choice", "review"];
const topic: Topic = { kind: "mistake", lesson: { id: "ar", title: "-AR" } };

// The prompt's own example is what a right answer looks like.
const example = () => JSON.parse(/\{"title":.*\}/.exec(socialPrompt())![0]);

describe("pickTopics", () => {
  it("takes at least half the week from the first lessons, all taking turns, and never a review lesson", () => {
    const topics = pickTopics(WEEK.map((kind) => ({ at, kind })), material, []);
    const early = topics.filter((t) => FIRST_LESSONS.includes(t.lesson.id)).map((t) => t.lesson.id);
    expect(early.length).toBeGreaterThanOrEqual(8);
    expect(topics.some((t) => t.lesson.id.startsWith("review"))).toBe(false);
    expect(topics[10].lesson.id).toBe("cafezinho");
    expect(topics.at(-1)).toEqual({ kind: "review", lesson: { id: "", title: "A semana" } });
    expect(topics[4].card!.front).toBe("bora");
  });
  it("goes to the lesson with the fewest posts so far", () => {
    const used = (id: string): Earlier => ({ kind: "quiz", post_at: null, created_at: "2026-12-01T16:00:00Z", content: { lesson: { id, title: id } } });
    const earlier = FIRST_LESSONS.filter((id) => id !== "er").map(used);
    expect(pickTopics([{ at, kind: "quiz" }], material, earlier)[0].lesson.id).toBe("er");
  });
});

describe("the AI's part", () => {
  it("sends the lesson's text and what earlier posts taught", () => {
    const message = socialMessage([topic, { kind: "expression", lesson: { id: "", title: "" }, card: { front: "bora", back: "let's go" } }], (id) => `text of ${id}`, (t) => (t.lesson.id ? ["Não: before the verb"] : []));
    expect(message).toContain('From the lesson "-AR":\n<lesson>\ntext of ar\n</lesson>\nEarlier posts already taught:\n- Não: before the verb');
    expect(message).toContain("Post 2, an expression");
    expect(message).toContain("The expression: bora = let's go");
  });
  it("reads a whole post back, with the last slide's words in rows", () => {
    const [post] = parsePosts(`Here: ${JSON.stringify([example()])}`, [topic]);
    expect(post!.slides).toHaveLength(5);
    expect(post!.slides[4].turn!.chips).toEqual([["em casa", "no trabalho"], ["na escola"]]);
    expect(finish(topic, post!)).toMatchObject({ key: "mistake:ar:Em + a = na", title: "Em + a = na", hook: "One of these is wrong" });
  });
  it("puts only friends who exist on the pictures, and always one on the first", () => {
    const post = example();
    Object.assign(post.slides[0], { friends: ["bia-waving"] });
    Object.assign(post.slides[1], { friends: ["ana-hug", "ben-flying", "camila-evening-wink"] });
    // A student called Ana doesn't clash with the friend.
    const [read] = parsePosts(JSON.stringify([post]), [topic], ["Ana", "Lucas"]);
    expect(read!.slides.slice(0, 3).map((slide) => slide.friends)).toEqual([["lucas-thinking"], ["ana-hug", "camila-evening-wink"], undefined]);
  });
  it("leaves out a post that's incomplete, breaks a rule or names a student", () => {
    const wrong = (change: (post: ReturnType<typeof example>) => void) => {
      const post = example();
      change(post);
      return parsePosts(JSON.stringify([post]), [topic], ["Stephen"])[0];
    };
    expect(wrong(() => {})).not.toBeNull();
    expect(wrong((p) => p.slides[0].blocks.push({ kind: "video" }))).toBeNull();
    expect(wrong((p) => (p.slides[1].blocks[1].text = "x".repeat(200)))).toBeNull();
    expect(wrong((p) => delete p.slides[4].turn)).toBeNull();
    expect(wrong((p) => (p.page.quiz[0].answer = 3))).toBeNull();
    expect(wrong((p) => p.page.quiz.pop())).toBeNull();
    expect(wrong((p) => (p.caption = "Onde tu mora?"))).toBeNull();
    expect(wrong((p) => (p.caption = "Go to https://x.com"))).toBeNull();
    expect(wrong((p) => (p.caption = "O Stephen está na praia."))).toBeNull();
    expect(parsePosts("Sorry, no.", [topic])).toEqual([null]);
  });
  it("knows a name from a word", () => {
    expect(hasName("I will go.", ["Will"])).toBe(false);
    expect(hasName("Ask Will.", ["will"])).toBe(true);
  });
});

describe("openings", () => {
  const day = (...times: string[]) => times.map((time) => ({ time, kind: "words" as const }));
  const plan: Plan = [day("09:00", "13:00", "17:00"), day("09:00", "17:00"), [], [], [], day("17:00", "09:00"), []];
  const iso = (list: { at: Date }[]) => list.map((o) => o.at.toISOString());

  it("follows the plan at Denver's clock, across the time change", () => {
    const now = new Date("2027-03-12T18:00:00Z"); // Friday 11 AM in Denver; the clocks change on Sunday.
    expect(iso(openings(now, plan, [], 5))).toEqual(["2027-03-13T00:00:00.000Z", "2027-03-14T15:00:00.000Z", "2027-03-14T19:00:00.000Z", "2027-03-14T23:00:00.000Z", "2027-03-15T15:00:00.000Z"]);
  });
  it("skips openings that have a post, moved ones included", () => {
    const now = new Date("2027-03-14T06:00:00Z");
    const taken = [new Date("2027-03-14T19:00:00Z"), new Date("2027-03-15T20:00:00Z")]; // Sunday's 1 PM, and Monday at 2 PM
    expect(iso(openings(now, plan, taken, 3))).toEqual(["2027-03-14T15:00:00.000Z", "2027-03-14T23:00:00.000Z", "2027-03-15T23:00:00.000Z"]);
  });
});

describe("textFor", () => {
  const post = { id: "1a2b3c4d-0000", caption: "Say this.", tags: ["portuguese"], lesson: { id: "pix", title: "O Pix" }, page: true };
  it("sends each network's readers to the free page the way they can get there", () => {
    expect(textFor("facebook", post)).toBe("Say this.\n\nPractice this one free: https://englishandportuguesewithtrevor.com/links/#/p/1a2b3c4d\n\nPictures made with AI.\n\n#portuguese");
    expect(textFor("instagram", { ...post, bio: true })).toBe("Say this.\n\nPractice this one free: tap the link in my bio, then Free Portuguese Practice.\n\n#portuguese");
    // His bio doesn't lead there yet: the address itself, never a line that isn't true.
    expect(textFor("instagram", post)).toContain("Practice this one free: englishandportuguesewithtrevor.com/links\n");
    expect(textFor("tiktok", post)).toContain("Practice this one free: englishandportuguesewithtrevor.com/links\n");
    expect(textFor("instagram", { ...post, page: false })).toContain("More Portuguese at englishandportuguesewithtrevor.com");
  });
  it("says the pictures are made with AI where Buffer has no label, unless the post is directly from him", () => {
    expect(textFor("tiktok", post)).toContain("\n\nPictures made with AI.\n\n#");
    expect(textFor("instagram", post)).not.toContain("made with AI");
    expect(textFor("facebook", { ...post, ai: false })).not.toContain("made with AI");
  });
});

describe("the ending of a post", () => {
  const ids = Object.keys(ENDINGS) as (keyof typeof ENDINGS)[];
  const was = (...endings: (string | undefined)[]) => endings.map((ending) => ({ content: { ending } }));
  const plain = (count: number) => Array.from({ length: count }, () => ({ slides: [] }));
  it("has its files here for Buffer", () => {
    for (const id of ids) {
      const { clip, still } = endingFiles(id);
      for (const url of [clip, still]) expect(existsSync(`public${new URL(url).pathname}`), url).toBe(true);
    }
  });
  it("takes turns, the ones with more weight slightly more often, and never the same one twice in a row", () => {
    // Four in one color and five in the other, turn by turn: the first eight are all different.
    expect(new Set(pickEndings(plain(8), [])).size).toBe(8);
    const picked = pickEndings(plain(2200), was("five-minutes", "just-one-more", undefined));
    picked.forEach((id, i) => expect(id).not.toBe(picked[i - 1]));
    expect(picked[0]).not.toBe("five-minutes-web");
    for (const id of ids) {
      const share = picked.filter((p) => p === id).length / picked.length;
      expect(share, id).toBeGreaterThan(ENDINGS[id].weight === 3 ? 0.12 : 0.08);
      expect(share, id).toBeLessThan(ENDINGS[id].weight === 3 ? 0.15 : 0.11);
    }
  });
  it("shows his address in one color, then in the other, and an older cut keeps its own file", () => {
    const colors = (picked: ReturnType<typeof pickEndings>) => picked.map((id) => ENDINGS[id].address);
    const picked = colors(pickEndings(plain(40), []));
    picked.forEach((color, i) => expect(color).not.toBe(picked[i - 1]));
    expect(colors(pickEndings(plain(1), was("the-usual-web", "five-minutes-web")))).toEqual(["brown"]);
    expect(colors(pickEndings(plain(1), was(undefined, "five-minutes-web")))).toEqual(["green"]);
    const total = (color: string) => ids.filter((id) => ENDINGS[id].address === color).reduce((sum, id) => sum + ENDINGS[id].weight, 0);
    expect(total("green")).toBe(total("brown"));
    for (const url of Object.values(endingFiles("five-minutes"))) expect(existsSync(`public${new URL(url).pathname}`), url).toBe(true);
    // A post saved with the old name goes out with his web address too: no file without it can be sent.
    expect(endingFiles("five-minutes")).toEqual(endingFiles("five-minutes-web"));
    for (const id of Object.keys(ENDINGS) as (keyof typeof ENDINGS)[]) for (const url of Object.values(endingFiles(id))) expect(url).toContain("-web");
  });
  it("lets another go first when its friends are already on the post's pictures", () => {
    const with_ = (...friends: string[]) => [{ slides: [{ friends }, {}] }];
    expect(ENDINGS[pickEndings(with_("duda-laughing", "ben-aha", "teo-tired", "camila-evening-wink"), [])[0]].cast).not.toEqual(expect.arrayContaining(["duda"]));
    expect(pickEndings(with_("duda-laughing", "livia-no", "ben-aha", "teo-tired", "camila-wink", "nanda-hello", "juliana-thinking"), [])).toEqual(["both-web"]);
    // Everyone's there: still one, and still not the last one again.
    expect(pickEndings(with_("duda-a", "livia-a", "ben-a", "teo-a", "camila-a", "nanda-a", "juliana-a", "lucas-a"), was("just-one-more"))[0]).not.toBe("just-one-more-web");
  });
});
