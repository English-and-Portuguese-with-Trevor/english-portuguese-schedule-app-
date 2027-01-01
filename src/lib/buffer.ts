import type { Network } from "@/lib/social";

/**
 * Buffer, the scheduling service that publishes to Trevor's accounts (its API:
 * developers.buffer.com, read 2026-12-25). One key (BUFFER_API_KEY, in Vercel)
 * covers every network he connects there; it's a TikTok, YouTube and Meta
 * partner, so none of those needs an app of our own. TikTok refuses apps that
 * only post to their maker's account, so there's no direct way in for it.
 */

const API = "https://api.buffer.com";
const UPLOADS = "https://uploads.buffer.com/uploads/url";

/**
 * What Buffer says is left of the 30 days' requests. Its free plan gives 1,000
 * for each connected account, 3,000 at most, and counts them all as one total
 * (developers.buffer.com/guides/api-limits.html, read 2026-12-25).
 */
export type Allowance = { quota: number; left: number };
let allowance: Allowance | null = null;
export const lastAllowance = () => allowance;

/** The 30 day window out of Buffer's RateLimit-Policy ("name";q=quota;w=seconds) and RateLimit ("name";r=left) headers. */
export function readAllowance(headers: Headers): Allowance | null {
  const items = (value: string | null) =>
    (value ?? "").split(",").map((item) => {
      const [name, ...fields] = item.trim().split(";").map((part) => part.trim());
      return { name, ...Object.fromEntries(fields.map((field) => field.split("="))) } as Record<string, string>;
    });
  const month = items(headers.get("ratelimit-policy")).find((item) => Number(item.w) === 30 * 86_400);
  const now = month && items(headers.get("ratelimit")).find((item) => item.name === month.name);
  const [quota, left] = [Number(month?.q), Number(now?.r)];
  return now && Number.isFinite(quota) && Number.isFinite(left) ? { quota, left } : null;
}

/** Requests made since the last takeCalls(), for the admin board's tracker. */
let calls = 0;
export function takeCalls() {
  const made = calls;
  calls = 0;
  return made;
}

export type Channel = { id: string; name: string; service: string; type?: string; isDisconnected: boolean; isLocked: boolean };
export type Metric = { type: string; value: number };

/** Buffer has nothing under that id. */
class NotThere extends Error {}
const GONE = /not found|doesn.t exist|does not exist|no post/i;

async function gql<T>(key: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  calls += 1;
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  allowance = readAllowance(res.headers) ?? allowance;
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] } | null;
  if (body?.errors?.[0]?.extensions?.code === "NOT_FOUND") throw new NotThere("Buffer: not found");
  if (!res.ok || body?.errors?.length || !body?.data) throw new Error(`Buffer: ${body?.errors?.[0]?.message ?? `answered ${res.status}`}`);
  return body.data;
}

/** The connected accounts, and the organization they're in. */
export async function bufferAccount(key: string): Promise<{ organizationId: string; channels: Channel[] }> {
  const { account } = await gql<{ account: { organizations: { id: string }[] } }>(key, "query { account { organizations { id } } }");
  const organizationId = account.organizations[0]?.id;
  if (!organizationId) throw new Error("Buffer: the account has no organization.");
  const { channels } = await gql<{ channels: Channel[] }>(
    key,
    "query ($input: ChannelsInput!) { channels(input: $input) { id name service type isDisconnected isLocked } }",
    { input: { organizationId } },
  );
  return { organizationId, channels };
}

/**
 * The account to post to on one network: the only one there, or with several
 * (he has an English and a Portuguese Instagram) the one whose name says
 * "portuguese". Throws a line Trevor can act on.
 */
