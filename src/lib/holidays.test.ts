import { describe, expect, it } from "vitest";

import { easter, HOLIDAYS, upcoming } from "@/lib/holidays";

const on = (id: string, year: number) => HOLIDAYS.find((h) => h.id === id)!.on(year);

describe("the holiday calendar", () => {
  it("has 2027 as both governments publish it", () => {
    const days = Object.fromEntries(HOLIDAYS.map((h) => [h.id, h.on(2027)]));
    // Portaria MGI 10.334/2026, and the optional days it lists.
    expect(days).toMatchObject({ "new-year": "2027-01-01", carnaval: "2027-02-09", "good-friday": "2027-03-26", tiradentes: "2027-04-21", "may-day": "2027-05-01", "corpus-christi": "2027-05-27", independencia: "2027-09-07", aparecida: "2027-10-12", finados: "2027-11-02", republica: "2027-11-15", "consciencia-negra": "2027-11-20", christmas: "2027-12-25" });
    // 5 U.S.C. 6103.
    expect(days).toMatchObject({ mlk: "2027-01-18", presidents: "2027-02-15", memorial: "2027-05-31", juneteenth: "2027-06-19", "july-4": "2027-07-04", "labor-us": "2027-09-06", columbus: "2027-10-11", veterans: "2027-11-11", thanksgiving: "2027-11-25" });
    expect(days).toMatchObject({ mothers: "2027-05-09", "fathers-us": "2027-06-20", pais: "2027-08-08", easter: "2027-03-28" });
  });
  it("moves the ones that move, every year", () => {
    expect([2028, 2029, 2030, 2038].map(easter)).toEqual(["2028-04-16", "2029-04-01", "2030-04-21", "2038-04-25"]);
    expect([on("carnaval", 2028), on("carnaval", 2030)]).toEqual(["2028-02-29", "2030-03-05"]);
    expect([on("memorial", 2028), on("thanksgiving", 2028), on("mlk", 2029)]).toEqual(["2028-05-29", "2028-11-23", "2029-01-15"]);
  });
  it("lists what's ahead in Denver, soonest first, into the next year, with the day before", () => {
    const list = upcoming(new Date("2027-12-26T03:00:00Z"), 30); // Christmas, 8 PM in Denver
    expect(list.map(({ key, before, day }) => [key, before, day])).toEqual([["christmas-2027", "2027-12-24", "2027-12-25"], ["new-year-2028", "2027-12-31", "2028-01-01"], ["mlk-2028", "2028-01-16", "2028-01-17"]]);
    expect(new Set(upcoming(new Date("2027-01-02T00:00:00Z"), 400).map((h) => h.key)).size).toBeGreaterThan(29);
  });
  it("has one id and real facts for each", () => {
    expect(new Set(HOLIDAYS.map((h) => h.id)).size).toBe(HOLIDAYS.length);
    for (const h of HOLIDAYS) expect(h.facts.length).toBeGreaterThan(300);
  });
});
