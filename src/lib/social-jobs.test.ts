import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  updates: [] as { id: string; fields: Record<string, unknown> }[],
  settings: [] as { id: string; fields: Record<string, unknown> }[],
  rows: {} as Record<string, unknown[]>,
  connected: ["instagram", "tiktok"],
  checkAdmin: vi.fn(),
  uploadAsset: vi.fn(async (_key: string, _org: string, url: string) => `asset:${url.split("/").pop()}`),
  createPost: vi.fn(async (_key: string, post: { channelId: string }) => `post:${post.channelId}`),
  readPosts: vi.fn(async () => new Map<string, unknown>()),
  deletePost: vi.fn(async () => {}),
  getPost: vi.fn(async (): Promise<unknown> => null),
}));
vi.mock("@/lib/integration-status", () => ({
  createServerJobClient: () => ({
    rpc: mocks.rpc,
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files/${path}` } }), remove: vi.fn() }) },
    from: (table: string) => {
      // Every filter answers the chain itself; the old-pictures read is the one that ends in limit().
      const chain: Record<string, unknown> = { then: (done: (value: unknown) => void) => done({ data: mocks.rows.recent }) };
      for (const name of ["select", "in", "lt", "gt", "filter", "eq", "or"]) chain[name] = () => chain;
      chain.single = async () => ({ data: { bio_ready: false, planned: [], plan: Array.from({ length: 7 }, () => [{ time: "09:00", kind: "words" }]) } });
      chain.limit = async () => ({ data: [] });
      // An update is saved when it's awaited; what it answers is `rows.changed`, for the ones that select.
      chain.update = (fields: Record<string, unknown>) => {
        let id = "";
        const save = () => void (table === "social_settings" ? mocks.settings : mocks.updates).push({ id, fields: structuredClone(fields) });
        const answer = async () => (save(), { data: mocks.rows.changed?.[0] ?? null, error: null });
        const update: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(save()), single: answer, maybeSingle: answer };
        update.eq = (column: string, value: string) => (column === "id" && (id = value), update);
        update.gt = update.select = () => update;
        return update;
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/buffer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/buffer")>()),
  bufferAccount: async () => ({ organizationId: "o1", channels: mocks.connected.map((service) => ({ id: service, name: "portuguesewithtrevor", service, isDisconnected: false, isLocked: false })) }),
  uploadAsset: mocks.uploadAsset,
  createPost: mocks.createPost,
  readPosts: mocks.readPosts,
  deletePost: mocks.deletePost,
  getPost: mocks.getPost,
  takeCalls: () => 7,
  lastAllowance: () => ({ quota: 2000, left: 1985 }),
}));
vi.mock("@/lib/auth/require-admin", () => ({ checkAdmin: mocks.checkAdmin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

import { POST } from "@/app/api/social/route";
import { POST as run } from "@/app/api/social/run/route";
import { Refused } from "@/lib/buffer";
import { changePost, fillBank, readResults, sendDue } from "@/lib/social-jobs";

const post = {
  id: "p1",
  networks: ["instagram", "tiktok"],
  pictures: ["p1/1.jpg", "p1/2.jpg"],
  results: {},
  caption: "Oi",
  tags: [],
  post_at: "2027-01-01T16:00:00Z",
  content: { lesson: { id: "pix", title: "O Pix" }, hook: "Pay like a Brazilian" },
};
const claims = (...posts: unknown[]) => mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "claim_social_posts" ? posts : null, error: null }));
const last = () => mocks.updates.at(-1)!.fields;

beforeEach(() => vi.stubEnv("BUFFER_API_KEY", "k"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  mocks.updates.length = 0;
  mocks.settings.length = 0;
  mocks.rows = {};
  mocks.connected = ["instagram", "tiktok"];
});

describe("sendDue", () => {
  it("takes a picture from the bucket, or from its own address when it was drawn again", async () => {
    claims({ ...post, networks: ["instagram"], pictures: ["p1/1.jpg", "https://english-portuguese-schedule-app.vercel.app/pictures/p-2.jpg"] });
    await sendDue("s");
    expect(mocks.uploadAsset.mock.calls.slice(-2).map(([, , url]) => url)).toEqual(["https://files/p1/1.jpg", "https://english-portuguese-schedule-app.vercel.app/pictures/p-2.jpg"]);
  });
  it("hands each picture over once and sends the post to every network", async () => {
    claims(post);
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    expect(mocks.uploadAsset).toHaveBeenCalledTimes(2);
    expect(mocks.createPost.mock.calls[0][1]).toMatchObject({ channelId: "instagram", assets: [{ image: { id: "asset:1.jpg" } }, { image: { id: "asset:2.jpg" } }] });
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { id: "post:instagram" }, tiktok: { id: "post:tiktok" } } });
    expect(mocks.rpc).toHaveBeenCalledWith("count_social_calls", { p_calls: 7, p_networks: { instagram: 1, tiktok: 1 } });
    // What the admin board's tracker shows: the accounts, and Buffer's own count.
    expect(mocks.settings[0].fields.buffer).toMatchObject({ accounts: { instagram: "portuguesewithtrevor", tiktok: "portuguesewithtrevor" }, channels: 2, quota: 2000, left: 1985 });
  });

  it("ends on the clip on Instagram and on its picture everywhere else, each handed over once", async () => {
    mocks.connected = ["instagram", "facebook", "tiktok"];
    claims({ ...post, networks: mocks.connected, content: { ...post.content, ending: "five-minutes" } });
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    const pictures = [{ image: { id: "asset:1.jpg" } }, { image: { id: "asset:2.jpg" } }];
    const assets = mocks.createPost.mock.calls.map(([, sent]) => (sent as unknown as { assets: unknown }).assets);
    const still = { image: { id: "asset:five-minutes-web.jpg" } };
    expect(assets).toEqual([[...pictures, { video: { id: "asset:five-minutes-web-voices.mp4" } }], [...pictures, still], [...pictures, still]]);
    // Instagram says it's made with AI; Buffer has no label for Facebook, nor for TikTok's photo posts.
    expect(mocks.createPost.mock.calls.map(([, post]) => JSON.stringify(post).includes('"isAiGenerated":true'))).toEqual([true, false, false]);
    expect(mocks.uploadAsset.mock.calls.map(([, , url]) => url)).toEqual(["https://files/p1/1.jpg", "https://files/p1/2.jpg", "https://english-portuguese-schedule-app.vercel.app/endings/five-minutes-web-voices.mp4", "https://english-portuguese-schedule-app.vercel.app/endings/five-minutes-web.jpg"]);
  });

  it("carries the AI label without a clip too, and leaves it off only for a post directly from him, which then ends on the picture", async () => {
    const labels = () => mocks.createPost.mock.calls.map(([, sent]) => JSON.stringify(sent).includes('"isAiGenerated":true'));
    claims({ ...post, networks: ["instagram"] });
    await sendDue("s");
    claims({ ...post, networks: ["instagram"], ai_label: false, content: { ...post.content, ending: "five-minutes" } });
    await sendDue("s");
    expect(labels()).toEqual([true, false]);
    expect((mocks.createPost.mock.calls[1][1] as unknown as { assets: unknown[] }).assets.at(-1)).toEqual({ image: { id: "asset:five-minutes-web.jpg" } });
  });

  it("goes out with the clip's picture, or its own pictures alone, when Buffer can't take the ending", async () => {
    const withEnding = { ...post, networks: ["instagram"], content: { ...post.content, ending: "five-minutes" } };
    const lasts = () => mocks.createPost.mock.calls.map(([, sent]) => (sent as unknown as { assets: unknown[] }).assets.slice(2));
    const still = { image: { id: "asset:five-minutes-web.jpg" } };
    // The clip never got ready.
    claims(withEnding);
    mocks.uploadAsset.mockImplementation(async (_key, _org, url) => {
      if (url.endsWith(".mp4")) throw new Error("Buffer is still working on the file.");
      return `asset:${url.split("/").pop()}`;
    });
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    expect(lasts()).toEqual([[still]]);
    // Buffer says no to every ending.
    mocks.createPost.mockClear();
    claims(withEnding);
    mocks.createPost.mockRejectedValueOnce(new Refused("Buffer: no"));
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    expect(lasts()).toEqual([[still], []]);
    // No answer: the post may be there already, so it isn't sent twice.
    mocks.createPost.mockClear();
    claims(withEnding);
    mocks.createPost.mockRejectedValueOnce(new Error("The operation timed out"));
    expect(await sendDue("s")).toEqual({ sent: 0, failed: 1 });
    expect(mocks.createPost).toHaveBeenCalledTimes(1);
  });

  it("goes on when one network refuses, and never sends again where it already went", async () => {
    claims({ ...post, results: { instagram: { id: "earlier", state: "scheduled" } } });
    mocks.createPost.mockRejectedValueOnce(new Error("Buffer: no"));
    expect(await sendDue("s")).toEqual({ sent: 0, failed: 1 });
    expect(mocks.createPost).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ status: "failed", results: { instagram: { id: "earlier" }, tiktok: { state: "error", error: "Buffer: no" } } });
  });

  it("leaves out a network that isn't connected while another one is", async () => {
    claims({ ...post, networks: ["instagram", "facebook"] });
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { id: "post:instagram" } } });
    expect(last().results).not.toHaveProperty("facebook");
    claims({ ...post, networks: ["facebook"] });
    expect(await sendDue("s")).toEqual({ sent: 0, failed: 1 });
    expect(last()).toMatchObject({ results: { facebook: { error: "Not connected in Buffer." } } });
  });

  it("sends nothing while Buffer isn't connected, and says so", async () => {
    vi.stubEnv("BUFFER_API_KEY", "");
    claims(post);
    expect(await sendDue("s")).toEqual({ sent: 0, failed: 1 });
    expect(mocks.createPost).not.toHaveBeenCalled();
    expect(last()).toMatchObject({ results: { instagram: { error: "Buffer isn't connected yet." } } });
  });
});

describe("readResults", () => {
  it("saves each network's link and numbers, and marks a post it refused", async () => {
    mocks.rows.recent = [{ id: "p1", status: "sent", results: { instagram: { id: "a", state: "scheduled" }, tiktok: { id: "b", state: "scheduled" } } }];
    mocks.readPosts.mockResolvedValue(
      new Map([
        ["a", { id: "a", status: "sent", externalLink: "https://ig/1", error: null, metrics: [{ type: "views", value: 90 }] }],
        ["b", { id: "b", status: "error", externalLink: null, error: { message: "Too long" }, metrics: null }],
      ]),
    );
    expect(await readResults()).toEqual({ read: 2 });
    expect(last()).toMatchObject({ status: "failed", results: { instagram: { state: "sent", link: "https://ig/1", metrics: { views: 90 } }, tiktok: { state: "error", error: "Too long" } } });
  });

  it("sends a post again with the clip's picture when Instagram refused the clip, once", async () => {
    const sent = { ...post, status: "sent", content: { ...post.content, ending: "five-minutes" }, results: { instagram: { id: "a", state: "scheduled" } } };
    mocks.readPosts.mockResolvedValue(new Map(["a", "post:instagram"].map((id) => [id, { id, status: "error", externalLink: null, error: { message: "No video" }, metrics: null }])));
    mocks.rows.recent = [sent];
    await readResults();
    expect(mocks.createPost.mock.calls.map(([, made]) => (made as unknown as { assets: unknown[] }).assets.at(-1))).toEqual([{ image: { id: "asset:five-minutes-web.jpg" } }]);
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { id: "post:instagram", state: "scheduled", still: true } } });
    mocks.rows.recent = [{ ...sent, ...last() }];
    await readResults();
    expect(mocks.createPost).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ status: "failed", results: { instagram: { state: "error", error: "No video" } } });
  });
});

describe("a post that waits in Buffer", () => {
  const ahead = new Date(Date.now() + 86_400_000).toISOString();
  const node = (id: string, over = {}) => [id, { id, status: "scheduled", dueAt: ahead, channelId: "instagram", text: "Oi", via: "api", externalLink: null, error: null, metrics: null, ...over }] as const;
  const inBuffer = { ...post, status: "sent", post_at: ahead, updated_at: "u", results: { instagram: { id: "a", state: "scheduled" }, tiktok: { id: "b", state: "scheduled" } } };

  it("waits its turn while Buffer is full, his own posts there included, and never fails for it", async () => {
    mocks.readPosts.mockResolvedValueOnce(new Map(Array.from({ length: 9 }, (_, i) => node(`x${i}`))));
    claims({ ...post, networks: ["instagram"], post_at: ahead }, { ...post, id: "p2", networks: ["instagram"], post_at: ahead });
    expect(await sendDue("s")).toEqual({ sent: 1, failed: 0 });
    expect(mocks.createPost).toHaveBeenCalledTimes(1);
    expect(last()).toEqual({ status: "approved", claimed_at: null });
    expect(mocks.settings.some(({ fields }) => "early_from" in fields)).toBe(true);
  });
  it("shows when he moved it or took it out over there, and is never sent again for that", async () => {
    mocks.rows.recent = [inBuffer];
    const later = new Date(Date.now() + 2 * 86_400_000).toISOString();
    mocks.readPosts.mockResolvedValueOnce(new Map([node("a", { dueAt: later }), node("v", { dueAt: later, text: "The party\n\nMore words" })]));
    await readResults();
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { state: "scheduled", moved: later }, tiktok: { state: "removed" } } });
    expect(mocks.createPost).not.toHaveBeenCalled();
    // The one that isn't ours is kept for the calendar.
    expect(mocks.settings.map(({ fields }) => fields.planned).find(Boolean)).toEqual([{ at: later, title: "The party", networks: ["instagram"], results: { instagram: { state: "scheduled" } } }]);
  });
  it("is never called gone because a list left it out, or Buffer didn't answer", async () => {
    mocks.rows.recent = [inBuffer];
    mocks.readPosts.mockResolvedValueOnce(new Map());
    mocks.getPost.mockResolvedValueOnce(node("a")[1]).mockRejectedValueOnce(new Error("Buffer: answered 503"));
    await readResults();
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { state: "scheduled" }, tiktok: { state: "scheduled" } } });
    expect(mocks.settings.some(({ fields }) => "planned" in fields)).toBe(false);
  });
  it("isn't put back while it's still there: it comes out first, so it can't go out twice", async () => {
    mocks.rows.changed = [{ ...inBuffer, results: { instagram: { id: "a", state: "removed" }, tiktok: { id: "b", state: "removed" } } }];
    mocks.getPost.mockResolvedValueOnce(node("a")[1]).mockResolvedValueOnce(null);
    await changePost("p1", {});
    expect(mocks.deletePost.mock.calls.map((call) => (call as unknown[])[1])).toEqual(["a"]);
  });
  it("comes out of Buffer before it changes, and goes back at the next run", async () => {
    mocks.rows.changed = [inBuffer];
    await changePost("p1", { networks: ["instagram"] });
    expect(mocks.deletePost.mock.calls.map((call) => (call as unknown[])[1])).toEqual(["a", "b"]);
    expect(mocks.updates.map(({ fields }) => fields)).toMatchObject([{ status: "sending" }, { status: "approved", networks: ["instagram"], results: {} }]);
  });
  it("changes nothing here when Buffer won't let go of it", async () => {
    mocks.rows.changed = [inBuffer];
    mocks.deletePost.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Buffer: no"));
    await expect(changePost("p1", { caption: "New" })).rejects.toThrow("Buffer: no");
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { state: "removed" }, tiktok: { state: "scheduled" } } });
    mocks.rows.changed = [];
    await expect(changePost("p1", { caption: "New" })).rejects.toThrow("about to go out");
  });
  it("gives the bank's posts their times through the database, which checks them again", async () => {
    mocks.rows.recent = [{ id: "b1", kind: "words", status: "banked", post_at: null, created_at: "2026-12-25T00:00:00Z", starred_at: null, networks: ["instagram"] }];
    mocks.rpc.mockResolvedValue({ data: 1, error: null });
    const { filled } = await fillBank("s", new Date("2026-12-27T00:05:00Z"));
    expect(filled).toBe(1);
    expect(mocks.rpc).toHaveBeenCalledWith("fill_social_posts", { p_secret: "s", p_fills: [{ id: "b1", at: "2026-12-27T16:00:00.000Z" }], p_open: expect.any(Number) });
  });
});

describe("the routes", () => {
  const ask = (origin: string) => new Request("https://x/api/social", { method: "POST", headers: { origin }, body: JSON.stringify({ action: "connections" }) });
  it("answers only Trevor, only from the site", async () => {
    mocks.checkAdmin.mockResolvedValue({ ok: false, status: 403, error: "Admins only." });
    expect((await POST(ask("https://elsewhere.com"))).status).toBe(403);
    expect(mocks.checkAdmin).not.toHaveBeenCalled();
    expect((await POST(ask("https://englishandportuguesewithtrevor.com"))).status).toBe(403);
    mocks.checkAdmin.mockResolvedValue({ ok: true, adminId: "t" });
    expect(await (await POST(ask("https://englishandportuguesewithtrevor.com"))).json()).toEqual({
      instagram: "ok",
      tiktok: "ok",
      facebook: "Not connected in Buffer.",
      accounts: { instagram: "portuguesewithtrevor", tiktok: "portuguesewithtrevor" },
    });
  });
  it("runs only with the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const call = (secret: string) => run(new Request("https://x/api/social/run", { method: "POST", headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify({ task: "send" }) }));
    claims();
    expect((await call("wrong")).status).toBe(401);
    expect(await (await call("s3cret")).json()).toEqual({ sent: 0, failed: 0 });
  });
});
