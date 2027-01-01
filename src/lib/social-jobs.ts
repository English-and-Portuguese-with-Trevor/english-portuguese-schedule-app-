import Anthropic from "@anthropic-ai/sdk";
import { formatInTimeZone } from "date-fns-tz";

import { askClaude, LIMITS, modelFor, turnCost } from "@/lib/ai";
import { type Asset, bufferAccount, type BufferPost, type Channel, channelFor, createPost, lastAllowance, metadataFor, deletePost, getPost, MOST_SCHEDULED, readPosts, Refused, takeCalls, uploadAsset, waitingIn } from "@/lib/buffer";
import { holidayOf, type HolidayDate, upcoming } from "@/lib/holidays";
import { createServerJobClient } from "@/lib/integration-status";
import { siteFile } from "@/lib/site-files";
import {
  BATCH,
  type Card,
  type Content,
  type Earlier,
  endingFiles,
  EXPRESSION_DECKS,
  finish,
  type Kind,
  type Lesson,
  type Network,
  NETWORKS,
  openings,
  parsePosts,
  pickEndings,
  pickTopics,
  type Plan,
  socialMessage,
  socialPrompt,
  textFor,
  TIME_ZONE,
  type Topic,
  type Written,
} from "@/lib/social";
import { fillTimes, type Pending, type Planned, type Waiting } from "@/lib/social-fill";
import { JUDGED, type Judged, judgeMessage, judgePrompt, KEEP, parseReviews, type Review } from "@/lib/social-judge";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * The post maker's work (Trevor, 2026-12-25; CLAUDE.md, "Post maker"): writing
 * a week of drafts, sending the approved posts that are due through Buffer and
 * reading back how they did. Trevor's page calls it through /api/social,
 * pg_cron through /api/social/run.
 */

type Result = { id?: string; state: /** In Buffer, waiting for its time. */ "scheduled" | "sent" | "error" | /** He took it out of Buffer there, so it never goes out by itself. */ "removed"; /** The time Buffer has for it, once he moved it there. */ moved?: string; link?: string | null; error?: string; metrics?: Record<string, number>; read_at?: string; /** When it was first seen to be out, refused or gone. */ at?: string; /** Sent again with the ending's picture after Instagram refused the clip. */ still?: boolean };
type Results = Partial<Record<Network, Result>>;
type Db = ReturnType<typeof createServerJobClient>;

const BUCKET = "social";
const DAY = 86_400_000;

export const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Adds the Buffer requests just made to the day's count (`own`: the ones made
 * for one network alone) and keeps what Buffer said about the account, for the
 * admin board's tracker.
 */
export async function countCalls(db: Db, own: Partial<Record<Network, number>> = {}, channels?: Channel[]) {
  const made = takeCalls();
  if (made) await db.rpc("count_social_calls", { p_calls: made, p_networks: own });
  if (!channels) return;
  const accounts = Object.fromEntries(
    NETWORKS.flatMap((network) => {
      try {
        return [[network, channelFor(network, channels).name]];
      } catch {
        return [];
      }
    }),
  );
  await db.from("social_settings").update({ buffer: { accounts, channels: channels.length, ...lastAllowance(), read_at: new Date().toISOString() } }).eq("id", true);
}

/**
 * Writes a week of drafts, the types in Trevor's plan and a few more, since the
 * judge drops some: each takes one point from one of his released Portuguese
 * lessons, under the same switch and tools pool as his other AI helpers. They
 * have no date: he banks the ones he likes and schedules them himself.
 */