export function channelFor(network: Network, channels: Channel[]): Channel {
  const there = channels.filter((c) => c.service === network);
  const pick = there.length > 1 ? there.find((c) => /portugu/i.test(c.name)) : there[0];
  if (!there.length) throw new Error("Not connected in Buffer.");
  if (!pick) throw new Error("Buffer has more than one account here, and none is named Portuguese.");
  if (pick.isDisconnected) throw new Error("Buffer lost this account. Reconnect it there.");
  if (pick.isLocked) throw new Error("Buffer's plan has this account locked.");
  return pick;
}

/** Hands Buffer a public file; answers its asset id once it's ready to attach. */
export async function uploadAsset(key: string, organizationId: string, url: string, filename: string, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<string> {
  calls += 1;
  const res = await fetch(UPLOADS, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, Prefer: "wait=30" },
    body: JSON.stringify({ url, metadata: { filename, organizationId } }),
    signal: AbortSignal.timeout(45_000),
  });
  const asset = (await res.json().catch(() => null)) as { id?: string; status?: string } | null;
  if (!res.ok || !asset?.id) throw new Error(`Buffer didn't take the file (${res.status}).`);
  let status = asset.status;
  for (let pause = 5_000; status === "processing" && pause <= 40_000; pause *= 2) {
    await wait(pause);
    const { assets } = await gql<{ assets: { edges: { node: { id: string; status: string } }[] } }>(
      key,
      "query ($input: AssetsInput!) { assets(input: $input) { edges { node { id status } } } }",
      { input: { organizationId, ids: [asset.id] } },
    );
    status = assets.edges[0]?.node.status;
  }
  if (status !== "ready") throw new Error("Buffer is still working on the file.");
  return asset.id;
}

/**
 * Each network's own fields. TikTok shows a photo post's title apart from its
 * text (90 characters at most). `ai`: the post carries the network's AI label,
 * his rule for every post that isn't directly from him (`social_posts.ai_label`).
 * Buffer has it for all of Instagram, and on TikTok for video posts only: it
 * refuses a photo post that asks for it (support.buffer.com, "Flagging posts as
 * AI-generated in Buffer", read 2026-12-29). It has none for Facebook.
 */
export function metadataFor(network: Network, title: string, { ai = true, video = false } = {}) {
  switch (network) {
    case "instagram":
      return { instagram: { type: "post", shouldShareToFeed: true, ...(ai && { isAiGenerated: true }) } };
    case "facebook":
      return { facebook: { type: "post" } };
    case "tiktok":
      return { tiktok: { title: title.slice(0, 90), ...(ai && video && { isAiGenerated: true }) } };
  }
}

const CREATE = `mutation ($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id } }
    ... on MutationError { message }
  }
}`;

/** Buffer read the post and said no, so nothing was made there: it can be tried again another way. */
export class Refused extends Error {}

/** One picture or clip on a post, in the order they swipe. `thumbnailOffset`: the moment on a reel's cover, in milliseconds. */
export type Asset = { image: { id: string } } | { video: { id: string; metadata?: { thumbnailOffset: number } } };

/** Sends one post to one account, at `at` when that's still ahead, else now. Answers Buffer's post id. */
export async function createPost(
  key: string,
  post: { channelId: string; text: string; assets: Asset[]; metadata: unknown; at: Date },
  now = new Date(),
): Promise<string> {
  const ahead = post.at.getTime() - now.getTime() > 60_000;
  const { createPost: made } = await gql<{ createPost: { post?: { id: string }; message?: string } }>(key, CREATE, {
    input: {
      channelId: post.channelId,
      text: post.text,
      schedulingType: "automatic",
      ...(ahead ? { mode: "customScheduled", dueAt: post.at.toISOString() } : { mode: "shareNow" }),
      assets: post.assets,
      metadata: post.metadata,
    },
  });
  if (!made.post) throw new Refused(`Buffer: ${made.message ?? "refused the post"}`);
  return made.post.id;
}

