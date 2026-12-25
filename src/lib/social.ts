import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/**
 * The post maker (Trevor, 2026-12-25; CLAUDE.md, "Post maker"): the types of
 * post, what each holds, which lesson it comes from, what the AI is told, when
 * it goes out. Everything here is pure so it can be tested; social-jobs.ts
 * does the work.
 *
 * The Portuguese being taught is always Trevor's own flashcards, copied as it
 * is (the verb tables are made from the verb by rule). The AI writes the cover
 * line and the caption around it, English translations of the examples, and
 * an example for an expression that has none. Trevor reads it all before it
 * goes out.
 */

// YouTube joins with the video pipeline: it takes nothing but video.
export const NETWORKS = ["instagram", "tiktok", "facebook"] as const;
export type Network = (typeof NETWORKS)[number];

/** The post types, and what each is called in the AI's list. */
export const KINDS = {
  words: "a word list",
  quiz: "a quiz: how do you say it",
  fill: "a quiz: complete the sentence",
  verb: "a verb table",
  expression: "an expression",
  culture: "a fact about Brazil",
  question: "a question for followers to answer",
  review: "a review of the week's words",
} as const;
export type Kind = keyof typeof KINDS;

export const SITE = "englishandportuguesewithtrevor.com";
export const TIME_ZONE = "America/Denver";
/** The most posts one AI call writes; a week is two calls side by side. */
export const BATCH = 8;

export type Card = { front: string; back: string; example?: string | null };
export type Lesson = { id: string; title: string; deck?: string };
export type Item = { pt: string; en: string; example?: string; exampleEn?: string };
export type Content = {
  lesson: { id: string; title: string };
  /** What the post is about, so the same thing isn't picked again soon. */
  key: string;
  /** The cover line. */
  hook: string;
  items: Item[];
  /** quiz and fill: the line asked, the answers offered and the right one. */
  quiz?: { ask: string; options: string[]; answer: string };
  /** verb: who, and the form they take. */
  forms?: [string, string][];
};
export type Source = { kind: Kind; content: Omit<Content, "hook"> };
export type Written = { hook: string; caption: string; tags: string[]; example?: string; exampleEn?: string };

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

/** "O Cafezinho — Coffee Time" -> "O Cafezinho". */
export const shortTitle = (title: string) => title.split(" — ")[0].trim();

/** Cards that read well big on a phone: short, whole, one word or phrase and its meaning. */
export function usableCards(cards: Card[]): Item[] {
  return cards
    .filter((c) => c.front && c.back)
    .map((c) => ({ pt: clean(c.front), en: clean(c.back), ...(c.example ? { example: clean(c.example) } : {}) }))
    .filter((c) => c.pt.length <= 28 && c.en.length <= 44 && !/[_→/()]|^-|\.\.\.|…/.test(c.pt) && !/[→_]/.test(c.en))
    .map((c) => (c.example && (c.example.length > 70 || /[→_\n]/.test(c.example)) ? { pt: c.pt, en: c.en } : c));
}

/** The three lessons on regular verbs in the present. */
const VERB_LESSONS = ["ar", "er", "ir"];
/** Verbs whose present isn't regular, should one land in those lessons. */
const IRREGULAR = /(ear|cer|ger|gir|guir|uir|air)$|^(estar|dar|odiar|ler|ver|ter|crer|ser|poder|querer|perder|saber|caber|valer|trazer|fazer|dizer|haver|doer|ir|vir|rir|sorrir|pedir|medir|ouvir|dormir|cobrir|tossir|subir|sumir|fugir|servir|vestir|sentir|mentir|preferir|repetir|seguir|sair|cair|abolir)$/;

/** The present of a regular verb, or null for any other. */
export function present(verb: string): [string, string][] | null {
  const ending = { ar: ["o", "a", "amos", "am"], er: ["o", "e", "emos", "em"], ir: ["o", "e", "imos", "em"] }[verb.slice(-2)];
  if (!ending || !/^\p{Ll}{4,}$/u.test(verb) || IRREGULAR.test(verb)) return null;
  const stem = verb.slice(0, -2);
  const [eu, voce, nos, voces] = ending.map((e) => stem + e);
  return [
    ["eu", eu],
    ["você, ele, ela", voce],
    ["nós", nos],
    ["vocês, eles, elas", voces],
  ];
}