export async function draftPosts(adminId?: string): Promise<{ made: number; dropped: number }> {
  const db = createServerJobClient();
  const [{ data: settings }, { data: posts }, { data: ai }, { data: profiles }, lessons, free] = await Promise.all([
    db.from("social_settings").select("*").eq("id", true).single(),
    // A holiday's posts that he hasn't picked aren't part of any week.
    db.from("social_posts").select("kind, content, post_at, created_at").neq("status", "holiday").order("created_at", { ascending: false }).limit(400),
    db.from("ai_settings").select("enabled, tools_cap").eq("id", true).single(),
    db.from("profiles").select("id, role, full_name").order("created_at"),
    siteFile<Lesson[]>("lessons"),
    siteFile<Record<string, { text: string }>>("free-lessons"),
  ]);
  const admin = adminId ?? profiles?.find((profile) => profile.role === "admin")?.id;
  if (!settings || !posts || !ai || !profiles || !admin) throw new Error("The post maker isn't set up in the database yet.");
  if (!ai.enabled) throw new Error("The AI features are turned off (AI tab).");
  const portuguese = (lessons ?? []).filter((lesson) => lesson.deck?.startsWith("pt-lesson-"));
  if (!portuguese.length) throw new Error("The list of lessons isn't there yet. Try again in 15 minutes.");

  const plan = settings.plan as unknown as Plan;
  const week = plan.reduce((sum, day) => sum + day.length, 0);
  const slots = openings(new Date(), plan, [], Math.min(week, 24) + Math.ceil(week / 4));
  if (!slots.length) throw new Error("Your weekly plan is empty.");

  const conversation = crypto.randomUUID();
  const { data: limits } = await db.rpc("ai_limits", { p_user: admin, p_conversation: conversation });
  const spend = limits as { pool_cost: number; period_cost?: number } | null;
  if (!spend) throw new Error("Couldn't read the AI spend.");
  if (Number(spend.pool_cost) >= Number(ai.tools_cap)) throw new Error("The tools pool is used up. Raise it on the AI tab.");

  const [{ data: rows, error: unread }, { data: paid, error: untold }] = await Promise.all([
    db.from("decks").select("cards").eq("is_public", true).in("id", EXPRESSION_DECKS),
    db.from("lesson_content").select("id, text").in("id", portuguese.map((lesson) => lesson.id)),
  ]);
  if (unread || untold) throw new Error(`Couldn't read the lessons: ${(unread ?? untold)!.message}`);
  const texts = new Map([...paid.map((row) => [row.id, row.text ?? ""] as const), ...Object.entries(free ?? {}).map(([id, lesson]) => [id, lesson.text] as const)]);
  const names = profiles.filter((profile) => profile.role !== "admin").flatMap((profile) => profile.full_name?.trim().split(/\s+/)[0] || []);
  const earlier = posts as unknown as Earlier[];
  const topics = pickTopics(slots, { lessons: portuguese.filter((lesson) => texts.get(lesson.id)), expressions: rows.flatMap((deck) => (deck.cards ?? []) as unknown as Card[]) }, earlier);

  const about = ({ content }: { content: Earlier["content"] }) => (content.page ? `${content.title}: ${content.page.point}` : (content.key ?? ""));
  const turn = { user_id: admin, conversation_id: conversation, model: modelFor(spend.period_cost) };
  const client = new Anthropic({ maxRetries: 0, timeout: 120_000 });
  const written: (Written | null)[] = topics.map(() => null);
  const write = (chosen: number[], taught: (topic: Topic) => string[]) =>
    Promise.all(
      Array.from({ length: Math.ceil(chosen.length / BATCH) }, async (_, n) => {
        const batch = chosen.slice(n * BATCH, (n + 1) * BATCH);
        const list = batch.map((i) => topics[i]);
        const message = socialMessage(list, (id) => texts.get(id)!.slice(0, LIMITS.socialLessonChars), taught);
        const answers = await writeBatch(db, client, message, list, names, turn);
        batch.forEach((i, k) => (written[i] = answers[k]));
      }),
    );
  const each = topics.map((_, i) => i);
  await write(
    each.filter((i) => topics[i].kind !== "review"),
    ({ lesson }) => (lesson.id ? earlier.filter((post) => post.content.lesson?.id === lesson.id).slice(0, 12).map(about) : []),
  );
  // The review last: it looks back at the week the others make.
  for (const i of each.filter((i) => topics[i].kind === "review")) {
    const at = slots[i].at.getTime();
    const before = [
      ...topics.flatMap((topic, k) => (written[k] ? [{ at: slots[k].at.getTime(), line: `${written[k].title}: ${written[k].page.point}` }] : [])),
      ...earlier.filter((post) => post.content.page).map((post) => ({ at: new Date(post.post_at ?? post.created_at).getTime(), line: about(post) })),
    ].filter((post) => post.at < at && at - post.at < 7 * DAY);
    // Too little that week to look back at: a quiz from a lesson instead.
    if (before.length < 5) topics[i] = { ...pickTopics([{ at: slots[i].at, kind: "quiz" }], { lessons: portuguese.filter((lesson) => texts.get(lesson.id)), expressions: [] }, earlier)[0] };
    await write([i], () => before.map((post) => post.line));
  }

  const ready = topics.flatMap((topic, i) => {
    const words = written[i];
    return words ? [{ kind: topic.kind, content: finish(topic, words), caption: words.caption, tags: words.tags }] : [];
  });
  if (!ready.length) throw new Error("The AI didn't answer. Try again in a minute.");
  const batches = Array.from({ length: Math.ceil(ready.length / JUDGED) }, (_, n) => ready.slice(n * JUDGED, (n + 1) * JUDGED));
  const reviews = (await Promise.all(batches.map((batch) => judge(db, client, batch, turn)))).flat();
  const now = Date.now();
  // Only the posts he'll see take a turn with the endings.
  const kept = ready.flatMap((_, i) => (weak(reviews[i]) ? [] : [i]));
  const endings = pickEndings(kept.map((i) => ready[i].content), earlier);
  const drafts = ready.map((post, i) => ({
    ...post,
    content: { ...post.content, ending: endings[kept.indexOf(i)] } as unknown as Json,
    networks: settings.networks,
    review: reviews[i] as unknown as Json,
    status: weak(reviews[i]) ? ("skipped" as const) : ("draft" as const),
    // A moment apart, so they stay in the week's order.
    created_at: new Date(now + i).toISOString(),
  }));
  const { error } = await db.from("social_posts").insert(drafts);
  if (error) throw new Error(error.message);
  const dropped = reviews.filter(weak).length;
  return { made: ready.length - dropped, dropped };
}

/** How far ahead a holiday's posts are written: well before the bank reaches those days. */
export const HOLIDAYS_AHEAD = 90;
/** What each of a holiday's two days gets written, and how many of them he gets to choose from. */
const HOLIDAY_KINDS: Record<"before" | "day", Kind[]> = { before: ["words", "choice", "meaning"], day: ["culture", "mistake", "quiz"] };
const HOLIDAY_QUIET: Record<"before" | "day", Kind[]> = { before: ["culture", "words", "meaning"], day: ["culture", "choice", "words"] };
const HOLIDAY_CHOICES = 2;
/** A holiday whose posts keep failing the judge isn't tried forever. */
const HOLIDAY_MOST = 18;

