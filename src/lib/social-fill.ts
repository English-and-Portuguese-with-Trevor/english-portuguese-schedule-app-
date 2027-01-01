import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

import { upcoming } from "@/lib/holidays";
import { type Kind, openings, type Plan, TIME_ZONE } from "@/lib/social";

/**
 * The bank fills the calendar by itself (Trevor, 2026-12-26: "bank posts will
 * fill automatically after all posts have been completed for the day"): which
 * approved posts take which of the plan's open times, up to two weeks
 * ahead (his ask the same day, once Buffer always has the next day's). The same picks as the button on his page (`soon` and `fromBank`
 * in the landing repo's src/posts/posts.js): starred ones first, in the order
 * he starred them, then one of the opening's own type, else the oldest. The
 * week's review waits while the week's others do, since it looks back at them.
 */
const DAYS_AHEAD = 14;
export type Waiting = { id: string; kind: string; status: string; post_at: string | null; created_at: string; starred_at: string | null; networks: string[]; /** The holiday it was made for (holidays.ts), and the day of that one it's meant to go out. */ holiday?: string | null; for_day?: string | null };

const dayOf = (at: Date) => formatInTimeZone(at, TIME_ZONE, "yyyy-MM-dd");
const HOLDS_TIME = ["approved", "sending", "sent", "failed"];

/** What he scheduled in Buffer himself, like the Friday video (`social_settings.planned`). */
export type Planned = { at: string; title: string; networks: string[]; /** How it went on each. */ results?: Record<string, { state: string; link?: string; error?: string }> };

/**
 * The times of the plan that those take (Trevor, 2026-12-26: "the weekly Friday
 * videos should count as a post"): the nearest one of their day, so a 6 PM
 * video stands in for the 5 PM post.
 */
export function plannedTimes(plan: Plan, planned: Planned[]): Date[] {
  return planned.flatMap(({ at }) => {
    const time = new Date(at);
    const day = dayOf(time);
    const slots = (plan[Number(formatInTimeZone(time, TIME_ZONE, "i")) % 7] ?? []).map((slot) => fromZonedTime(`${day}T${slot.time}:00`, TIME_ZONE));
    const far = (slot: Date) => Math.abs(slot.getTime() - time.getTime());
    return slots.length ? [slots.reduce((a, b) => (far(b) < far(a) ? b : a))] : [];
  });
}

/** A Friday video that isn't in Buffer yet (`social_settings.videos`): nothing of it is scheduled until Trevor has the final one (`video`) and approves its caption. */
export type Pending = { day: string; title: string; video?: string };

/**
 * The last time of a pending video's day, kept open for it until two days
 * before; then the bank may take it, unless the video is finished. Once the video is in Buffer, `planned` has
 * it instead (alsoHeld in the landing repo's posts.js).
 */
export function pendingTimes(plan: Plan, pending: Pending[], planned: Planned[], now: Date): Date[] {
  return pending.flatMap(({ day, video }) => {
    const noon = fromZonedTime(`${day}T12:00:00`, TIME_ZONE);
    if ((!video && dayOf(addDays(now, 2)) >= day) || planned.some(({ at }) => dayOf(new Date(at)) === day)) return [];
    const last = (plan[Number(formatInTimeZone(noon, TIME_ZONE, "i")) % 7] ?? []).map((slot) => slot.time).sort().at(-1);
    return last ? [fromZonedTime(`${day}T${last}:00`, TIME_ZONE)] : [];
  });
}

/**
 * A time kept open for a holiday's post, on the day before it and on the day
 * (Trevor, 2027-01-01), so the bank doesn't fill those days before he has
 * chosen: the day's first open time, until two days before, when Buffer gets
 * that day's posts. Not once he has chosen one for the day, or skips the
 * holiday. The same rule as holidayHolds in the landing repo's posts.js.
 */
export function holidayTimes(plan: Plan, taken: Date[], posts: Waiting[], skipped: string[], now: Date): Date[] {
  const from = dayOf(addDays(now, 2));
  const held: Date[] = [];
  for (const { key, before, day } of upcoming(now, DAYS_AHEAD + 2)) {
    if (skipped.includes(key)) continue;
    for (const on of [before, day]) {
      if (on <= from || posts.some((p) => p.holiday === key && p.for_day === on && HOLDS_TIME.includes(p.status))) continue;
      const first = openings(now, plan, [...taken, ...held], 200).find(({ at }) => dayOf(at) === on);
      if (first) held.push(first.at);
    }
  }
  return held;
}

export function fillTimes(plan: Plan, posts: Waiting[], planned: Planned[], now = new Date(), pending: Pending[] = [], skipped: string[] = []): { fills: { id: string; at: Date }[]; open: number } {
  const banked = posts.filter((p) => p.status === "banked" && p.networks.length).sort((a, b) => a.created_at.localeCompare(b.created_at));
  // Drafts written after it are the next week's, which it doesn't look back at.
  const early = (p: Waiting) => posts.some((other) => (other.status === "draft" || (other.status === "banked" && !other.networks.length)) && other.created_at < p.created_at);
  const list = banked.filter((p) => p.kind !== "review" || p.starred_at || !early(p));
  const taken = posts.filter((p) => HOLDS_TIME.includes(p.status) && p.post_at).map((p) => new Date(p.post_at!)).concat(plannedTimes(plan, planned), pendingTimes(plan, pending, planned, now));
  taken.push(...holidayTimes(plan, taken, posts, skipped, now));
  const last = dayOf(new Date(now.getTime() + DAYS_AHEAD * 86_400_000));
  const free = openings(now, plan, taken, Math.max(80, list.length));
  const soon = (slot: { at: Date }) => dayOf(slot.at) <= last;

  const stars = list.filter((p) => p.starred_at).sort((a, b) => a.starred_at!.localeCompare(b.starred_at!));
  const reviews = list.filter((p) => p.kind === "review" && !p.starred_at);
  const rest = list.filter((p) => p.kind !== "review" && !p.starred_at);
  const take = (kind: Kind, i: number, count: number) => {
    if (stars.length) return stars.shift()!;
    const pool = i < count - reviews.length && rest.length ? rest : reviews.length ? reviews : rest;
    return pool.splice(Math.max(0, pool.findIndex((p) => p.kind === kind)), 1)[0];
  };
  const slots = free.slice(0, list.length);
  const fills = slots.map(({ at, kind }, i) => ({ id: take(kind, i, slots.length).id, at })).filter(soon);
  return { fills, open: free.filter(soon).length - fills.length };
}
