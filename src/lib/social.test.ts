import { describe, expect, it } from "vitest";

import { type Card, type Earlier, finish, hasName, type Kind, type Lesson, type Material, openings, parseSocial, pickSources, type Plan, present, socialMessage, textFor, usableCards } from "@/lib/social";

const cards = (prefix: string, n = 7): Card[] => Array.from({ length: n }, (_, i) => ({ front: `o ${prefix} ${i}`, back: `${prefix} meaning ${i}`, example: i % 2 ? `Um exemplo ${i}.` : null }));
const lesson = (id: string, title: string): Lesson => ({ id, title, deck: `pt-lesson-${id}` });
const material: Material = {
  lessons: [lesson("cafezinho", "O Cafezinho — Coffee Time"), lesson("pix", "O Pix"), lesson("short", "Too few"), lesson("ar", "Regular -AR Verbs")],
  decks: new Map([
    ["pt-lesson-cafezinho", [...cards("café"), { front: "o produtor", back: "a producer", example: "O Brasil é o maior produtor de café do mundo." }, { front: "Como você gosta do seu café?", back: "How do you like your coffee?" }]],
    ["pt-lesson-pix", cards("pix")],
    ["pt-lesson-short", cards("x", 3)],
    ["pt-lesson-ar", [{ front: "falar", back: "to speak", example: "Eu falo português." }, { front: "estar", back: "to be", example: "Eu estou aqui." }]],
  ]),
  expressions: [
    { front: "bora", back: "let's go (short for 'embora')" },
    { front: "encher o saco", back: "to annoy someone" },
  ],
  names: ["Stephen"],
};
const at = new Date("2027-01-04T16:00:00Z");
const one = (kind: Kind, earlier: Earlier[] = [], from = material) => pickSources([{ at, kind }], from, earlier, () => 0.4)[0];

describe("usableCards", () => {
  it("keeps short whole words, and drops blanks, pairs, endings and long lines", () => {
    const kept = usableCards([
      { front: "o cafezinho", back: "a small coffee", example: "Vamos tomar um cafezinho?" },
      { front: "o pai / a mãe", back: "father / mother" },
      { front: "-inho", back: "little" },
      { front: "fazer → fez", back: "did" },
      { front: "Com licença, onde fica...?", back: "Excuse me, where is...?" },
      { front: "O que você faria se ganhasse na loteria?", back: "What would you do if you won the lottery?" },
    ]);
    expect(kept).toEqual([{ pt: "o cafezinho", en: "a small coffee", example: "Vamos tomar um cafezinho?" }]);
  });
});

describe("present", () => {
  it("makes a regular verb's table and leaves the others alone", () => {
    expect(present("morar")!.map(([, form]) => form)).toEqual(["moro", "mora", "moramos", "moram"]);
    expect(present("vender")!.map(([, form]) => form)).toEqual(["vendo", "vende", "vendemos", "vendem"]);
    expect(present("dividir")!.map(([, form]) => form)).toEqual(["divido", "divide", "dividimos", "dividem"]);
    for (const verb of ["estar", "fazer", "conhecer", "dirigir", "passear", "dormir", "proteger", "eu falo"]) expect(present(verb)).toBeNull();
  });
});

describe("pickSources", () => {
  it("makes each type from Trevor's own cards", () => {
    const words = one("words");
    expect(words.content.items).toHaveLength(5);
    for (const item of words.content.items) expect([...material.decks.values()].flat().some((c) => c.front === item.pt && c.back === item.en)).toBe(true);
    const quiz = one("quiz").content.quiz!;
    expect(new Set(quiz.options).size).toBe(3);
    expect(quiz.options).toContain(quiz.answer);
    expect(one("fill").content.quiz).toMatchObject({ ask: "Eu ___ português.", answer: "falo" });
    expect(one("verb").content).toMatchObject({ key: "verb:falar", forms: [["eu", "falo"], ["você, ele, ela", "fala"], ["nós", "falamos"], ["vocês, eles, elas", "falam"]] });
    expect(one("culture").content.items[0].example).toBe("O Brasil é o maior produtor de café do mundo.");
    expect(one("question").content.items[0].pt).toBe("Como você gosta do seu café?");
    expect(one("expression").content.items).toEqual([{ pt: "bora", en: "let's go" }]);
  });

  it("takes what was used longest ago, and no lesson twice in a batch while there are others", () => {
    const used = (key: string): Earlier => ({ kind: "words", post_at: "2026-12-01T16:00:00Z", content: { key, items: [] } });
    expect(one("words", [used("words:pix")]).content.lesson).toEqual({ id: "cafezinho", title: "O Cafezinho" });
    expect(one("words", [used("words:cafezinho"), used("words:pix")]).content.lesson.id).toBe("pix");
    const [first, second] = pickSources([{ at, kind: "words" }, { at, kind: "quiz" }], material, []);
    expect(first.content.lesson.id).not.toBe(second.content.lesson.id);
  });

  it("reviews the week before it, or gives its place to a word list when there's too little", () => {
    const post = (i: number): Earlier => ({ kind: "quiz", post_at: new Date(at.getTime() - (i + 1) * 86_400_000).toISOString(), content: { key: `quiz:${i}`, items: [{ pt: `o dia ${i}`, en: `day ${i}`, example: "x" }] } });
    const review = one("review", Array.from({ length: 9 }, (_, i) => post(i)));
    expect(review.kind).toBe("review");
    expect(review.content.items).toHaveLength(6);
    expect(review.content.items[0]).toEqual({ pt: "o dia 0", en: "day 0" });
    expect(one("review").kind).toBe("words");
  });

  it("never uses a card with a student's name", () => {
    expect(hasName("O Stephen gosta de café.", ["Stephen"])).toBe(true);
    expect(hasName("Eu tenho tempo.", ["Tim"])).toBe(false);
    const from = { ...material, decks: new Map(material.decks).set("pt-lesson-ar", [{ front: "falar", back: "to speak", example: "O Stephen fala português." }]) };
    // No sentence left to complete, so a word list takes its place.
    expect(one("fill", [], from).kind).toBe("words");
  });
});