/**
 * The holidays' posts (Trevor, 2027-01-01: "the post maker should make them,
 * well in advance"): once a day, for the next two holidays within three months
 * that have none for one of their days yet, three are written for the day
 * before and three for the day, judged like the week's, and the best two of
 * each wait for him to choose (`holiday`). They never mix with the week's
 * drafts, the bank or "Approve all", and one he doesn't pick never goes out.
 * Keeps the year's calendar for the page too (`social_settings.holidays`);
 * its `day` is saved first, so a run that fails waits for tomorrow.
 */
export async function draftHolidays(now = new Date()): Promise<{ made: number; holidays: string[] }> {
  const db = createServerJobClient();
  const today = formatInTimeZone(now, TIME_ZONE, "yyyy-MM-dd");
  const { error: unsaved } = await db.from("social_settings").update({ holidays: { day: today, list: upcoming(now, 400) } as unknown as Json }).eq("id", true);
  if (unsaved) throw new Error(unsaved.message);
  const [{ data: settings }, { data: posts }, { data: ai }, { data: profiles }, free] = await Promise.all([
    db.from("social_settings").select("networks, holidays_skipped").eq("id", true).single(),
    db.from("social_posts").select("kind, status, content, post_at, created_at, holiday, for_day").order("created_at", { ascending: false }).limit(400),
    db.from("ai_settings").select("enabled, tools_cap").eq("id", true).single(),
    db.from("profiles").select("id, role, full_name").order("created_at"),
    siteFile<Record<string, { text: string }>>("free-lessons"),
  ]);
  const admin = profiles?.find((profile) => profile.role === "admin")?.id;
  if (!settings || !posts || !ai || !profiles || !admin) throw new Error("The post maker isn't set up in the database yet.");
  const missing = missingHolidays(upcoming(now, HOLIDAYS_AHEAD), posts, settings.holidays_skipped, today).slice(0, 2);
  if (!missing.length || !ai.enabled) return { made: 0, holidays: [] };

  const conversation = crypto.randomUUID();
  const { data: limits } = await db.rpc("ai_limits", { p_user: admin, p_conversation: conversation });
  const spend = limits as { pool_cost: number; period_cost?: number } | null;
  if (!spend) throw new Error("Couldn't read the AI spend.");
  if (Number(spend.pool_cost) >= Number(ai.tools_cap)) throw new Error("The tools pool is used up. Raise it on the AI tab.");
  const turn = { user_id: admin, conversation_id: conversation, model: modelFor(spend.period_cost) };
  const client = new Anthropic({ maxRetries: 0, timeout: 120_000 });
  const names = profiles.filter((profile) => profile.role !== "admin").flatMap((profile) => profile.full_name?.trim().split(/\s+/)[0] || []);
  const earlier = posts as unknown as (Earlier & { holiday: string | null })[];
  const ids = missing.flatMap(({ holiday }) => holidayOf(holiday.id).lesson ?? []);
  const { data: paid } = ids.length ? await db.from("lesson_content").select("id, text").in("id", ids) : { data: [] };
  const textOf = (id: string) => free?.[id]?.text ?? paid?.find((row) => row.id === id)?.text ?? "";

  let made = 0;
  for (const { holiday, days } of missing) {
    const { id, name, pt, quiet, day, key } = holiday;
    const { facts, lesson } = holidayOf(id);
    const more = lesson && textOf(lesson).slice(0, LIMITS.socialLessonChars);
    const topics: Topic[] = days.flatMap((when) => (quiet ? HOLIDAY_QUIET : HOLIDAY_KINDS)[when].map((kind) => ({ kind, lesson: { id: "", title: name }, holiday: { id, name, pt, quiet, day, when, facts: more ? `${facts}\n\nAn article about it from his site:\n${more}` : facts } })));
    // What its posts of this year and the years before taught.
    const taught = () => earlier.filter((post) => post.content.key?.startsWith(`holiday:${id}:`)).slice(0, 12).map(({ content }) => (content.page ? `${content.title}: ${content.page.point}` : content.title!));
    const batches = Array.from({ length: Math.ceil(topics.length / BATCH) }, (_, n) => topics.slice(n * BATCH, (n + 1) * BATCH));
    const written = (await Promise.all(batches.map((batch) => writeBatch(db, client, socialMessage(batch, () => "", taught), batch, names, turn)))).flat();
    const ready = topics.flatMap((topic, i) => {
      const words = written[i];
      return words ? [{ when: topic.holiday!.when, kind: topic.kind, content: finish(topic, words), caption: words.caption, tags: words.tags }] : [];
    });
    if (!ready.length) continue;
    const reviews = await judge(db, client, ready, turn);
    const kept = bestOfEach(ready.map(({ when }, i) => ({ when, review: reviews[i] })));
    const endings = pickEndings(kept.map((i) => ready[i].content), earlier, quiet);
    const { error } = await db.from("social_posts").insert(
      ready.map(({ when, ...post }, i) => ({
        ...post,
        content: { ...post.content, ending: endings[kept.indexOf(i)] } as unknown as Json,
        networks: settings.networks,
        review: reviews[i] as unknown as Json,
        status: kept.includes(i) ? ("holiday" as const) : ("skipped" as const),
        holiday: key,
        for_day: when === "before" ? holiday.before : day,
        created_at: new Date(Date.now() + i).toISOString(),
      })),
    );
    if (error) throw new Error(error.message);
    earlier.unshift(...kept.map((i) => ({ kind: ready[i].kind, post_at: null, created_at: now.toISOString(), holiday: key, content: { ...ready[i].content, ending: endings[kept.indexOf(i)] } })));
    made += kept.length;
  }
  return { made, holidays: missing.map(({ holiday }) => holiday.key) };
}

