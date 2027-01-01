import { hasBearer } from "@/lib/bearer";
import { draftHolidays, draftPosts, fillBank, readResults, sendDue } from "@/lib/social-jobs";
import { clearVideos, handVideo } from "@/lib/social-videos";

// pg_cron (private.request_social_run) calls this with "Authorization: Bearer
// <CRON_SECRET>" when there's something to do: send the approved posts that
// are due, read back how the sent ones are doing, fill the next days from the
// bank once the day is done, keep and hand over the Friday videos, or write new
// drafts, the week's or a holiday's.
export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!hasBearer(request, secret)) return new Response("Unauthorized", { status: 401 });
  const { task } = (await request.json().catch(() => ({}))) as { task?: string };
  try {
    if (task === "send") return Response.json(await sendDue(secret));
    if (task === "fill") return Response.json(await fillBank(secret));
    if (task === "read") {
      const read = await readResults();
      await clearVideos(secret).catch((error) => console.error("[social] old videos weren't cleared:", error));
      return Response.json(read);
    }
    if (task === "videos") return Response.json(await handVideo(secret));
    if (task === "draft") return Response.json(await draftPosts());
    if (task === "holidays") return Response.json(await draftHolidays());
    return Response.json({ error: "Unknown task." }, { status: 400 });
  } catch (error) {
    console.error(`[social] ${task} failed:`, error);
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
