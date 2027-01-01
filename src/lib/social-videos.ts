import { createHash, randomUUID } from "node:crypto";

import { type Asset, bufferAccount, channelFor, createPost, MOST_SCHEDULED, readPosts, Refused, uploadAsset, waitingIn } from "@/lib/buffer";
import { createServerJobClient } from "@/lib/integration-status";
import { countCalls, makeRoom, message } from "@/lib/social-jobs";
import type { Planned } from "@/lib/social-fill";
import type { Json } from "@/lib/supabase/database.types";

/**
 * The Friday videos wait on his site, and Buffer gets one a week (Trevor,
 * 2027-01-01: "Once the Friday video goes out, then we can send next week's"):
 * each goes over from a week before its time, once the one before it is out.
 * One that's late or that Instagram refused holds the next one up for two hours,
 * no longer. Instagram only (his word, 2026-12-29). When each is due, and the
 * fields: 20270101220000_social_friday_videos.sql.
 */
export type Video = { day: string; title: string; at: string; caption: string; video: string; cover?: string; offset?: number; approved?: boolean; file?: string | null; handed?: { id: string; at: string } | null; error?: string | null };

const BUCKET = "videos";
const DAY = 86_400_000;
type Db = ReturnType<typeof createServerJobClient>;

/** A file copied into the site's own storage, read back before anything counts on it. */
async function copy(db: Db, url: string, path: string, type: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Couldn't read the file (${res.status}).`);
  const body = Buffer.from(await res.arrayBuffer());
  const said = Number(res.headers.get("content-length"));
  if (!body.length || (said && said !== body.length)) throw new Error("The file came through cut short.");
  const files = db.storage.from(BUCKET);
  const { error } = await files.upload(path, body, { contentType: type });
  if (error) throw new Error(`Couldn't save the file: ${error.message}`);
  const sha256 = createHash("sha256").update(body).digest("hex");
  const { data: back } = await files.download(path);
  if (!back || createHash("sha256").update(Buffer.from(await back.arrayBuffer())).digest("hex") !== sha256) throw new Error("The saved file isn't the same as the first one.");
  return { url: files.getPublicUrl(path).data.publicUrl, bytes: body.length, sha256 };
}

/** One step for the next video that needs one: its own copy of the file first, then Buffer. */
export async function handVideo(secret: string): Promise<{ day?: string; did: string }> {
  const db = createServerJobClient();
  const { data, error } = await db.rpc("claim_social_video", { p_secret: secret });
  if (error) throw new Error(`claim_social_video: ${error.message}`);
  const video = data as unknown as Video | null;
  if (!video) return { did: "nothing" };
  const { day } = video;
  const save = async (fields: Record<string, unknown>, planned?: Planned) => {
    const { error } = await db.rpc("save_social_video", { p_secret: secret, p_day: day, p_fields: fields as Json, ...(planned && { p_planned: planned as unknown as Json }) });
    if (error) throw new Error(`save_social_video: ${error.message}`);
  };
  const at = new Date(video.at);
  const soon = at.getTime() < Date.now() + 20 * 60_000;

  if (!video.file) {
    try {
      const name = `${day}-${randomUUID()}`;
      const kept = await copy(db, video.video, `${name}.mp4`, "video/mp4");
      const cover = video.cover ? await copy(db, video.cover, `${name}.jpg`, "image/jpeg").catch((err) => (console.error("[social] a video's cover wasn't copied:", err), null)) : null;
      await save({ file: `${name}.mp4`, from: video.video, video: kept.url, bytes: kept.bytes, sha256: kept.sha256, ...(cover && { cover: cover.url }), tried: null, error: null });
      return { day, did: "kept" };
    } catch (err) {
      console.error("[social] a video wasn't copied:", err);
      await save({ error: message(err) });
      // Close to its time it goes from where it is.
      if (!soon) return { day, did: "failed" };
    }
  }

  const key = process.env.BUFFER_API_KEY;
  let account: Awaited<ReturnType<typeof bufferAccount>> | undefined;
  try {
    if (!key) throw new Error("Buffer isn't connected yet.");
    account = await bufferAccount(key);
    const channel = channelFor("instagram", account.channels);
    const there = await readPosts(key, account.organizationId, account.channels.map((one) => one.id), new Date(Date.now() - DAY));
    const onInstagram = [...there.values()].filter((post) => post.channelId === channel.id);
    const planned = { at: at.toISOString(), title: video.caption.trim().split("\n")[0].slice(0, 80), networks: ["instagram"], results: { instagram: { state: "scheduled" } } };

    // It's there already, put by hand or by a run that died before it could say so: never a second one.
    const same = onInstagram.find((post) => post.text.trim() === video.caption.trim());
    if (same) {
      await save({ handed: { id: same.id, at: new Date().toISOString() }, error: null });
      return { day, did: "found" };
    }

    const { data: settings } = await db.from("social_settings").select("videos").eq("id", true).single();
    const before = ((settings?.videos ?? []) as unknown as Video[]).filter((one) => one.day < day && one.caption);
    const ahead = onInstagram.some((post) => ["scheduled", "sending"].includes(post.status) && before.some((one) => one.caption.trim() === post.text.trim()) && Date.now() < new Date(post.dueAt!).getTime() + 2 * 3_600_000);
    if (ahead && at.getTime() - Date.now() > DAY) return { day, did: "waits" };

    const waiting = waitingIn(there);
    const full = () => (waiting.get(channel.id) ?? 0) >= MOST_SCHEDULED;
    if (full() && soon) await makeRoom(channel, there, waiting);
    if (full() && !soon) return { day, did: "waits" };

    const id = await uploadAsset(key, account.organizationId, video.video, `${day}.mp4`);
    const send = (asset: Asset) => createPost(key, { channelId: channel.id, text: video.caption, assets: [asset], metadata: { instagram: { type: "reel", shouldShareToFeed: true, isAiGenerated: true } }, at });
    const made = await send({ video: { id, ...(video.offset !== undefined && { metadata: { thumbnailOffset: video.offset } }) } }).catch((err) => {
      // Better with another frame on its cover than not at all.
      if (video.offset === undefined || !(err instanceof Refused || /thumbnailOffset|VideoAsset/.test(message(err)))) throw err;
      console.error("[social] a video went without its cover's moment:", err);
      return send({ video: { id } });
    });
    await save({ handed: { id: made, at: new Date().toISOString() }, error: null }, planned);
    return { day, did: "handed" };
  } catch (err) {
    console.error("[social] a video wasn't handed over:", err);
    await save({ error: message(err) });
    return { day, did: "failed" };
  } finally {
    await countCalls(db, {}, account?.channels);
  }
}

/** A month after a video went out its page shows only the cover (stillPlays in the landing repo's posts.js), so its file goes. */
export async function clearVideos(secret: string, now = new Date()) {
  const db = createServerJobClient();
  const { data } = await db.from("social_settings").select("videos, planned").eq("id", true).single();
  const out = ((data?.planned ?? []) as unknown as Planned[]).filter((one) => one.results?.instagram?.state === "sent").map((one) => Math.floor(new Date(one.at).getTime() / 60_000));
  for (const { day, at, file } of (data?.videos ?? []) as unknown as Video[]) {
    if (!file || new Date(at).getTime() > now.getTime() - 32 * DAY || !out.includes(Math.floor(new Date(at).getTime() / 60_000))) continue;
    const { error } = await db.storage.from(BUCKET).remove([file]);
    if (!error) await db.rpc("save_social_video", { p_secret: secret, p_day: day, p_fields: { file: null } });
  }
}