/** The holidays with a day ahead that has nothing to choose from and nothing chosen, soonest first. */
export function missingHolidays(list: HolidayDate[], posts: { status: string; holiday: string | null; for_day: string | null }[], skipped: string[], today: string) {
  return list.flatMap((holiday) => {
    const its = posts.filter((post) => post.holiday === holiday.key);
    if (skipped.includes(holiday.key) || its.length >= HOLIDAY_MOST) return [];
    const days = (["before", "day"] as const).filter((when) => holiday[when] > today && !its.some((post) => post.for_day === holiday[when] && post.status !== "skipped"));
    return days.length ? [{ holiday, days }] : [];
  });
}

/** The places of each day's best posts that pass the judge; without a score they stay in the order they came. */
export function bestOfEach(posts: { when: string; review: Review | null }[]) {
  const score = (i: number) => posts[i].review?.score ?? KEEP;
  return ["before", "day"]
    .flatMap((day) => posts.flatMap((post, i) => (post.when === day && !weak(post.review) ? [i] : [])).sort((a, b) => score(b) - score(a)).slice(0, HOLIDAY_CHOICES))
    .sort((a, b) => a - b);
}

const weak = (review: Review | null) => review !== null && review.score < KEEP;

/** The judge's read of up to JUDGED posts; nulls when the call failed, so they still reach Trevor, without a score. */
async function judge(db: Db, client: Anthropic, posts: Judged[], turn: { user_id: string; conversation_id: string; model: string }) {
  const row = { ...turn, feature: "social", scene: "judge", student: `(${posts.length} posts)` };
  try {
    const answer = await askClaude(client, judgePrompt(), [{ role: "user", content: judgeMessage(posts) }], LIMITS.socialJudgeMaxTokens, turn.model);
    await db.from("ai_turns").insert({
      ...row,
      reply: answer.reply,
      input_tokens: answer.usage.input_tokens,
      cached_tokens: answer.usage.cache_read_input_tokens ?? 0,
      output_tokens: answer.usage.output_tokens,
      cost: turnCost(turn.model, answer.usage),
      stop_reason: answer.stopReason,
    });
    return parseReviews(answer.reply, posts);
  } catch (error) {
    console.error("[social] judging failed:", error);
    await db.from("ai_turns").insert({ ...row, reply: "", stop_reason: "error" });
    return posts.map(() => null);
  }
}

/** One AI call for up to BATCH posts; nulls when it failed, so the other batches' drafts still count. */
async function writeBatch(db: Db, client: Anthropic, content: string, topics: Topic[], names: string[], turn: { user_id: string; conversation_id: string; model: string }) {
  const row = { ...turn, feature: "social", scene: "posts", student: `(${topics.length} posts)` };
  try {
    const answer = await askClaude(client, socialPrompt(), [{ role: "user", content }], LIMITS.socialMaxTokens, turn.model);
    await db.from("ai_turns").insert({
      ...row,
      reply: answer.reply,
      input_tokens: answer.usage.input_tokens,
      cached_tokens: answer.usage.cache_read_input_tokens ?? 0,
      output_tokens: answer.usage.output_tokens,
      cost: turnCost(turn.model, answer.usage),
      stop_reason: answer.stopReason,
    });
    const posts = parsePosts(answer.reply, topics, names);
    if (posts.includes(null)) console.info("[social] left out:", topics.flatMap((topic, i) => (posts[i] ? [] : `${topic.kind} ${topic.lesson.id}`)).join(", "));
    return posts;
  } catch (error) {
    console.error("[social] drafting failed:", error);
    await db.from("ai_turns").insert({ ...row, reply: "", stop_reason: "error" });
    return topics.map(() => null);
  }
}

/** Hands files to Buffer, each address once however many networks use it. */
function handing(key: string, organizationId: string) {
  const handed = new Map<string, Promise<string>>();
  return (url: string) => {
    if (!handed.has(url)) handed.set(url, uploadAsset(key, organizationId, url, url.split("/").pop()!));
    return handed.get(url)!;
  };
}

type Going = { id: string; caption: string; tags: string[]; pictures: string[]; content: Content; at: Date; bio: boolean; /** Off only for a post directly from him. */ ai: boolean };

/**
 * One post to one network, its pictures and then its ending; answers Buffer's
 * post id. Only Instagram swipes from pictures to a clip; the others end on the
 * clip's picture (and so does Instagram without `clip`). An ending that Buffer
 * can't take never holds a post back: the next one down goes in its place.
 * Every post carries the AI label where Buffer has one, unless it's directly
 * from Trevor (`ai`). The clip's voices are made and sound real, which Instagram
 * wants said, so a post without the label ends on its picture.
 * A picture is a file in the bucket, or a whole address when one was drawn
 * again by hand after his OK (`public/pictures/` here).
 */