/** The lessons about life in Brazil, and what makes one of their examples a fact worth a post of its own. */
const CULTURE_LESSONS = ["cafezinho", "arroz-e-feijao", "brigadeiro", "carnaval", "churrasco", "cpf", "decimo-terceiro", "feriados-nacionais", "festa-junina", "fusos-horarios", "futebol", "natal", "regioes-do-brasil", "sus"];
const ABOUT_BRAZIL = /Bras[ií]l|Carnaval|São João|Santo Antônio|Nossa Senhora|feijão|pamonha|brigadeiro|churrasco|rabanada|SUS|CPF|Fernando de Noronha/;
const PERSONAL = /^(Eu|Nós|Vamos|Vou|Você|Ele|Ela)\b|[?→!]|\b(hoje|ontem|amanhã|agora|meu|minha|nosso|nossa)\b/;

/** The lessons' questions that make a good one to ask followers. */
const QUESTIONS = new Set([
  "Com quem você almoça?",
  "Como você gosta do seu café?",
  "Quantos irmãos você tem?",
  "O que você vai fazer no feriado?",
  "Para que time você torce?",
  "Onde você gostaria de morar?",
  "O que você gostaria de comer?",
  "O que você gosta de fazer?",
  "Onde você gosta de comer?",
  "O que você vai fazer amanhã?",
  "Você sabe nadar?",
  "O que você faz no sábado?",
  "Você já foi ao Brasil?",
  "Como você vai para o trabalho?",
  "Como é a sua casa?",
  "Você sabe cozinhar?",
  "Onde você gostaria de visitar?",
  "O que você faria se ganhasse na loteria?",
  "Onde você moraria se pudesse?",
  "O que tem na sua geladeira?",
  "Onde você trabalha?",
  "Você joga basquete?",
]);

/** The public decks the expressions come from: Common Expressions (Portuguese), and Idioms & Slang. */
export const EXPRESSION_DECKS = ["37c73a6f-2273-4608-8bf1-d70963377d0c", "c3d5e38b-5d8a-416b-ac6a-eab10d3f1450"];
/** Fine in class, not on a public page; and ones that are half a sentence. */
const NOT_POSTED = /encher o saco|que saco|pé na jaca|gato \/|barraco|treta|^mó$|^top$|\.\.\.|…/i;

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const WORDS = 5;
const REVIEW = 6;

/** A noun, a verb, a whole sentence or something else, so a quiz offers three of a kind and a list keeps to words. */
const shape = ({ pt }: Item) => (/[.?!]$/.test(pt) ? "sentence" : /^(o|a|os|as|um|uma) /.test(pt) ? "noun" : /^\p{Ll}+[aei]r$/u.test(pt) ? "verb" : "other");

export type Material = { lessons: Lesson[]; decks: Map<string, Card[]>; expressions: Card[]; names: string[] };
type Candidate = { lesson: Content["lesson"]; key: string; make: (random: () => number) => Omit<Content, "hook" | "lesson" | "key"> };

/** True when a line holds one of these names (students' first names never go in a post). */
export function hasName(line: string | null | undefined, names: string[]) {
  const words = new Set((line ?? "").toLowerCase().match(/\p{L}+/gu));
  return names.some((name) => words.has(name.toLowerCase()));
}

function quizFrom(asked: string, answer: string, wrong: string[], random: () => number) {
  return { ask: asked, answer, options: shuffle([answer, ...wrong], random) };
}

