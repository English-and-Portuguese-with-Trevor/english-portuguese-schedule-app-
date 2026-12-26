import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: {} as Record<string, unknown>, inserted: [] as { table: string; rows: unknown }[], ask: vi.fn() }));
vi.mock("@/lib/integration-status", () => ({
  createServerJobClient: () => ({
    rpc: async () => ({ data: { pool_cost: 0, period_cost: 0 } }),
    from: (table: string) => {
      const answer = { data: mocks.rows[table], error: null };
      const chain: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(answer), single: async () => answer };
      for (const name of ["select", "eq", "in", "order", "limit"]) chain[name] = () => chain;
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
import { draftPosts } from "@/lib/social-jobs";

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