async function deliver(key: string, network: Network, channel: Channel, post: Going, hand: (url: string) => Promise<string>, clip = true): Promise<string> {
  const { content } = post;
  const bucket = createServerJobClient().storage.from(BUCKET);
  const pictures: Asset[] = (await Promise.all(post.pictures.map((path) => hand(path.startsWith("https://") ? path : bucket.getPublicUrl(path).data.publicUrl)))).map((id) => ({ image: { id } }));
  const text = textFor(network, { id: post.id, caption: post.caption, tags: post.tags, lesson: content.lesson, page: Boolean(content.page), bio: post.bio, ai: post.ai });
  const ending = content.ending && endingFiles(content.ending);
  const endings: (() => Promise<Asset[]>)[] = [async () => []];
  if (ending) endings.unshift(async () => [{ image: { id: await hand(ending.still) } }]);
  if (ending && clip && post.ai && network === "instagram") endings.unshift(async () => [{ video: { id: await hand(ending.clip) } }]);
  for (;;) {
    const make = endings.shift()!;
    try {
      const last = await make().catch((err) => {
        throw new Refused(message(err));
      });
      return await createPost(key, { channelId: channel.id, text, assets: [...pictures, ...last], metadata: metadataFor(network, content.hook, { ai: post.ai, video: last.some((asset) => "video" in asset) }), at: post.at });
    } catch (err) {
      // Tried again only when Buffer read it and said no: after any other error the post may be there already.
      if (!(err instanceof Refused) || !endings.length) throw err;
      console.error(`[social] ${network} went without its ending:`, err);
    }
  }
}

/** Takes the post with the latest time back out of Buffer, never one of his own there nor one he moved there: it's approved still, and a later run hands it over again. */
export async function makeRoom(channel: Channel, there: Map<string, BufferPost>, waiting: Map<string, number>) {
  const db = createServerJobClient();
  const { data: later } = await db.from("social_posts").select("id, post_at, results").eq("status", "sent").gt("post_at", new Date(Date.now() + 20 * 60_000).toISOString());
  const idsOf = (post: { results: Json }) => Object.values(post.results as unknown as Results).flatMap(({ id, state }) => (id && state === "scheduled" && there.get(id)?.status === "scheduled" ? [id] : []));
  // He moved it there, whether that was read yet or not.
  const moved = (post: { results: Json; post_at: string | null }) => idsOf(post).some((id) => Math.abs(new Date(there.get(id)!.dueAt ?? 0).getTime() - new Date(post.post_at!).getTime()) > 60_000);
  const last = (later ?? []).filter((post) => idsOf(post).some((id) => there.get(id)!.channelId === channel.id) && !moved(post)).sort((a, b) => b.post_at!.localeCompare(a.post_at!))[0];
  if (!last) return;
  let out = idsOf(last);
  try {
    await changePost(last.id, {});
  } catch (err) {
    console.error("[social] couldn't make all the room in Buffer:", err);
    // Out on one network and still there on another: it waits here with what's there, so a later run fills in the rest.
    const { data: now } = await db.from("social_posts").select("status, results").eq("id", last.id).single();
    const left = Object.entries((now?.results ?? {}) as unknown as Results).filter(([, result]) => result?.state === "scheduled");
    out = out.filter((id) => !left.some(([, result]) => result?.id === id));
    if (out.length && now?.status === "sent") await db.from("social_posts").update({ status: "approved", claimed_at: null, results: Object.fromEntries(left) as unknown as Json }).eq("id", last.id);
  }
  for (const id of out) {
    const { channelId } = there.get(id)!;
    waiting.set(channelId, waiting.get(channelId)! - 1);
    there.delete(id);
  }
}