/** Everything each type of post could be made from. A review is made from the week's other posts instead. */
function candidates({ lessons, decks, expressions, names }: Material): Record<Exclude<Kind, "review">, Candidate[]> {
  const all = lessons.map((lesson) => {
    const cards = (decks.get(lesson.deck ?? "") ?? []).filter((c) => !hasName(`${c.front} ${c.back}`, names)).map((c) => (hasName(c.example, names) ? { ...c, example: null } : c));
    return { from: { id: lesson.id, title: shortTitle(lesson.title) }, cards, items: usableCards(cards) };
  });
  const rich = all.filter(({ items }) => items.length >= WORDS);
  const verbs = all
    .filter(({ from }) => VERB_LESSONS.includes(from.id))
    .flatMap(({ from, items }) => items.flatMap((item) => (present(item.pt) ? [{ from, item, forms: present(item.pt)! }] : [])));

  return {
    words: rich.map(({ from, items }) => ({
      lesson: from,
      key: `words:${from.id}`,
      // Words before whole sentences, and those with an example first: the example is half the lesson.
      make: (random) => {
        const worth = (item: Item) => 2 * Number(shape(item) !== "sentence") + Number(Boolean(item.example));
        return { items: shuffle(items, random).sort((a, b) => worth(b) - worth(a)).slice(0, WORDS) };
      },
    })),
    quiz: rich.map(({ from, items }) => ({
      lesson: from,
      key: `quiz:${from.id}`,
      make: (random) => {
        const mixed = shuffle(items, random);
        const alike = (item: Item) => mixed.filter((other) => other.pt !== item.pt && other.en !== item.en && shape(other) === shape(item));
        const asked = mixed.find((item) => alike(item).length >= 2) ?? mixed[0];
        const wrong = [...alike(asked), ...mixed.filter((item) => item.pt !== asked.pt && item.en !== asked.en)].slice(0, 2);
        return { items: [asked], quiz: quizFrom(asked.en, asked.pt, wrong.map((item) => item.pt), random) };
      },
    })),
    verb: verbs.map(({ from, item, forms }) => ({ lesson: from, key: `verb:${item.pt}`, make: () => ({ items: [item], forms }) })),
    fill: verbs.flatMap(({ from, item, forms }) => {
      const answer = forms.map(([, form]) => form).find((form) => new RegExp(`(^|\\s)${form}(?=[\\s.,?!]|$)`).test(item.example ?? ""));
      if (!answer) return [];
      const ask = item.example!.replace(new RegExp(`(^|\\s)${answer}(?=[\\s.,?!]|$)`), "$1___");
      return [
        {
          lesson: from,
          key: `fill:${item.pt}`,
          make: (random) => ({ items: [item], quiz: quizFrom(ask, answer, shuffle(forms.map(([, form]) => form).filter((form) => form !== answer), random).slice(0, 2), random) }),
        },
      ];
    }),
    culture: all
      .filter(({ from }) => CULTURE_LESSONS.includes(from.id))
      .flatMap(({ from, cards }) =>
        cards
          .filter((c) => c.example && c.example.length <= 110 && ABOUT_BRAZIL.test(c.example) && !PERSONAL.test(c.example))
          .map((c) => ({ lesson: from, key: `culture:${clean(c.front)}`, make: () => ({ items: [{ pt: clean(c.front), en: clean(c.back), example: clean(c.example!) }] }) })),
      ),
    question: all.flatMap(({ from, cards }) =>
      cards.filter((c) => QUESTIONS.has(clean(c.front))).map((c) => ({ lesson: from, key: `question:${clean(c.front)}`, make: () => ({ items: [{ pt: clean(c.front), en: clean(c.back) }] }) })),
    ),
    expression: expressions
      .filter((c) => !NOT_POSTED.test(c.front) && c.front.length <= 40)
      .map((c) => ({ lesson: { id: "", title: "Expressões" }, key: `expression:${clean(c.front)}`, make: () => ({ items: [{ pt: clean(c.front), en: clean(c.back.replace(/\s*\([^)]*\)/g, "")) || clean(c.back) }] }) })),
  };
}

export type Earlier = { kind: string; post_at: string; content: Pick<Content, "key" | "items"> };

/**
 * One source per opening, in order: of that type, the one used longest ago
 * (never used first), and no lesson twice in the batch while there are others.
 * `earlier` is the posts so far, newest first.
 */
