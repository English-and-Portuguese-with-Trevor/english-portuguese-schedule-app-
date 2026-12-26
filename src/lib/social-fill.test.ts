import { describe, expect, it } from "vitest";

import { fillTimes, type Waiting } from "@/lib/social-fill";
import type { Kind, Plan } from "@/lib/social";

const slot = (time: string, kind: Kind = "words") => ({ time, kind });
const plan = Array.from({ length: 7 }, () => [slot("09:00"), slot("17:00", "quiz")]) as Plan;
const now = new Date("2026-12-27T00:05:00Z"); // Saturday, 5:05 PM in Denver
let n = 0;
const banked = (over: Partial<Waiting> = {}): Waiting => ({ id: `b${++n}`, kind: "words", status: "banked", post_at: null, created_at: `2026-12-25T00:00:${String(n).padStart(2, "0")}Z`, starred_at: null, networks: ["instagram"], ...over });
const at = (day: number, hour: string) => `2026-12-${day}T${hour}:00:00.000Z`;
const held = (post_at: string, status = "approved") => banked({ status, post_at });
// Two weeks are full but for Wednesday.
const later = Array.from({ length: 10 }, (_, i) => i + 5).flatMap((d) => [16, 24].map((h) => new Date(Date.UTC(2026, 11, 26 + d, h)).toISOString()));
const full = [...later, at(27, "16"), at(28, "00"), at(28, "16"), at(29, "00"), at(29, "16"), at(30, "00")].map((t) => held(t));
const times = (posts: Waiting[]) => fillTimes(plan, posts, [], now).fills.map((f) => [f.id, f.at.toISOString()]);

describe("filling the next days from the bank", () => {
  it("fills up to two weeks ahead, one of the opening's own type first, and no further", () => {
    const [a, b, c] = [banked(), banked(), banked({ kind: "quiz" })];
    expect(times([...full, a, b, c])).toEqual([[a.id, at(30, "16")], [c.id, "2026-12-31T00:00:00.000Z"]]);
    expect(fillTimes(plan, [...full, a, b, c], [], now).open).toBe(0);
  });
  it("puts starred ones first, in the order he starred them", () => {
    const [a, b, c] = [banked(), banked({ starred_at: "2026-12-26T02:00:00Z" }), banked({ starred_at: "2026-12-26T01:00:00Z" })];
    expect(times([...full, a, b, c]).map(([id]) => id)).toEqual([c.id, b.id]);
  });
  it("says how many times are still open when the bank runs short, and never touches a held one", () => {
    const a = banked();
    expect(fillTimes(plan, [...full.slice(0, -2), held(at(29, "16"), "failed"), a], [], now)).toEqual({ fills: [{ id: a.id, at: new Date(at(30, "00")) }], open: 2 });
    expect(fillTimes(plan, full, [], now)).toEqual({ fills: [], open: 2 });
  });
  it("lets the Friday video stand in for that evening's post", () => {
    const party = { at: "2027-01-02T01:00:00.000Z", title: "Duda's party", networks: ["instagram"] };
    const friday = held("2027-01-02T00:00:00.000Z");
    const open = full.filter((p) => p.post_at !== friday.post_at);
    const list = [banked(), banked(), banked()];
    expect(times([...open, ...list]).at(-1)![1]).toBe(friday.post_at);
    expect(fillTimes(plan, [...open, ...list], [party], now).fills.map((f) => f.at.toISOString())).toEqual([at(30, "16"), "2026-12-31T00:00:00.000Z"]);
  });
  it("keeps a pending Friday video's evening open until two days before, or until it's in Buffer", () => {
    const pending = [{ day: "2027-01-08", title: "Que gato!" }];
    const evening = "2027-01-09T00:00:00.000Z";
    const open = full.filter((p) => p.post_at !== evening);
    const list = [banked(), banked(), banked()];
    const filled = (when: Date, planned: Parameters<typeof fillTimes>[2] = []) => fillTimes(plan, [...open, ...list], planned, when, pending).fills.map((f) => f.at.toISOString());
    expect(times([...open, ...list]).map(([, t]) => t)).toContain(evening);
    expect(filled(now)).not.toContain(evening);
    expect(filled(new Date("2027-01-06T00:05:00Z"))).not.toContain(evening);
    expect(filled(new Date("2027-01-07T00:05:00Z"))).toContain(evening);
    const finished = [{ ...pending[0], video: "https://x.test/v" }];
    expect(fillTimes(plan, [...open, ...list], [], new Date("2027-01-07T00:05:00Z"), finished).fills.map((f) => f.at.toISOString())).not.toContain(evening);
    expect(filled(now, [{ at: "2027-01-09T01:00:00.000Z", title: "Que gato!", networks: ["instagram"] }])).not.toContain(evening);
  });
  it("leaves drafts alone, one with every network off, and the review while others wait", () => {
    const review = banked({ kind: "review" });
    const before = banked({ status: "draft", created_at: "2026-12-24T00:00:00Z" });
    expect(times([...full, before, banked({ networks: [] }), review])).toEqual([]);
    // The next week's drafts are no reason to wait.
    expect(times([...full, banked({ status: "draft" }), review]).map(([id]) => id)).toEqual([review.id]);
    expect(times([...full, review]).map(([id]) => id)).toEqual([review.id]);
  });
});