/** Sends every approved post that's due. Each network stands alone: one that fails doesn't stop the others. */
export async function sendDue(secret: string): Promise<{ sent: number; failed: number }> {
  const db = createServerJobClient();
  const { data: posts, error } = await db.rpc("claim_social_posts", { p_secret: secret });
  if (error) throw new Error(`claim_social_posts: ${error.message}`);
  if (!posts?.length) return { sent: 0, failed: 0 };
  const key = process.env.BUFFER_API_KEY;
  const account = key ? await bufferAccount(key).catch(message) : "Buffer isn't connected yet.";
  const { data: settings } = await db.from("social_settings").select("bio_ready").eq("id", true).single();

  // Early ones wait while Buffer is full: its limit counts what he scheduled there himself too. They also wait when it doesn't answer.
  const soon = (post: { post_at: string | null }) => new Date(post.post_at!).getTime() < Date.now() + 20 * 60_000;
  const there = typeof account === "string" ? null : await readPosts(key!, account.organizationId, account.channels.map((channel) => channel.id), new Date(Date.now() - DAY)).catch((err) => (console.error("[social] couldn't read what waits in Buffer:", err), null));
  const waiting = there ? waitingIn(there) : new Map<string, number>();

  const isFull = async ({ organizationId, channels }: { organizationId: string; channels: Channel[] }, network: Network) => {
    const { id } = channelFor(network, channels);
    return readPosts(key!, organizationId, [id], new Date()).then((now) => (waitingIn(now).get(id) ?? 0) >= MOST_SCHEDULED, () => true);
  };
  const own: Partial<Record<Network, number>> = {};
  let sent = 0;
  let held = 0; // early ones
  let waits = 0;
  for (const post of [...posts].sort((a, b) => a.post_at!.localeCompare(b.post_at!))) {
    const results = { ...(post.results as unknown as Results) };
    const save = (extra: { status?: "sent" | "failed" } = {}) => db.from("social_posts").update({ results: results as unknown as Json, ...extra }).eq("id", post.id);
    const content = post.content as unknown as Content;
    // A claimed post always has its time (social_posts_dated).
    const going: Going = { id: post.id, caption: post.caption, tags: post.tags, pictures: post.pictures, content, at: new Date(post.post_at!), bio: Boolean(settings?.bio_ready), ai: post.ai_label !== false };
    // A network he hasn't connected yet is left out while another one is there: Instagram alone is a start.
    const connected = (post.networks as Network[]).filter((network) => typeof account !== "string" && account.channels.some((channel) => channel.service === network));
    const networks = connected.length ? connected : (post.networks as Network[]);
    const hand = typeof account === "string" ? null : handing(key!, account.organizationId);
    const targets = typeof account === "string" ? [] : account.channels.filter((channel) => networks.includes(channel.service as Network));
    const full = (channel: Channel) => (waiting.get(channel.id) ?? 0) >= MOST_SCHEDULED;
    const missing = targets.filter((channel) => !results[channel.service as Network]?.id);
    // One chosen late, like a holiday's that same morning, still makes its time: the last of the others comes back out and waits here.
    if (soon(post) && there) for (const channel of missing) if (full(channel)) await makeRoom(channel, there, waiting);
    const early = !soon(post);
    const silent = key && typeof account === "string" && going.at.getTime() > Date.now();
    if (silent || (early && missing.length && (!there || missing.some(full)))) {
      await db.from("social_posts").update({ status: "approved", claimed_at: null }).eq("id", post.id);
      waits += 1;
      if (early) held += 1;
      continue;
    }
    for (const channel of missing) waiting.set(channel.id, (waiting.get(channel.id) ?? 0) + 1);
    let again = false;
    for (const network of networks) {
      if (results[network]?.id) continue;
      try {
        if (typeof account === "string" || !hand) throw new Error(String(account));
        const channel = channelFor(network, account.channels);
        own[network] = (own[network] ?? 0) + 1;
        results[network] = { id: await deliver(key!, network, channel, going, hand), state: "scheduled" };
      } catch (err) {
        // Full after all: another run, or he, was quicker. It waits for a place until its time.
        if (err instanceof Refused && typeof account !== "string" && going.at.getTime() > Date.now() && (await isFull(account, network))) {
          again = true;
          continue;
        }
        console.error(`[social] ${network} failed:`, err);
        results[network] = { state: "error", error: message(err), at: new Date().toISOString() };
      }
      // Saved after each one, so a job that dies never forgets what it already sent.
      await save();
    }
    if (again) {
      await db.from("social_posts").update({ status: "approved", claimed_at: null, results: results as unknown as Json }).eq("id", post.id);
      waits += 1;
      if (early) held += 1;
      continue;
    }
    const failed = networks.some((network) => results[network]?.state === "error");
    await save({ status: failed ? "failed" : "sent" });
    if (!failed) sent += 1;
  }
  // Looked at again in three hours, or 15 minutes before a post's time, whichever comes first.
  if (held) await db.from("social_settings").update({ early_from: new Date(Date.now() + 3 * 3_600_000).toISOString() }).eq("id", true);
  await countCalls(db, own, typeof account === "string" ? undefined : account.channels);
  return { sent, failed: posts.length - sent - waits };
}

/**
 * Gives the next open times to posts from the bank, once the day's last one is
 * out (private.request_social_run says when). Only posts he approved, only
 * times nobody has: the database checks both again (fill_social_posts). The
 * page shows what it did, and what stayed open, from `social_settings.fill`.
 */
export async function fillBank(secret: string, now = new Date()): Promise<{ filled: number; open: number }> {
  const db = createServerJobClient();
  const [{ data: settings }, { data: posts }] = await Promise.all([
    db.from("social_settings").select("plan, planned, videos, holidays_skipped").eq("id", true).single(),
    db.from("social_posts").select("id, kind, status, post_at, created_at, starred_at, networks, holiday, for_day").in("status", ["draft", "banked", "approved", "sending", "sent", "failed"]).or(`post_at.is.null,post_at.gt.${new Date(now.getTime() - DAY).toISOString()}`),
  ]);
  if (!settings || !posts) throw new Error("Couldn't read the plan or the posts.");
  const { fills, open } = fillTimes(settings.plan as unknown as Plan, posts as unknown as Waiting[], (settings.planned ?? []) as unknown as Planned[], now, (settings.videos ?? []) as unknown as Pending[], settings.holidays_skipped);
  const { data: filled, error } = await db.rpc("fill_social_posts", { p_secret: secret, p_fills: fills.map(({ id, at }) => ({ id, at: at.toISOString() })) as unknown as Json, p_open: open });
  if (error) throw new Error(`fill_social_posts: ${error.message}`);
  const count = filled ?? 0;
  return { filled: count, open: open + fills.length - count };
}