export function pickSources(openings: { at: Date; kind: Kind }[], material: Material, earlier: Earlier[], random: () => number = Math.random): Source[] {
  const pools = candidates(material);
  const keys = earlier.map((post) => post.content.key);
  const lessons = new Set<string>();
  const made: (Source & { at: Date })[] = [];

  const pick = (kind: Exclude<Kind, "review">): Source | null => {
    const age = (key: string) => (made.some((m) => m.content.key === key) ? -1 : keys.includes(key) ? keys.indexOf(key) : Infinity);
    const seen = (c: Candidate) => Number(Boolean(c.lesson.id) && lessons.has(c.lesson.id));
    const [best] = shuffle(pools[kind], random).sort((a, b) => seen(a) - seen(b) || (age(a.key) === age(b.key) ? 0 : age(b.key) - age(a.key)));
    if (!best) return null;
    lessons.add(best.lesson.id);
    return { kind, content: { lesson: best.lesson, key: best.key, ...best.make(random) } };
  };

  // The reviews last: they look back at the others.
  const order = openings.map((opening, i) => ({ ...opening, i }));
  const out: (Source | null)[] = openings.map(() => null);
  for (const { at, kind, i } of order.filter((o) => o.kind !== "review")) {
    out[i] = pick(kind as Exclude<Kind, "review">);
    if (out[i]) made.push({ ...out[i], at });
  }
  for (const { at, i } of order.filter((o) => o.kind === "review")) {
    const week = [...made.map((m) => ({ at: m.at, kind: m.kind as string, items: m.content.items })), ...earlier.map((e) => ({ at: new Date(e.post_at), kind: e.kind, items: e.content.items }))]
      .filter((p) => p.at < at && at.getTime() - p.at.getTime() < 7 * 86_400_000 && ["words", "quiz", "expression", "verb"].includes(p.kind))
      .map((p) => p.items[0]);
    const items = [...new Map(week.map((item) => [item.pt, { pt: item.pt, en: item.en }])).values()].slice(0, REVIEW);
    // Too little that week to look back at: a word list instead.
    out[i] = items.length >= 4 ? { kind: "review", content: { lesson: { id: "", title: "A semana" }, key: `review:${formatInTimeZone(at, TIME_ZONE, "yyyy-MM-dd")}`, items } } : pick("words");
  }
  // A type with nothing to make it from gives its place to a word list.
  return out.flatMap((source) => source ?? pick("words") ?? []);
}

/** What the AI is told. The caption explains in English, like the site's lessons for Portuguese learners. */
export function socialPrompt() {
  return `You write short social media posts for Trevor, who teaches Brazilian Portuguese to English speakers. The posts are pictures to swipe through on Instagram, TikTok and Facebook. Each post teaches something from his lessons. The Portuguese is already chosen and is printed on the pictures: you write only what goes around it.

You get a numbered list of posts of different types. For each one write:
- hook: the line on the cover, in English, at most 45 characters. Concrete and true to the post ("5 words for a Brazilian coffee break"). For a quiz, a short dare that doesn't give the answer away.
- caption: 2 to 4 short sentences. English, with the post's Portuguese used in it. Start with the point, not a greeting. End with one easy question in Brazilian Portuguese that a beginner can answer in a comment, followed by its English in parentheses. For a quiz, don't give the answer away. For a question post, give a short example answer in Portuguese with its English, and ask followers to write theirs.
- tags: 4 to 6 hashtags without the #, lowercase, no spaces, about learning Brazilian Portuguese and the topic.
- example: only for an expression: one short, natural Brazilian sentence or two-line exchange that uses it, at most 70 characters. Leave it "" for every other type.
- example_en: the English of the example (yours, or the one in the list), at most 90 characters. "" when the post has no example.

Rules:
- Brazilian Portuguese only, always você, never tu. Never change, correct or add to the listed words and meanings, and never say a word means something the list doesn't.
- No facts about Brazil except the ones in the list, unless you are certain of them. No statistics of your own.
- Nothing about prices, discounts, free trials, results or testimonials, and no promises ("fluent in 30 days"). Never mention any student, and use no names of people in your examples.
- Plain, warm and friendly, like a good teacher. No emoji, no dashes as punctuation, no "Unlock", "Master" or "Level up". No links and no "link in bio": those are added later.

Answer with only a JSON array, one object per post in the same order: [{"hook": "", "caption": "", "tags": [""], "example": "", "example_en": ""}]`;
}

export function socialMessage(sources: Source[]) {
  return sources
    .map(({ kind, content }, i) => {
      const words = content.items.map((item) => `- ${item.pt} = ${item.en}${item.example ? ` (${item.example})` : ""}`).join("\n");
      const quiz = content.quiz ? `\nIt asks: ${kind === "fill" ? content.quiz.ask : `Como se diz "${content.quiz.ask}"?`} Options: ${content.quiz.options.join(" / ")}. Answer: ${content.quiz.answer}` : "";
      const forms = content.forms ? `\nThe table: ${content.forms.map(([who, form]) => `${who} ${form}`).join("; ")}` : "";
      return `Post ${i + 1}, ${KINDS[kind]}${content.lesson.id ? `, from the lesson "${content.lesson.title}"` : ""}:\n${words}${quiz}${forms}`;
    })
    .join("\n\n");
}

