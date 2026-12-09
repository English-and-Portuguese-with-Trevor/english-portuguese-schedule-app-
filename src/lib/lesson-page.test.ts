import { describe, expect, it } from "vitest";

import { LESSON_EXAMPLE, LESSON_FORMATS, LESSON_LEVELS, LESSON_PAGE_MAX, lessonpageMessage, lessonpagePrompt, parseLessonPage } from "@/lib/lesson-page";

const want = { language: "Portuguese", level: "beginner", format: "mini" } as const;

describe("lesson pages", () => {
  it("has five levels and formats whose parts fill 30 minutes in order", () => {
    expect(LESSON_LEVELS.map((l) => l.id)).toEqual(["beginner", "upper-beginner", "lower-intermediate", "upper-intermediate", "lower-advanced"]);
    for (const f of LESSON_FORMATS) {
      expect(f.parts[0][1]).toBe(0);
      expect(f.parts.at(-1)![2]).toBe(30);
      for (let i = 1; i < f.parts.length; i++) expect(f.parts[i][1]).toBe(f.parts[i - 1][2]);
    }
  });

  it("tells the model the language, the level's rule, the format's parts and the example", () => {
    const pt = lessonpagePrompt("Portuguese", "upper-beginner", "conversation");
    expect(pt).toContain("Brazilian Portuguese");
    expect(pt).toContain("The support language is English.");
    expect(pt).toContain("A short dialogue (6 to 8 lines)");
    expect(pt).toContain("2. dialogue (4–9 min)");
    expect(pt).toContain("Básico");
    expect(pt).toContain("Oração da refeição");
    // Trevor, 2026-12-08: only what the student has covered, never the site's catalog.
    expect(pt).toContain("Stay inside what the student has covered");
    expect(pt).toContain("never teach from those lists");
    const en = lessonpagePrompt("English", "lower-advanced", "mini");
    expect(en).toContain("American English");
    expect(en).toContain("The support language is Portuguese.");
    // The mini-lesson's "model" part becomes the level's model text.
    expect(en).toContain("1. text (0–5 min)");
    expect(en).toContain("Lower advanced");
  });

  it("sends the focus first and says when nothing is on file", () => {
    expect(lessonpageMessage(" ir + places ", "Learning: Portuguese.")).toBe("Focus: ir + places\n\nAbout the student:\nLearning: Portuguese.");
    expect(lessonpageMessage(undefined, "")).toContain("Nothing on file yet");
  });

  it("reads the reply's JSON, around stray text, and sets language, level and format from the request", () => {
    const reply = "Here it is:\n```json\n" + JSON.stringify({ ...LESSON_EXAMPLE, page: { ...LESSON_EXAMPLE.page, level: "lower-advanced", language: "English" } }) + "\n```";
    const out = parseLessonPage(reply, want)!;
    expect(out.topic).toBe("Oração da refeição");
    expect(out.goal).toMatch(/grace/);
    expect(out.page.level).toBe("beginner");
    expect(out.page.language).toBe("Portuguese");
    expect(out.page.support).toBe("English");
    expect((out.page as unknown as { sections: unknown[] }).sections.length).toBe(8);
  });

  it("refuses a reply with no page, no sections, broken JSON or too much weight", () => {
    expect(parseLessonPage("Sorry, I can't.", want)).toBeNull();
    expect(parseLessonPage('{"topic": "x", "page": {"sections": []}}', want)).toBeNull();
    expect(parseLessonPage('{"topic": "x", "page": {"sections": [{"type": "fill"', want)).toBeNull();
    expect(parseLessonPage('{"topic": "x", "page": [1]}', want)).toBeNull();
    const heavy = { topic: "x", page: { sections: [{ type: "text", paragraphs: ["a".repeat(LESSON_PAGE_MAX)] }] } };
    expect(parseLessonPage(JSON.stringify(heavy), want)).toBeNull();
  });

  it("falls back to the page title for a missing topic", () => {
    const out = parseLessonPage(JSON.stringify({ page: { title: "Vou pro cinema", sections: [{ type: "notes", notes: [] }] } }), want)!;
    expect(out.topic).toBe("Vou pro cinema");
    expect(out.goal).toBe("");
  });
});