/**
 * Reads back every post of the last 30 days, and those waiting in Buffer: is
 * it up, its link and its numbers, or did he move it or take it out over there.
 * Keeps what else he scheduled in Buffer, like the Friday video, for the
 * calendar. Clears the pictures of older posts.
 */
export async function readResults(known?: { organizationId: string; channels: Channel[] }): Promise<{ read: number }> {
  const db = createServerJobClient();
  const key = process.env.BUFFER_API_KEY;
  if (!key) return { read: 0 };
  const now = new Date();
  const since = new Date(now.getTime() - 30 * DAY);

  const { data: old } = await db.from("social_posts").select("id, pictures").in("status", ["sent", "failed", "skipped"]).or(`post_at.lt.${since.toISOString()},and(post_at.is.null,updated_at.lt.${since.toISOString()})`).filter("pictures", "neq", "{}").limit(50);
  for (const post of old ?? []) {
    await db.storage.from(BUCKET).remove(post.pictures);
    await db.from("social_posts").update({ pictures: [] }).eq("id", post.id);
  }

  const { data: posts } = await db.from("social_posts").select("id, status, post_at, updated_at, results, caption, tags, pictures, content, ai_label").in("status", ["sent", "failed"]).gt("post_at", since.toISOString());
  if (!posts) return { read: 0 };
  let there;
  let channels: Channel[] | undefined;
  let organizationId = "";
  const unsure = new Set<string>();
  let short = false;
  try {
    const account = known ?? (await bufferAccount(key));
    ({ channels, organizationId } = account);
    // A day of room on each side of the 30.
    there = await readPosts(key, organizationId, channels.map((channel) => channel.id), new Date(since.getTime() - DAY));
    // One of ours that the list doesn't have is asked for by its id: gone only when Buffer says so, never because a list is short.
    for (const result of posts.flatMap((post) => Object.values(post.results as unknown as Results))) {
      if (!result.id || result.state === "error" || there.has(result.id)) continue;
      const one = await getPost(key, result.id).catch((err) => (console.error("[social] couldn't ask Buffer for a post:", err), "unknown" as const));
      if (one === "unknown") unsure.add(result.id);
      else if (one) there.set(result.id, one);
      if (one) short = true;
    }
    if (short) console.error("[social] Buffer's list left some of our posts out:", there.size);
  } finally {
    await countCalls(db, {}, channels);
  }
  const ours = new Set(posts.flatMap((post) => Object.values(post.results as unknown as Results).map((result) => result.id)));
  const { data: before } = await db.from("social_settings").select("planned").eq("id", true).single();
  // From a short list, his own posts there stay as they were.
  if (!short) await db.from("social_settings").update({ planned: planned([...there.values()].filter((post) => !ours.has(post.id)), channels, (before?.planned ?? []) as unknown as Planned[], now) as unknown as Json }).eq("id", true);
  let read = 0;
  for (const post of posts) {
    const results = { ...(post.results as unknown as Results) };
    let status = post.status;
    for (const [network, result] of Object.entries(results) as [Network, Result][]) {
      if (!result.id || unsure.has(result.id)) continue;
      const found = there.get(result.id);
      const next: Result = {
        ...result,
        ...(found
          ? {
              state: found.status === "error" ? "error" : found.status === "sent" ? "sent" : "scheduled",
              link: found.externalLink ?? result.link,
              ...(found.status === "error" ? { error: found.error?.message ?? "The network refused it." } : {}),
              ...(found.metrics?.length ? { metrics: Object.fromEntries(found.metrics.map((metric) => [metric.type, metric.value])) } : {}),
              moved: found.status === "scheduled" && found.dueAt && Math.abs(new Date(found.dueAt).getTime() - new Date(post.post_at!).getTime()) > 60_000 ? found.dueAt : undefined,
            }
          : // Gone from Buffer without going out: his doing, so it's never sent again by itself.
            result.state === "scheduled"
            ? { state: "removed" as const, moved: undefined }
            : {}),
        read_at: now.toISOString(),
      };
      results[network] = next.state !== result.state && next.state !== "scheduled" ? { ...next, at: now.toISOString() } : next;
      if (found) read += 1;
      if (found?.status !== "error") continue;
      const content = post.content as unknown as Content;
      // Instagram said no to a post that ended on a clip: it goes out once more with the clip's picture.
      if (network === "instagram" && content.ending && !result.still && result.state === "scheduled") {
        try {
          const { data: settings } = await db.from("social_settings").select("bio_ready").eq("id", true).single();
          const going: Going = { id: post.id, caption: post.caption, tags: post.tags, pictures: post.pictures, content, at: now, bio: Boolean(settings?.bio_ready), ai: post.ai_label !== false };
          results[network] = { id: await deliver(key, network, channelFor(network, channels), going, handing(key, organizationId), false), state: "scheduled", still: true };
          console.error("[social] instagram refused the clip, sent again with its picture:", found.error?.message);
          continue;
        } catch (err) {
          console.error("[social] instagram, second try failed:", err);
        }
      }
      status = "failed";
    }
    // Not over a change he made while this was reading.
    await db.from("social_posts").update({ results: results as unknown as Json, status }).eq("id", post.id).eq("updated_at", post.updated_at);
  }
  return { read };
}

