import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: {} as Record<string, unknown>, inserted: [] as { table: string; rows: unknown }[], updated: [] as { table: string; fields: unknown }[], ask: vi.fn() }));
vi.mock("@/lib/integration-status", () => ({
  createServerJobClient: () => ({
    rpc: async () => ({ data: { pool_cost: 0, period_cost: 0 } }),
    from: (table: string) => {
      const answer = { data: mocks.rows[table], error: null };
      const chain: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(answer), single: async () => answer };
      for (const name of ["select", "eq", "neq", "in", "order", "limit"]) chain[name] = () => chain;
      chain.update = (fields: unknown) => (mocks.updated.push({ table, fields }), chain);
      chain.insert = async (rows: unknown) => {
        mocks.inserted.push({ table, rows });
        return { error: null };
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/site-files", () => ({
  siteFile: async (name: string) => (name === "lessons" ? ["ar", "er", "pix", "cafezinho"].map((id) => ({ id, title: id, deck: `pt-lesson-${id}` })) : { ar: { text: "AR TEXT" }, er: { text: "ER TEXT" } }),
}));
vi.mock("@/lib/ai", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/ai")>()), askClaude: mocks.ask }));

import { ENDINGS, socialPrompt } from "@/lib/social";
import { judgePrompt } from "@/lib/social-judge";
import { upcoming } from "@/lib/holidays";
import { bestOfEach, draftHolidays, draftPosts, missingHolidays } from "@/lib/social-jobs";

const example = JSON.parse(/\{"title":.*\}/.exec(socialPrompt())![0]);

it("writes a draft for each opening, the review last from the week's own posts, and leaves out one that breaks a rule", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "k");
  const day = [{ time: "09:00", kind: "quiz" }, { time: "17:00", kind: "verb" }];
  mocks.rows = {
    social_settings: { plan: [day, day, day, day, day, day, [...day, { time: "19:00", kind: "review" }]], networks: ["instagram"] },
    social_posts: [],
    ai_settings: { enabled: true, tools_cap: 30 },
    profiles: [{ id: "t", role: "admin", full_name: "Trevor L" }, { id: "s", role: "student", full_name: "Stephen A" }],
    decks: [],
    lesson_content: [{ id: "pix", text: "PIX TEXT" }, { id: "cafezinho", text: "CAFE TEXT" }],
  };
  const seen: string[] = [];
  mocks.ask.mockImplementation(async (_client: unknown, system: unknown, [{ content }]: { content: string }[]) => {
    if (system === judgePrompt()) {
      // The judge finds the first post of each batch weak.
      const count = content.match(/^Post \d+, type/gm)!.length;
      return { reply: JSON.stringify(Array.from({ length: count }, (_, i) => ({ score: i ? 9 : 5, why: "Because." }))), usage: { input_tokens: 1, output_tokens: 1 }, stopReason: "end_turn" };
    }
    seen.push(content);
    const count = content.match(/^Post \d/gm)!.length;
    // The very first post answers with a student's name in it.
    const posts = Array.from({ length: count }, (_, i) => ({ ...example, caption: seen.length === 1 && i === 0 ? "O Stephen mora no Rio." : example.caption }));
    return { reply: JSON.stringify(posts), usage: { input_tokens: 1, output_tokens: 1 }, stopReason: "end_turn" };
  });

  const { made, dropped } = await draftPosts();
  // 15 in the plan and 4 more, less the one with a name in it; two batches for the judge.
  expect([made, dropped]).toEqual([16, 2]);
  const drafts = mocks.inserted.find((i) => i.table === "social_posts")!.rows as { kind: string; status: string; review: { score: number }; content: { lesson: { id: string }; slides: unknown[]; page: unknown; ending?: string } }[];
  expect(drafts).toHaveLength(18);
  expect(drafts.filter((d) => d.status === "skipped").map((d) => d.review.score)).toEqual([5, 5]);
  for (const draft of drafts) expect(draft).not.toHaveProperty("post_at");
  // Every post he'll see ends on a scene, never the same one twice in a row.
  const seenByHim = drafts.filter((d) => d.status === "draft").map((d) => d.content.ending);
  seenByHim.forEach((id, i) => {
    expect(Object.keys(ENDINGS)).toContain(id);
    expect(id).not.toBe(seenByHim[i - 1]);
  });
  expect(drafts.filter((d) => d.status === "skipped").every((d) => !d.content.ending)).toBe(true);
  expect(drafts.filter((d) => ["ar", "er"].includes(d.content.lesson.id)).length).toBeGreaterThanOrEqual(9);
  for (const draft of drafts) expect(draft.content.slides).toHaveLength(5);
  // The review, when the week before it has five posts, looks back at them; the students' names are never sent.
  expect(seen.at(-1)).toMatch(/The week's posts:|quiz: slide 1 asks/);
  expect(seen.join()).not.toContain("Stephen");
  expect(seen.join()).toContain("AR TEXT");
  expect(mocks.inserted.filter((i) => i.table === "ai_turns").length).toBe(seen.length + 2);
});

it("writes the next holidays' posts well ahead, and leaves him the best two for each of their days", async () => {
  mocks.inserted.length = mocks.updated.length = 0;
  const now = new Date("2027-01-02T14:00:00Z");
  mocks.rows = {
    social_settings: { networks: ["instagram"], holidays_skipped: ["valentines-2027"] },
    // MLK has something for both days; Carnaval only for the day before.
    social_posts: [["mlk-2027", "2027-01-17"], ["mlk-2027", "2027-01-18"], ["carnaval-2027", "2027-02-08"]].map(([holiday, for_day]) => ({ kind: "words", status: "holiday", holiday, for_day, post_at: null, created_at: "2027-01-01T00:00:00Z", content: { title: "Bom Carnaval!", key: `holiday:${holiday.slice(0, -5)}:x`, ending: "both-web" } })),
    ai_settings: { enabled: true, tools_cap: 30 },
    profiles: [{ id: "t", role: "admin", full_name: "Trevor L" }],
    lesson_content: [{ id: "carnaval", text: "CARNAVAL ARTICLE" }],
  };
  const seen: string[] = [];
  mocks.ask.mockImplementation(async (_client: unknown, system: unknown, [{ content }]: { content: string }[]) => {
    const usage = { input_tokens: 1, output_tokens: 1 };
    if (system === judgePrompt()) {
      const count = content.match(/^Post \d+, type/gm)!.length;
      return { reply: JSON.stringify(Array.from({ length: count }, (_, i) => ({ score: [7, 5, 9][i % 3], why: "Because." }))), usage, stopReason: "end_turn" };
    }
    seen.push(content);
    return { reply: JSON.stringify(Array.from({ length: content.match(/^Post \d/gm)!.length }, () => example)), usage, stopReason: "end_turn" };
  });
  expect(await draftHolidays(now)).toEqual({ made: 6, holidays: ["carnaval-2027", "presidents-2027"] });
  const calendar = mocks.updated.find((u) => u.table === "social_settings")!.fields as { holidays: { day: string; list: { key: string }[] } };
  expect(calendar.holidays.day).toBe("2027-01-02");
  expect(calendar.holidays.list[0].key).toBe("mlk-2027");
  const [carnaval, presidents] = mocks.inserted.filter((i) => i.table === "social_posts").map((i) => i.rows as { status: string; holiday: string; for_day: string; review: { score: number }; content: { ending?: string; key: string; lesson: { title: string } } }[]);
  expect(carnaval.map((d) => [d.for_day, d.status, d.review.score])).toEqual([["2027-02-09", "holiday", 7], ["2027-02-09", "skipped", 5], ["2027-02-09", "holiday", 9]]);
  expect(carnaval[0].content).toMatchObject({ lesson: { id: "", title: "Carnaval" }, key: "holiday:carnaval:Em + a = na" });
  expect(presidents.map((d) => d.for_day)).toEqual([...Array(3).fill("2027-02-14"), ...Array(3).fill("2027-02-15")]);
  expect(presidents.filter((d) => d.status === "holiday").every((d) => d.content.ending)).toBe(true);
  for (const draft of [...carnaval, ...presidents]) expect(draft).not.toHaveProperty("post_at");
  expect(seen[0]).toContain("Carnaval (Carnaval), Tuesday, February 9. This post goes out on the day itself");
  expect(seen[0]).toContain("CARNAVAL ARTICLE");
  expect(seen.join()).not.toContain("Valentine's Day (");
});

it("tries a holiday again only while it has nothing for a day, and not forever", () => {
  const list = upcoming(new Date("2027-01-02T14:00:00Z"), 20);
  const mlk = (status: string, for_day: string) => ({ status, holiday: "mlk-2027", for_day });
  const days = (posts: ReturnType<typeof mlk>[], today = "2027-01-02") => missingHolidays(list, posts, [], today).map(({ days }) => days);
  expect(days([])).toEqual([["before", "day"]]);
  expect(days([mlk("skipped", "2027-01-17"), mlk("approved", "2027-01-18")])).toEqual([["before"]]);
  expect(days([mlk("sent", "2027-01-17"), mlk("holiday", "2027-01-18")])).toEqual([]);
  expect(days([], "2027-01-17")).toEqual([["day"]]);
  expect(days(Array.from({ length: 18 }, () => mlk("skipped", "2027-01-17")))).toEqual([]);
  // A judge that didn't answer leaves him the first ones.
  expect(bestOfEach([{ when: "day", review: null }, { when: "before", review: { score: 5, why: "" } }, { when: "day", review: null }, { when: "day", review: null }])).toEqual([0, 2]);
});
