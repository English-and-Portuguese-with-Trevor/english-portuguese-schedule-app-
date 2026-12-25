import { z } from "zod";

import { checkAdmin } from "@/lib/auth/require-admin";
import { NETWORKS } from "@/lib/social";
import { connections, draftPosts } from "@/lib/social-jobs";
import { createClient } from "@/lib/supabase/server";

// The post maker (landing repo, englishandportuguesewithtrevor.com/posts/)
// calls this for what the page can't do itself: writing drafts (the AI key)
// and asking Buffer which accounts are connected. Trevor only, the same check as /api/admin. Nothing is posted
// from here: only pg_cron's run sends, and only posts he approved.
const SITE_ORIGIN = "https://englishandportuguesewithtrevor.com";

// A week's drafts are two or three AI calls side by side, each under a minute.
export const maxDuration = 180;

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
    return json(await connections(NETWORKS));
  } catch (error) {
    console.error("[api/social] failed:", error);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