/**
 * The posts in Buffer that aren't this page's, a line each for all their
 * networks, with how each one went (`results`, as on a post), so a Friday video
 * that missed shows as missed. The past ones stay, so their days keep their marks.
 */
export function planned(posts: Pick<BufferPost, "dueAt" | "text" | "via" | "channelId" | "status" | "externalLink" | "error">[], channels: Channel[], before: Planned[], now: Date): Planned[] {
  const found = new Map<string, Required<Planned>>();
  for (const { dueAt, text, via, channelId, status, externalLink, error } of posts) {
    if (!dueAt || via === "network") continue;
    const title = text.trim().split("\n")[0].slice(0, 80) || "A post in Buffer";
    const service = channels.find((channel) => channel.id === channelId)?.service;
    const key = `${dueAt.slice(0, 16)} ${title}`;
    const one: Required<Planned> = found.get(key) ?? { at: dueAt, title, networks: [], results: {} };
    if (service && !one.networks.includes(service)) one.networks.push(service);
    if (service) one.results[service] = status === "error" ? { state: "error", error: error?.message ?? "The network refused it." } : { state: status === "sent" ? "sent" : "scheduled", ...(externalLink ? { link: externalLink } : {}) };
    found.set(key, one);
  }
  const past = before.filter((one) => new Date(one.at) < now && !found.has(`${one.at.slice(0, 16)} ${one.title}`));
  return [...past, ...found.values()].sort((a, b) => a.at.localeCompare(b.at));
}

/** What he can change on a post, also once it's in Buffer. */
export type Change = Partial<Pick<Database["public"]["Tables"]["social_posts"]["Update"], "content" | "caption" | "tags" | "post_at" | "networks" | "ending_auto" | "ai_label" | "status" | "results">>;

/**
 * A change to a post that waits in Buffer: it's taken out there first, then
 * changed here, and the next run (every five minutes) puts it back as it is
 * now, or doesn't: with new words it needs his OK again, and in the bank it has
 * no date. Refused once it's about to go out. When Buffer doesn't answer,
 * nothing changes here either.
 */
export async function changePost(id: string, change: Change) {
  const db = createServerJobClient();
  const key = process.env.BUFFER_API_KEY;
  if (!key) throw new Error("Buffer isn't connected yet.");
  // "sending" holds it: no run takes it and no second change starts.
  const { data: post } = await db
    .from("social_posts")
    .update({ status: "sending", claimed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "sent")
    .gt("post_at", new Date(Date.now() + 3 * 60_000).toISOString())
    .select()
    .maybeSingle();
  if (!post) throw new Error("It's about to go out, or it's out already. Change it in Buffer, or on the network itself.");
  const results = { ...(post.results as unknown as Results) };
  try {
    for (const [network, result] of Object.entries(results) as [Network, Result][]) {
      if (!result.id) continue;
      // One marked as gone is looked up again before it's put back: it must never go out twice.
      if (result.state === "removed" && !(await getPost(key, result.id))) continue;
      if (result.state !== "scheduled" && result.state !== "removed") throw new Error(`It's out on ${network} already.`);
      await deletePost(key, result.id);
      results[network] = { ...result, state: "removed" };
    }
  } catch (err) {
    await db.from("social_posts").update({ status: "sent", results: results as unknown as Json }).eq("id", id);
    throw err;
  } finally {
    await countCalls(db);
  }
  const { data: saved, error } = await db.from("social_posts").update({ status: "approved", claimed_at: null, ...change, results: {} }).eq("id", id).select().single();
  if (!error) return saved;
  // Out of Buffer but not changed: it goes back as it was.
  await db.from("social_posts").update({ status: "approved", claimed_at: null, results: {} }).eq("id", id);
  throw new Error(error.message);
}

/**
 * Which networks Buffer can post to right now, for the page: "ok" or the line
 * that says what's missing, and under `accounts` the name of the account each
 * one posts to, so Trevor sees it's the right one.
 */
export async function connections(networks: readonly Network[]) {
  const answers: Record<string, string> = {};
  const accounts: Record<string, string> = {};
  const key = process.env.BUFFER_API_KEY;
  const account = key ? await bufferAccount(key).catch(message) : "Not connected yet.";
  if (key) await countCalls(createServerJobClient(), {}, typeof account === "string" ? undefined : account.channels);
  // Names only, never the key: the log shows what Buffer has when a connection looks wrong.
  console.info("[social] Buffer:", typeof account === "string" ? account : account.channels.map((c) => `${c.service} ${c.type} ${c.name}${c.isDisconnected ? " (disconnected)" : ""}${c.isLocked ? " (locked)" : ""}`).join(", ") || "no channels");
  for (const network of networks) {
    try {
      if (typeof account === "string") throw new Error(account);
      accounts[network] = channelFor(network, account.channels).name;
      answers[network] = "ok";
    } catch (err) {
      answers[network] = message(err);
    }
  }
  // He's on the page: what he moved or took out in Buffer shows right away.
  if (typeof account !== "string") await readResults(account).catch((err) => console.error("[social] reading Buffer back failed:", err));
  return { ...answers, accounts };
}
