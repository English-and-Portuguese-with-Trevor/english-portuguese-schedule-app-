import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Weeks of the real hand-over against a Buffer that refuses an eleventh waiting
// post, as its free plan does (Trevor, 2027-01-01: "I just want to make sure it
// won't send it to buffer early because I can only send 10 per account at a time").
type Row = { id: string; status: string; post_at: string; networks: string[]; results: Record<string, { id?: string; state: string }>; [more: string]: unknown };
type There = { id: string; channelId: string; dueAt: string; status: string; text?: string; assets?: unknown; metadata?: unknown; own?: true };
const world = vi.hoisted(() => ({ rows: [] as Row[], there: [] as There[], earlyFrom: 0, refused: 0, most: 0, blind: false, down: false, keeps: "", hides: 0, handed: [] as { id: string; at: number; due: number; text: string }[], videos: [] as Record<string, unknown>[], planned: [] as unknown[], files: new Map<string, Buffer>() }));
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const DENVER = -7; // All of this is before the clock changes in March.
const at = (day: string, time: string) => new Date(`${day}T${time}:00-07:00`).toISOString();
const plus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// private.social_hand_over_until(), as in 20261230170000.
function handOverUntil() {
  const now = Date.now(), local = new Date(now + DENVER * HOUR);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - DENVER * HOUR;
  return Math.max(now + 15 * MIN, world.earlyFrom <= now ? midnight + (local.getUTCHours() >= 19 ? 3 : 2) * DAY - 1000 : 0);
}
// private.social_video_due(), as in 20270101220000.
const videoDue = (one: Record<string, unknown>) => {
  const time = Date.parse(one.at as string), now = Date.now();
  return Boolean(one.approved && !one.handed && one.video && one.caption) && time > now - DAY && (!one.file || Boolean(one.hand_now) || time <= now + 7 * DAY) && (!one.tried || Date.parse(one.tried as string) < now - (time < now + 20 * MIN && time > now - HOUR ? 4 : 29) * MIN);
};
const due = (row: Row) => row.status === "approved" && Date.parse(row.post_at) <= handOverUntil();

vi.mock("@/lib/integration-status", () => {
  const from = (table: string) => {
    const tests: ((row: Row) => boolean)[] = [];
    let fields: Record<string, unknown> | null = null;
    const run = () => {
      if (table === "social_settings") return void (fields?.early_from && (world.earlyFrom = Date.parse(fields.early_from as string))), { data: { bio_ready: false, videos: structuredClone(world.videos), planned: world.planned }, error: null };
      const found = table === "social_posts" ? world.rows.filter((row) => tests.every((test) => test(row))) : [];
      if (fields) for (const row of found) Object.assign(row, structuredClone(fields));
      return { data: structuredClone(found), error: null };
    };
    const one = async () => { const { data, error } = run(); return { data: Array.isArray(data) ? (data[0] ?? null) : data, error }; };
    const chain: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(run()), single: one, maybeSingle: one, upsert: async () => ({}), insert: async () => ({}) };
    chain.select = () => chain;
    chain.update = (next: Record<string, unknown>) => ((fields = next), chain);
    chain.eq = (column: string, value: unknown) => (tests.push((row) => row[column] === value), chain);
    chain.gt = (column: string, value: string) => (tests.push((row) => String(row[column]) > value), chain);
    return chain;
  };
  const rpc = async (name: string, args: { p_day?: string; p_fields?: object; p_planned?: unknown }) => {
    if (name === "claim_social_video") {
      const one = world.videos.filter(videoDue).sort((a, b) => String(a.tried ?? "").localeCompare(String(b.tried ?? "")) || String(a.at).localeCompare(String(b.at)))[0];
      if (one) one.tried = new Date().toISOString();
      return { data: structuredClone(one ?? null), error: null };
    }
    if (name === "save_social_video") {
      Object.assign(world.videos.find((one) => one.day === args.p_day)!, args.p_fields);
      if (args.p_planned) world.planned.push(args.p_planned);
    }
    if (name !== "claim_social_posts") return { data: null, error: null };
    const claimed = world.rows.filter(due);
    for (const row of claimed) row.status = "sending";
    return { data: structuredClone(claimed), error: null };
  };
  return { createServerJobClient: () => ({ from, rpc, storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: `https://site/${path}` } }), upload: async (path: string, body: Buffer) => (world.files.set(path, body), { error: null }), download: async (path: string) => ({ data: new Blob([new Uint8Array(world.files.get(path)!)]) }), remove: async (paths: string[]) => (paths.forEach((path) => world.files.delete(path)), { error: null }) }) } }) };
});
vi.mock("@/lib/buffer", async (original) => {
  const real = await original<typeof import("@/lib/buffer")>();
  const waits = (channelId: string) => world.there.filter((post) => post.channelId === channelId && post.status === "scheduled").length;
  return {
    ...real,
    bufferAccount: async () => {
      if (world.down) throw new Error("Buffer: answered 503");
      return { organizationId: "o", channels: ["instagram", "facebook"].map((service) => ({ id: service, service, name: "portuguese", isDisconnected: false, isLocked: false })) };
    },
    uploadAsset: async (_k: string, _o: string, url: string) => url,
    readPosts: async () => {
      if (world.blind) throw new Error("Buffer: answered 503");
      return new Map(world.there.map((post) => [post.id, { text: "", ...post, via: "api", externalLink: null, error: null, metrics: null }]));
    },
    createPost: async (_key: string, post: { channelId: string; at: Date; text: string; assets: unknown; metadata: unknown }) => {
      if (world.blind) throw new Error("Buffer: answered 503");
      if (waits(post.channelId) >= 10) {
        world.refused += 1;
        throw new real.Refused("Buffer: full");
      }
      const id = `b${world.handed.length}`;
      world.there.push({ id, channelId: post.channelId, dueAt: post.at.toISOString(), status: "scheduled", text: post.text, assets: post.assets, metadata: post.metadata });
      world.handed.push({ id, at: Date.now(), due: post.at.getTime(), text: post.text });
      world.most = Math.max(world.most, waits(post.channelId));
      return id;
    },
    deletePost: async (_key: string, id: string) => {
      if (id === world.keeps) throw new Error("Buffer: answered 503");
      world.there = world.there.filter((post) => post.id !== id);
    },
    getPost: async (_key: string, id: string) => world.there.find((post) => post.id === id) ?? null,
  };
});
import { sendDue } from "@/lib/social-jobs";
import { clearVideos, handVideo } from "@/lib/social-videos";

