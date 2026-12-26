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
  readPosts: vi.fn(),
}));
vi.mock("@/lib/integration-status", () => ({
  createServerJobClient: () => ({
    rpc: mocks.rpc,
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files/${path}` } }), remove: vi.fn() }) },
    from: (table: string) => {
      // Every filter answers the chain itself; the old-pictures read is the one that ends in limit().
      const chain: Record<string, unknown> = { then: (done: (value: unknown) => void) => done({ data: mocks.rows.recent }) };
      for (const name of ["select", "in", "lt", "gt", "filter", "eq", "or"]) chain[name] = () => chain;
      chain.single = async () => ({ data: { bio_ready: false } });
      chain.limit = async () => ({ data: [] });
      chain.update = (fields: Record<string, unknown>) => ({ eq: async (_: string, id: string) => void (table === "social_settings" ? mocks.settings : mocks.updates).push({ id, fields: structuredClone(fields) }) });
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
  takeCalls: () => 7,
  lastAllowance: () => ({ quota: 2000, left: 1985 }),
}));
vi.mock("@/lib/auth/require-admin", () => ({ checkAdmin: mocks.checkAdmin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));

import { POST } from "@/app/api/social/route";
import { POST as run } from "@/app/api/social/run/route";
import { Refused } from "@/lib/buffer";
import { readResults, sendDue } from "@/lib/social-jobs";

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
    const still = { image: { id: "asset:five-minutes.jpg" } };
    expect(assets).toEqual([[...pictures, { video: { id: "asset:five-minutes-voices.mp4" } }], [...pictures, still], [...pictures, still]]);
    // Only the clip has voices, so only the post with it says so.
    expect(mocks.createPost.mock.calls.map(([, post]) => JSON.stringify(post).includes('"isAiGenerated":true'))).toEqual([true, false, false]);
    expect(mocks.uploadAsset.mock.calls.map(([, , url]) => url)).toEqual(["https://files/p1/1.jpg", "https://files/p1/2.jpg", "https://english-portuguese-schedule-app.vercel.app/endings/five-minutes-voices.mp4", "https://english-portuguese-schedule-app.vercel.app/endings/five-minutes.jpg"]);
  });

  it("goes out with the clip's picture, or its own pictures alone, when Buffer can't take the ending", async () => {
    const withEnding = { ...post, networks: ["instagram"], content: { ...post.content, ending: "five-minutes" } };
    const lasts = () => mocks.createPost.mock.calls.map(([, sent]) => (sent as unknown as { assets: unknown[] }).assets.slice(2));
    const still = { image: { id: "asset:five-minutes.jpg" } };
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
    expect(mocks.createPost.mock.calls.map(([, made]) => (made as unknown as { assets: unknown[] }).assets.at(-1))).toEqual([{ image: { id: "asset:five-minutes.jpg" } }]);
    expect(last()).toMatchObject({ status: "sent", results: { instagram: { id: "post:instagram", state: "scheduled", still: true } } });
    mocks.rows.recent = [{ ...sent, ...last() }];
    await readResults();
    expect(mocks.createPost).toHaveBeenCalledTimes(1);
    expect(last()).toMatchObject({ status: "failed", results: { instagram: { state: "error", error: "No video" } } });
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