describe("the AI's part", () => {
  it("sends only the lesson and its words", () => {
    expect(socialMessage([one("fill")])).toBe(
      'Post 1, a quiz: complete the sentence, from the lesson "Regular -AR Verbs":\n- falar = to speak (Eu falo português.)\nIt asks: Eu ___ português. Options: ' + one("fill").content.quiz!.options.join(" / ") + ". Answer: falo",
    );
  });

  it("reads the array, cleans the tags and leaves a gap for an incomplete post", () => {
    const reply = `Here: [{"hook":"5 words","caption":"Say  this.","tags":["#Learn Portuguese","português"],"example":"Não.","example_en":""},{"hook":"x"},{"hook":"Bora?","caption":"Go.","tags":[],"example":"Bora ao cinema?","example_en":"Shall we go to the movies?"},{"hook":"Bora?","caption":"Go.","tags":[]}]`;
    expect(parseSocial(reply, [{ kind: "words" }, { kind: "quiz" }, { kind: "expression" }, { kind: "expression" }])).toEqual([
      { hook: "5 words", caption: "Say this.", tags: ["learnportuguese", "português"] },
      null,
      { hook: "Bora?", caption: "Go.", tags: [], example: "Bora ao cinema?", exampleEn: "Shall we go to the movies?" },
      null,
    ]);
    expect(parseSocial("Sorry, no.", [{ kind: "words" }])).toEqual([null]);
  });

  it("puts the AI's words around the card, never over it", () => {
    const done = finish(one("culture"), { hook: "Coffee", caption: "", tags: [], exampleEn: "Brazil grows the most coffee." });
    expect(done.hook).toBe("Coffee");
    expect(done.items[0]).toEqual({ pt: "o produtor", en: "a producer", example: "O Brasil é o maior produtor de café do mundo.", exampleEn: "Brazil grows the most coffee." });
  });
});

describe("openings", () => {
  const day = (...times: string[]) => times.map((time) => ({ time, kind: "words" as const }));
  const plan: Plan = [day("09:00", "13:00", "17:00"), day("09:00", "17:00"), [], [], [], day("17:00", "09:00"), []];
  const iso = (list: { at: Date }[]) => list.map((o) => o.at.toISOString());

  it("follows the plan at Denver's clock, across the time change", () => {
    const now = new Date("2027-03-12T18:00:00Z"); // Friday 11 AM in Denver; the clocks change on Sunday.
    expect(iso(openings(now, plan, [], 5))).toEqual(["2027-03-13T00:00:00.000Z", "2027-03-14T15:00:00.000Z", "2027-03-14T19:00:00.000Z", "2027-03-14T23:00:00.000Z", "2027-03-15T15:00:00.000Z"]);
  });
  it("skips openings that have a post, moved ones included", () => {
    const now = new Date("2027-03-14T06:00:00Z");
    const taken = [new Date("2027-03-14T19:00:00Z"), new Date("2027-03-15T20:00:00Z")]; // Sunday's 1 PM, and Monday at 2 PM
    expect(iso(openings(now, plan, taken, 3))).toEqual(["2027-03-14T15:00:00.000Z", "2027-03-14T23:00:00.000Z", "2027-03-15T23:00:00.000Z"]);
  });
});

describe("textFor", () => {
  const post = { caption: "Say this.", tags: ["portuguese"], lesson: { id: "pix", title: "O Pix" } };
  it("puts the lesson's link only where it can be tapped", () => {
    expect(textFor("facebook", post)).toBe("Say this.\n\nFull lesson, O Pix: https://englishandportuguesewithtrevor.com/lessons/a/pix/\n\n#portuguese");
    expect(textFor("instagram", post)).toBe("Say this.\n\nFull lesson: O Pix, at englishandportuguesewithtrevor.com\n\n#portuguese");
    expect(textFor("tiktok", { ...post, lesson: { id: "", title: "Expressões" } })).toContain("More Portuguese at englishandportuguesewithtrevor.com");
  });
});
