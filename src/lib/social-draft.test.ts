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

import { socialPrompt } from "@/lib/social";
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
  mocks.ask.mockImplementation(async (_client: unknown, _system: unknown, [{ content }]: { content: string }[]) => {
    seen.push(content);
    const count = content.match(/^Post \d/gm)!.length;
    // The very first post answers with a student's name in it.
    const posts = Array.from({ length: count }, (_, i) => ({ ...example, caption: seen.length === 1 && i === 0 ? "O Stephen mora no Rio." : example.caption }));
    return { reply: JSON.stringify(posts), usage: { input_tokens: 1, output_tokens: 1 }, stopReason: "end_turn" };
  });

  const { made } = await draftPosts();
  expect(made).toBe(14);
  const drafts = mocks.inserted.find((i) => i.table === "social_posts")!.rows as { kind: string; content: { lesson: { id: string }; slides: unknown[]; page: unknown } }[];
  expect(drafts).toHaveLength(14);
  expect(drafts.filter((d) => ["ar", "er"].includes(d.content.lesson.id)).length).toBeGreaterThanOrEqual(7);
  for (const draft of drafts) expect(draft.content.slides).toHaveLength(5);
  // The review, when the week before it has five posts, looks back at them; the students' names are never sent.
  expect(seen.at(-1)).toMatch(/The week's posts:|quiz: slide 1 asks/);
  expect(seen.join()).not.toContain("Stephen");
  expect(seen.join()).toContain("AR TEXT");
  expect(mocks.inserted.filter((i) => i.table === "ai_turns").length).toBe(seen.length);
});