const post = (id: string, post_at: string): Row => ({ id, status: "approved", post_at, approved_at: "x", networks: ["instagram", "facebook"], results: {}, caption: "c", tags: [], pictures: ["1.jpg"], content: { lesson: { id: "", title: "" }, slides: [], hook: "h", ending: "both-web" }, ai_label: true });
/** A Friday video on his site, as it's kept in `social_settings.videos`. */
const friday = (day: string, more = {}) => ({ day, at: at(day, "18:00"), title: day, caption: `The video of ${day}\n\nMore words`, video: `https://buffer/${day}`, offset: 5000, approved: true, ...more });
const inBuffer = (day: string) => world.there.push({ id: `b ${day}`, channelId: "instagram", dueAt: at(day, "18:00"), status: "scheduled", text: friday(day).caption });
const waitingVideos = () => world.there.filter((one) => one.status === "scheduled" && one.text?.startsWith("The video of"));
/** Videos that Instagram refuses, and ones it never finishes. */
const refuses = new Set<string>(), stuck = new Set<string>();
/** His plan: 9 and 5, and 1 PM too on weekends; a Friday's 5 PM is the video's. */
const plan = (day: string) => {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return weekday === 5 ? ["09:00"] : weekday % 6 ? ["09:00", "17:00"] : ["09:00", "13:00", "17:00"];
};
const ownVideo = (friday: string) => world.there.push({ id: `video ${friday}`, channelId: "instagram", dueAt: at(friday, "18:00"), status: "scheduled", own: true });

/** From `start` on, every five minutes as pg_cron does. `ahead`: how many Friday videos wait there at once. `picks`: posts he chooses, and when. */
async function live(start: string, days: number, ahead: number, picks: { when: string; id: string; at: string }[] = [], tick: () => void = () => {}) {
  for (let d = 0; d < days + 3; d++) for (const time of plan(plus(start, d))) world.rows.push(post(`${plus(start, d)} ${time}`, at(plus(start, d), time)));
  let friday = plus(start, (5 - new Date(`${start}T12:00:00Z`).getUTCDay() + 7) % 7);
  for (let i = 0; i < ahead; i++) ownVideo(plus(friday, 7 * i));
  const end = Date.parse(at(plus(start, days), "00:00"));
  for (let now = Date.parse(at(start, "00:00")); now < end; now += 5 * MIN) {
    vi.setSystemTime(now);
    for (const pick of picks.splice(0).filter((one) => Date.parse(one.when) > now || void world.rows.push(post(one.id, one.at)))) picks.push(pick);
    for (const one of world.there) {
      if (one.status !== "scheduled" || Date.parse(one.dueAt) > now) continue;
      if (one.status === "scheduled" && stuck.has(one.text ?? "")) continue;
      one.status = refuses.has(one.text ?? "") ? "error" : "sent";
      if (one.own) { friday = plus(friday, 7); ownVideo(plus(friday, 7 * (ahead - 1))); }
    }
    // One thing a run, the posts first (private.request_social_run).
    if (world.rows.some(due)) await sendDue("s");
    else if (world.videos.some(videoDue)) await handVideo("s");
    tick();
  }
  // Everything that was due by then is out, once on each network, at its own time.
  const past = world.rows.filter((row) => Date.parse(row.post_at) < end - HOUR);
  for (const row of past) {
    expect([row.id, row.status]).toEqual([row.id, "sent"]);
    for (const network of ["instagram", "facebook"]) expect(world.there.filter((one) => one.channelId === network && one.status === "sent" && one.dueAt === row.post_at && !one.own)).toHaveLength(1);
  }
  return past.length;
}