const text = (value: unknown, max: number) => (typeof value === "string" ? clean(value).slice(0, max) : "");

/** The AI's answer, one per source in order; null where a post came back incomplete. */
export function parseSocial(reply: string, sources: Pick<Source, "kind">[]): (Written | null)[] {
  let list: unknown;
  try {
    list = JSON.parse(reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1));
  } catch {
    list = null;
  }
  const rows = Array.isArray(list) ? list : [];
  return sources.map(({ kind }, i) => {
    const row = rows[i] as Record<string, unknown> | undefined;
    if (!row) return null;
    const tags = (Array.isArray(row.tags) ? row.tags : [])
      .map((tag) => String(tag).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
      .filter(Boolean)
      .slice(0, 6);
    const example = kind === "expression" ? text(row.example, 90) : "";
    const exampleEn = text(row.example_en, 130);
    const written = { hook: text(row.hook, 60), caption: text(row.caption, 900), tags, ...(example ? { example } : {}), ...(exampleEn ? { exampleEn } : {}) };
    return written.hook && written.caption && (kind !== "expression" || (example && exampleEn)) ? written : null;
  });
}

/** A source with the AI's words in place: what's saved as the draft. */
export function finish({ kind, content }: Source, words: Written): Content {
  const [first, ...rest] = content.items;
  const single = ["verb", "fill", "expression", "culture"].includes(kind);
  const item = single ? { ...first, ...(words.example ? { example: words.example } : {}), ...(words.exampleEn ? { exampleEn: words.exampleEn } : {}) } : first;
  return { ...content, items: [item, ...rest], hook: words.hook };
}

export type Plan = { time: string; kind: Kind }[][];

/**
 * The plan's next openings with no post, up to `count`, at least an hour away.
 * A post fills the opening at its own time, or, once Trevor has moved it, any
 * one that day.
 */
export function openings(now: Date, plan: Plan, taken: Date[], count: number): { at: Date; kind: Kind }[] {
  const out: { at: Date; kind: Kind }[] = [];
  const today = formatInTimeZone(now, TIME_ZONE, "yyyy-MM-dd");
  for (let i = 0; out.length < count && i < 60; i++) {
    const noon = addDays(fromZonedTime(`${today}T12:00:00`, TIME_ZONE), i);
    const day = formatInTimeZone(noon, TIME_ZONE, "yyyy-MM-dd");
    const weekday = Number(formatInTimeZone(noon, TIME_ZONE, "i")) % 7;
    const there = taken.filter((t) => formatInTimeZone(t, TIME_ZONE, "yyyy-MM-dd") === day).map((t) => t.getTime());
    let free = [...(plan[weekday] ?? [])]
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((slot) => ({ at: fromZonedTime(`${day}T${slot.time}:00`, TIME_ZONE), kind: slot.kind }));
    const exact = there.filter((t) => free.some((slot) => slot.at.getTime() === t));
    free = free.filter((slot) => !exact.includes(slot.at.getTime())).slice(there.length - exact.length);
    out.push(...free.filter((slot) => slot.at.getTime() > now.getTime() + 3_600_000));
  }
  return out.slice(0, count);
}

export type PostText = { caption: string; tags: string[]; lesson: { id: string; title: string } };

/** What goes under the post on one network. Only Facebook makes a link in the text tappable. */
export function textFor(network: Network, post: PostText): string {
  const { id, title } = post.lesson;
  const lesson = !id ? `More Portuguese at ${network === "facebook" ? `https://${SITE}` : SITE}` : network === "facebook" ? `Full lesson, ${title}: https://${SITE}/lessons/a/${id}/` : `Full lesson: ${title}, at ${SITE}`;
  const tags = post.tags.map((tag) => `#${tag}`).join(" ");
  return [post.caption, lesson, tags].filter(Boolean).join("\n\n").slice(0, 2200);
}
