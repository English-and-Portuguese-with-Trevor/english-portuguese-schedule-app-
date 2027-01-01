import { z } from "zod";

import { checkAdmin } from "@/lib/auth/require-admin";
import { NETWORKS } from "@/lib/social";
import { changePost, connections, draftPosts, type Change } from "@/lib/social-jobs";
import { createClient } from "@/lib/supabase/server";

// The post maker (landing repo, englishandportuguesewithtrevor.com/posts/)
// calls this for what the page can't do itself: writing drafts (the AI key)
// asking Buffer which accounts are connected, and changing a post that waits in Buffer. Trevor only, the same check as /api/admin. Nothing is posted
// from here: only pg_cron's run sends, and only posts he approved.
const SITE_ORIGIN = "https://englishandportuguesewithtrevor.com";

// A week's drafts are eight or nine AI calls side by side, then the review's.
export const maxDuration = 300;

const CORS = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
};

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("draft") }),
  z.object({ action: z.literal("connections") }),
  z.object({
    action: z.literal("change"),
    id: z.uuid(),
    change: z
      .object({
        content: z.record(z.string(), z.unknown()),
        caption: z.string().min(1).max(1500),
        tags: z.array(z.string().max(60)).max(30),
        post_at: z.iso.datetime({ offset: true }).nullable(),
        networks: z.array(z.enum(NETWORKS)),
        ending_auto: z.string().max(40).nullable(),
        ai_label: z.boolean(),
        status: z.enum(["approved", "banked", "draft", "holiday"]),
      })
      .partial()
      .strict(),
  }),
]);

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== SITE_ORIGIN) return json({ error: "Wrong origin." }, 403);
  const admin = await checkAdmin(await createClient());
  if (!admin.ok) return json({ error: admin.error }, admin.status);
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Bad request." }, 400);
  try {
    if (parsed.data.action === "draft") return json(await draftPosts(admin.adminId));
    if (parsed.data.action === "change") return json({ post: await changePost(parsed.data.id, parsed.data.change as Change) });
    return json(await connections(NETWORKS));
  } catch (error) {
    console.error("[api/social] failed:", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