describe("Buffer's ten", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.BUFFER_API_KEY = "k";
    Object.assign(world, { rows: [], there: [], earlyFrom: 0, refused: 0, most: 0, blind: false, down: false, keeps: "", hides: 0, handed: [], videos: [], planned: [], files: new Map() });
    refuses.clear();
    stuck.clear();
    vi.stubGlobal("fetch", async (url: string) => new Response(`the file at ${url}`));
  });
  afterEach(() => (vi.unstubAllGlobals(), void vi.useRealTimers()));

  it("never get an eleventh, on the weekends of the holidays with one more post a day and four videos waiting", async () => {
    const extra = ["2027-01-17", "2027-01-18", "2027-02-08", "2027-02-09", "2027-02-13", "2027-02-14", "2027-02-15"].map((day) => ({ when: at("2027-01-11", "08:00"), id: `holiday ${day}`, at: at(day, "11:00") }));
    extra.push({ when: at("2027-01-11", "08:00"), id: "holiday 2027-02-14 b", at: at("2027-02-14", "15:00") });
    expect(await live("2027-01-11", 42, 4, extra)).toBeGreaterThan(90);
    expect(world.refused).toBe(0);
    expect(world.most).toBeLessThanOrEqual(10);
    // Chosen on January 11; none was handed over more than the two days ahead, from 7 PM.
    expect(Math.max(...world.handed.map((one) => one.due - one.at))).toBeLessThan(3 * DAY);
  }, 30_000);

  it("make room for one chosen that same morning, and the one that came out still goes at its time", async () => {
    await live("2027-02-08", 10, 7, [{ when: at("2027-02-14", "10:00"), id: "late", at: at("2027-02-14", "13:30") }, { when: at("2027-02-14", "10:05"), id: "later", at: at("2027-02-14", "15:00") }]);
    expect(world.refused).toBe(0);
    expect(world.most).toBeLessThanOrEqual(10);
  }, 30_000);

  it("hold with nine videos there too, one post at a time", async () => {
    await live("2027-02-10", 8, 9);
    expect(world.refused).toBe(0);
  }, 30_000);

  it("wait, rather than guess, while Buffer doesn't say how many it has", async () => {
    world.blind = true;
    world.rows.push(post("early", at("2027-02-14", "09:00")));
    vi.setSystemTime(Date.parse(at("2027-02-12", "19:00")));
    await sendDue("s");
    expect(world.rows[0].status).toBe("approved");
    expect(world.handed).toHaveLength(0);
  });

  describe("when something goes wrong", () => {
    const waiting = (id: string, due: string, networks = ["instagram", "facebook"]) => {
      world.rows.push({ ...post(id, due), networks, status: "sent", results: Object.fromEntries(networks.map((network) => [network, { id: `${id} ${network}`, state: "scheduled" }])) });
      for (const network of networks) world.there.push({ id: `${id} ${network}`, channelId: network, dueAt: due, status: "scheduled" });
    };
    const his = (count: number, channelId = "instagram") => { for (let i = 0; i < count; i++) world.there.push({ id: `his ${channelId} ${i}`, channelId, dueAt: at("2027-03-01", "09:00"), status: "scheduled", own: true }); };
    const row = (id: string) => world.rows.find((one) => one.id === id)!;

    it("waits while Buffer doesn't answer at all, also close to its time, and says so only once the time has passed", async () => {
      world.down = true;
      world.rows.push(post("a", at("2027-01-16", "09:00")));
      for (const [when, status] of [["2027-01-14 19:00", "approved"], ["2027-01-16 08:50", "approved"], ["2027-01-16 09:05", "failed"]]) {
        vi.setSystemTime(Date.parse(at(when.slice(0, 10), when.slice(11))));
        world.earlyFrom = 0;
        await sendDue("s");
        expect(row("a").status).toBe(status);
      }
    });
    it("fills in the network it's missing when only one let go of it to make room", async () => {
      vi.setSystemTime(Date.parse(at("2027-01-16", "10:45")));
      waiting("last", at("2027-01-17", "17:00"));
      his(9);
      his(9, "facebook");
      world.keeps = "last facebook";
      world.rows.push({ ...post("late", at("2027-01-16", "11:00")), networks: ["instagram"] });
      await sendDue("s");
      expect(row("late").status).toBe("sent");
      expect(row("last")).toMatchObject({ status: "approved", results: { facebook: { id: "last facebook" } } });
      expect(row("last").results.instagram).toBeUndefined();
      world.there = world.there.filter((one) => one.id !== "his instagram 0");
      await sendDue("s");
      expect(row("last").status).toBe("sent");
      expect(world.there.filter((one) => one.dueAt === at("2027-01-17", "17:00")).map((one) => one.channelId).sort()).toEqual(["facebook", "instagram"]);
    });
    it("leaves alone one he moved over there, before that was even read", async () => {
      vi.setSystemTime(Date.parse(at("2027-01-16", "10:45")));
      waiting("moved", at("2027-01-17", "17:00"), ["instagram"]);
      waiting("other", at("2027-01-17", "09:00"), ["instagram"]);
      world.there.find((one) => one.id === "moved instagram")!.dueAt = at("2027-01-17", "20:00");
      his(8);
      world.rows.push({ ...post("late", at("2027-01-16", "11:00")), networks: ["instagram"] });
      await sendDue("s");
      expect([row("late").status, row("moved").status, row("other").status]).toEqual(["sent", "sent", "approved"]);
    });
    it("puts back a post that Buffer refused for being full, and sends it once there's a place", async () => {
      vi.setSystemTime(Date.parse(at("2027-01-16", "10:45")));
      his(10);
      world.rows.push(post("late", at("2027-01-16", "11:00")));
      await sendDue("s");
      expect(row("late")).toMatchObject({ status: "approved", results: { facebook: { state: "scheduled" } } });
      vi.setSystemTime(Date.parse(at("2027-01-16", "10:50")));
      world.there.shift();
      await sendDue("s");
      expect(row("late").status).toBe("sent");
      expect(world.there.filter((one) => one.dueAt === at("2027-01-16", "11:00")).map((one) => one.channelId).sort()).toEqual(["facebook", "instagram"]);
    });
    it("lets the next video go while one keeps failing past its time", async () => {
      vi.setSystemTime(Date.parse(at("2027-01-15", "19:10")));
      world.videos = [friday("2027-01-15", { file: "a.mp4", tried: at("2027-01-15", "18:35"), caption: "" , approved: true }), friday("2027-01-22", { file: "b.mp4" })];
      world.videos[0].caption = "never";
      world.down = true;
      await handVideo("s");
      expect(world.videos.map((one) => one.error)).toEqual([undefined, "Buffer: answered 503"]);
      await handVideo("s");
      expect(await handVideo("s")).toEqual({ did: "nothing" });
    });
  });

  describe("the Friday videos, which wait on his site", () => {
    const fridays = ["2027-01-15", "2027-01-22", "2027-01-29", "2027-02-05", "2027-02-12"];
    const out = (day: string) => world.there.filter((one) => one.text === friday(day).caption && one.status === "sent");

    it("go in one a week, once the one before is out, and Buffer never holds more than eight, holiday weekends included", async () => {
      inBuffer("2027-01-08");
      world.videos = [friday("2027-01-08", { approved: undefined }), ...fridays.map((day) => friday(day))];
      const extra = ["2027-01-17", "2027-01-18", "2027-02-08", "2027-02-09", "2027-02-13", "2027-02-14", "2027-02-15"].map((day) => ({ when: at("2027-01-04", "08:00"), id: `holiday ${day}`, at: at(day, "11:00") }));
      let most = 0;
      await live("2027-01-04", 45, 0, extra, () => (most = Math.max(most, waitingVideos().length)));
      expect(most).toBe(1);
      for (const day of fridays) {
        expect(out(day)).toHaveLength(1);
        const handed = world.handed.find((one) => one.text === friday(day).caption)!;
        // Within the hour after the Friday before, 6 PM.
        expect(handed.at - Date.parse(at(plus(day, -7), "18:00"))).toBeGreaterThanOrEqual(0);
        expect(handed.at - Date.parse(at(plus(day, -7), "18:00"))).toBeLessThanOrEqual(HOUR);
      }
      expect(world.refused).toBe(0);
      expect(world.most).toBeLessThanOrEqual(8);
      expect(out("2027-01-15")[0]).toMatchObject({ assets: [{ video: { metadata: { thumbnailOffset: 5000 } } }], metadata: { instagram: { type: "reel", shouldShareToFeed: true, isAiGenerated: true } } });
      // From its own copy, the same file.
      const kept = world.videos[1] as { file: string; video: string };
      expect(world.files.get(kept.file)!.toString()).toBe("the file at https://buffer/2027-01-15");
      expect(kept.video).toBe(`https://site/${kept.file}`);
    }, 30_000);

    it("don't wait for one that Instagram refused, and only two hours for one that's late", async () => {
      inBuffer("2027-01-08");
      refuses.add(friday("2027-01-08").caption);
      stuck.add(friday("2027-01-15").caption);
      world.videos = [friday("2027-01-08", { approved: undefined }), ...fridays.slice(0, 3).map((day) => friday(day))];
      await live("2027-01-04", 27, 0);
      expect([out("2027-01-15"), out("2027-01-22"), out("2027-01-29")].map((list) => list.length)).toEqual([0, 1, 1]);
      const handed = (day: string) => world.handed.find((one) => one.text === friday(day).caption)!.at;
      expect(handed("2027-01-15") - Date.parse(at("2027-01-08", "18:00"))).toBeLessThan(HOUR);
      expect(handed("2027-01-22") - Date.parse(at("2027-01-15", "18:00"))).toBeGreaterThanOrEqual(2 * HOUR);
      expect(handed("2027-01-22") - Date.parse(at("2027-01-15", "18:00"))).toBeLessThan(3 * HOUR);
      // The one that's late isn't sent a second time.
      expect(world.handed.filter((one) => one.text === friday("2027-01-15").caption)).toHaveLength(1);
    }, 30_000);

    it("keep trying while Buffer doesn't answer, and one that's there already is never made twice", async () => {
      inBuffer("2027-01-15");
      world.videos = [friday("2027-01-15"), friday("2027-01-22")];
      await live("2027-01-07", 10, 0, [], () => (world.blind = Date.now() > Date.parse(at("2027-01-15", "18:00")) && Date.now() < Date.parse(at("2027-01-16", "13:00"))));
      expect(world.videos[0]).toMatchObject({ handed: { id: "b 2027-01-15" } });
      expect(world.handed.filter((one) => one.text.startsWith("The video of")).map((one) => one.text.slice(13, 23))).toEqual(["2027-01-22"]);
      expect(world.videos[1]).toMatchObject({ error: null });
    }, 30_000);

    it("keep their place even with ten others there, and their file goes only a month after they're out", async () => {
      vi.setSystemTime(Date.parse(at("2027-01-15", "17:45")));
      world.videos = [friday("2027-01-15", { file: "a.mp4" })];
      world.files.set("a.mp4", Buffer.from("x"));
      for (const [i, day] of ["2027-01-16", "2027-01-17"].entries()) {
        world.rows.push({ ...post(`p${i}`, at(day, "09:00")), status: "sent", results: { instagram: { id: `p${i}`, state: "scheduled" } } });
        world.there.push({ id: `p${i}`, channelId: "instagram", dueAt: at(day, "09:00"), status: "scheduled" });
      }
      for (let i = 0; i < 8; i++) world.there.push({ id: `his ${i}`, channelId: "instagram", dueAt: at("2027-03-01", "09:00"), status: "scheduled", own: true });
      expect(await handVideo("s")).toEqual({ day: "2027-01-15", did: "handed" });
      expect(world.rows.map((row) => row.status)).toEqual(["sent", "approved"]);
      expect(world.there.filter((one) => one.own)).toHaveLength(8);

      const shown = (state: string) => (world.planned = [{ at: at("2027-01-15", "18:00"), title: "t", networks: ["instagram"], results: { instagram: { state } } }]);
      shown("sent");
      await clearVideos("s", new Date(at("2027-02-10", "09:00")));
      expect(world.files.size).toBe(1);
      shown("error");
      await clearVideos("s", new Date(at("2027-02-20", "09:00")));
      expect(world.files.size).toBe(1);
      shown("sent");
      await clearVideos("s", new Date(at("2027-02-20", "09:00")));
      expect(world.files.size).toBe(0);
    });
  });
});