export type BufferPost = {
  id: string;
  /** "scheduled", "sending", "sent" or "error"; one he deletes or turns into a draft there is in no answer. */
  status: string;
  dueAt: string | null;
  channelId: string;
  text: string;
  /** "network" for what he posted outside Buffer. */
  via: string;
  externalLink: string | null;
  error: { message: string } | null;
  metrics: Metric[] | null;
};

const FIELDS = "id status dueAt channelId text via externalLink error { message } metrics { type value }";
const POSTS = `query ($first: Int, $after: String, $input: PostsInput!) {
  posts(first: $first, after: $after, input: $input) {
    edges { node { ${FIELDS} } }
    pageInfo { endCursor hasNextPage }
  }
}`;

/**
 * Every post still waiting in Buffer, and every one that went out or was
 * refused since `since`, with its time, link and numbers: a hundred a request.
 * The waiting ones are asked for alone and without a date, as Buffer's own
 * example does: asked together with the rest and only a start date, they were
 * left out (2026-12-26). A list can miss one, so nothing is "gone" because it
 * isn't here: `getPost` says.
 */
export async function readPosts(key: string, organizationId: string, channelIds: string[], since: Date): Promise<Map<string, BufferPost>> {
  const found = new Map<string, BufferPost>();
  const out = { status: ["sent", "error"], startDate: since.toISOString(), endDate: new Date(Date.now() + 86_400_000).toISOString() };
  for (const filter of [{ status: ["scheduled", "sending"] }, out]) await readPages(key, { organizationId, filter: { ...filter, channelIds } }, found);
  return found;
}

async function readPages(key: string, input: Record<string, unknown>, found: Map<string, BufferPost>) {
  let after: string | null = null;
  for (let page = 0; page < 6; page++) {
    const { posts }: { posts: { edges: { node: BufferPost }[]; pageInfo: { endCursor: string | null; hasNextPage: boolean } } } = await gql(key, POSTS, {
      first: 100,
      after,
      input,
    });
    for (const { node } of posts.edges) found.set(node.id, node);
    if (!posts.pageInfo.hasNextPage) break;
    after = posts.pageInfo.endCursor;
  }
}

/** One post by its id, or null when Buffer says there's none; any other trouble throws, so it never counts as gone. */
export async function getPost(key: string, id: string): Promise<BufferPost | null> {
  try {
    return (await gql<{ post: BufferPost | null }>(key, `query ($input: PostInput!) { post(input: $input) { ${FIELDS} } }`, { input: { id } })).post;
  } catch (err) {
    if (err instanceof NotThere || GONE.test(String(err))) return null;
    throw err;
  }
}

/** Buffer's free plan holds this many scheduled posts an account; one more is refused. */
export const MOST_SCHEDULED = 10;
/** How many posts wait in Buffer for each account, the ones he put there by hand included. */
export function waitingIn(posts: Map<string, BufferPost>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { status, channelId } of posts.values()) if (status === "scheduled") counts.set(channelId, (counts.get(channelId) ?? 0) + 1);
  return counts;
}

/** Takes a post that hasn't gone out yet back out of Buffer. One that isn't there any more is fine too. */
export async function deletePost(key: string, id: string): Promise<void> {
  const ask = (input: Record<string, string>) =>
    gql<{ deletePost: { id?: string; message?: string } }>(key, "mutation ($input: DeletePostInput!) { deletePost(input: $input) { ... on DeletePostSuccess { id } ... on MutationError { message } } }", { input });
  // Its reference doesn't name the input's one field: "id", like the sibling mutations, or else "postId".
  const { deletePost: done } = await ask({ id }).catch((err): Promise<{ deletePost: { id?: string; message?: string } }> | { deletePost: { id?: string; message?: string } } => {
    if (err instanceof NotThere) return { deletePost: { id } };
    if (!/postId|not defined|of required type/i.test(String(err))) throw err;
    return ask({ postId: id });
  });
  if (!done.id && !GONE.test(done.message ?? "")) throw new Error(`Buffer: ${done.message ?? "didn't take the post back"}`);
}
