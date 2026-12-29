import { afterEach, describe, expect, it, vi } from "vitest";

import { bufferAccount, channelFor, createPost, getPost, metadataFor, readAllowance, readPosts, takeCalls, uploadAsset, type Channel } from "@/lib/buffer";

const channel = (over: Partial<Channel>): Channel => ({ id: "c", name: "englishwithtrevor", service: "instagram", isDisconnected: false, isLocked: false, ...over });
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
vi.stubGlobal("fetch", fetchMock);
afterEach(() => fetchMock.mockReset());
const sent = (i = 0) => JSON.parse(String(fetchMock.mock.calls[i][1].body));

describe("channelFor", () => {
  it("picks the Portuguese account when there are two", () => {
    const pt = channel({ id: "pt", name: "portuguesewithtrevor" });
    expect(channelFor("instagram", [channel({}), pt])).toBe(pt);
  });
  it("says what's wrong when there's no account it can use", () => {
    expect(() => channelFor("tiktok", [channel({})])).toThrow("Not connected in Buffer.");
    expect(() => channelFor("instagram", [channel({ isDisconnected: true })])).toThrow("Reconnect it there");
    expect(() => channelFor("instagram", [channel({}), channel({ id: "d", name: "trevor2" })])).toThrow("more than one account");
  });
});

describe("readAllowance", () => {
  const headers = (policy: string, now: string) => new Headers({ "RateLimit-Policy": policy, RateLimit: now });
  it("takes the 30 day window out of the three", () => {
    const policy = '"15m";q=150;w=900;pk=:YWNj:, "24h";q=600;w=86400;pk=:YWNj:, "30d";q=2000;w=2592000;pk=:YWNj:';
    expect(readAllowance(headers(policy, '"15m";r=149;t=900, "24h";r=585;t=79137, "30d";r=1985;t=2584737'))).toEqual({ quota: 2000, left: 1985 });
  });
  it("says nothing rather than guess", () => {
    expect(readAllowance(new Headers())).toBeNull();
    expect(readAllowance(headers('"24h";q=600;w=86400', '"24h";r=585'))).toBeNull();
    expect(readAllowance(headers('"30d";q=2000;w=2592000', '"24h";r=585'))).toBeNull();
  });
});

describe("the Buffer calls", () => {
  it("reads the organization's channels", async () => {
    fetchMock.mockResolvedValueOnce(answer({ data: { account: { organizations: [{ id: "o1" }] } } })).mockResolvedValueOnce(answer({ data: { channels: [channel({})] } }));
    expect(await bufferAccount("k")).toEqual({ organizationId: "o1", channels: [channel({})] });
    expect(sent(1).variables).toEqual({ input: { organizationId: "o1" } });
  });

  it("waits for a file Buffer is still fetching", async () => {
    fetchMock
      .mockResolvedValueOnce(answer({ id: "a1", status: "processing" }, 202))
      .mockResolvedValueOnce(answer({ data: { assets: { edges: [{ node: { id: "a1", status: "ready" } }] } } }));
    expect(await uploadAsset("k", "o1", "https://x/1.jpg", "1.jpg", async () => {})).toBe("a1");
  });

  it("schedules a post that's still ahead and sends a late one now", async () => {
    const post = { channelId: "c", text: "Oi", assets: [{ image: { id: "a1" } }], metadata: metadataFor("instagram", "T"), at: new Date("2027-01-01T17:00:00Z") };
    fetchMock.mockImplementation(async () => answer({ data: { createPost: { post: { id: "p1" } } } }));
    await createPost("k", post, new Date("2027-01-01T16:50:00Z"));
    expect(sent(0).variables.input).toMatchObject({ mode: "customScheduled", dueAt: "2027-01-01T17:00:00.000Z", schedulingType: "automatic" });
    await createPost("k", post, new Date("2027-01-01T17:05:00Z"));
    expect(sent(1).variables.input.mode).toBe("shareNow");
    expect(sent(1).variables.input.dueAt).toBeUndefined();
  });

  it("passes on Buffer's own reason for refusing", async () => {
    fetchMock.mockResolvedValueOnce(answer({ data: { createPost: { message: "Text is too long" } } }));
    await expect(createPost("k", { channelId: "c", text: "", assets: [], metadata: {}, at: new Date(0) })).rejects.toThrow("Buffer: Text is too long");
  });

  it("reads every page of the sent posts, and counts each request", async () => {
    takeCalls();
    const node = (id: string, status = "sent") => ({ node: { id, status, externalLink: null, error: null, metrics: null } });
    const page = (list: unknown[], endCursor: string | null, hasNextPage = false) => answer({ data: { posts: { edges: list, pageInfo: { endCursor, hasNextPage } } } });
    fetchMock.mockResolvedValueOnce(page([node("w1", "scheduled")], null)).mockResolvedValueOnce(page([node("p1")], "c1", true)).mockResolvedValueOnce(page([node("p2")], "c2"));
    expect([...(await readPosts("k", "o1", ["c"], new Date(0))).keys()]).toEqual(["w1", "p1", "p2"]);
    // The waiting ones are asked for alone, with no date to leave them out.
    expect(sent(0).variables.input).toEqual({ organizationId: "o1", filter: { status: ["scheduled", "sending"], channelIds: ["c"] } });
    expect(sent(2).variables.after).toBe("c1");
    expect(takeCalls()).toBe(3);
    expect(takeCalls()).toBe(0);
  });

  it("says a post is gone only when Buffer does", async () => {
    fetchMock.mockResolvedValueOnce(answer({ data: { post: { id: "p1", status: "scheduled" } } }));
    expect(await getPost("k", "p1")).toMatchObject({ id: "p1" });
    expect(sent().variables.input).toEqual({ id: "p1" });
    fetchMock.mockResolvedValueOnce(answer({ data: null, errors: [{ message: "Nope", extensions: { code: "NOT_FOUND" } }] }));
    expect(await getPost("k", "p1")).toBeNull();
    fetchMock.mockResolvedValueOnce(answer({}, 503));
    await expect(getPost("k", "p1")).rejects.toThrow("answered 503");
  });

  it("gives TikTok's photo posts their title", () => {
    expect(metadataFor("tiktok", "x".repeat(100)).tiktok!.title).toHaveLength(90);
  });

  it("labels every post as made with AI where Buffer can, unless it's directly from him", () => {
    expect(metadataFor("instagram", "T").instagram).toHaveProperty("isAiGenerated", true);
    expect(metadataFor("instagram", "T", { ai: false }).instagram).not.toHaveProperty("isAiGenerated");
    expect(metadataFor("tiktok", "T", { video: true }).tiktok).toHaveProperty("isAiGenerated", true);
    // Buffer refuses a photo post there that asks for the label.
    expect(metadataFor("tiktok", "T").tiktok).not.toHaveProperty("isAiGenerated");
    expect(metadataFor("facebook", "T")).toEqual({ facebook: { type: "post" } });
  });
});
