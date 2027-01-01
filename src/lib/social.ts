import { addDays } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/**
 * The post maker (Trevor, 2026-12-25; CLAUDE.md, "Post maker"): the types of
 * post, which lesson each one comes from, what the AI is told, what of its
 * answer is let through, when it goes out. Everything here is pure so it can
 * be tested; social-jobs.ts does the work.
 *
 * Every post is swiped through: one idea from one of Trevor's lessons, opening
 * on a real mistake or moment, ending with a question to answer. The AI writes
 * the slides as data (blocks the landing repo's src/posts/flow.js draws) and
 * the post's own free page (its point and three questions). Trevor reads it
 * all before it goes out.
 */

// YouTube joins with the video pipeline: it takes nothing but video.
export const NETWORKS = ["instagram", "tiktok", "facebook"] as const;
export type Network = (typeof NETWORKS)[number];

/** The post types, and what the AI is told each one is. */
export const KINDS = {
  mistake: "spot the mistake: slide 1 shows a sentence, a short chat or three options with one real learner mistake; slide 2 fixes it; then where else the point shows up",
  meaning: "guess the meaning: slide 1 shows a real line someone says or texts and asks what it means, with three options; slide 2 answers; then how to use it",
  choice: "this or that: slide 1 gives two ways to say it and only one is right; slide 2 answers and says why; then more pairs",
  quiz: "a quiz: slide 1 asks one question with three options; slide 2 answers and explains; then a second, harder turn",
  fill: "complete the sentence: slide 1 has a sentence with a blank (a blank block); slide 2 fills it and says why; then the same point in other sentences",
  question: "a question for followers: slide 1 shows a real moment where someone asks it; then the pieces of a good answer; then a sample answer",
  verb: "a verb at work: one useful thing about a verb, shown in sentences people say, never a bare table",
  words: "a few words for one real moment (four at most), each in a sentence or with what makes it surprising, never a bare list",
  expression: "an expression: slide 1 puts it in a real moment and makes people curious; then word for word against what it really means; then a chat that uses it",
  culture: "a fact about Brazil: slide 1 is the surprising part; then the Portuguese name for it; then how it works",
  review: "the week's review: five sentences from the week's posts to say in Portuguese before swiping, then the answers",
} as const;
export type Kind = keyof typeof KINDS;

export const SITE = "englishandportuguesewithtrevor.com";
export const TIME_ZONE = "America/Denver";
/** The most posts one AI call writes; a week is several calls side by side. */
export const BATCH = 2;

export type Card = { front: string; back: string; example?: string | null };
export type Lesson = { id: string; title: string; deck?: string };
export type Block = Record<string, unknown> & { kind: string };
export type Slide = { tone: string; next?: string; banner?: string; friends?: string[]; blocks?: Block[]; turn?: { ask: string; en: string; line: string; chips?: string[][] } };
export type Page = { point: string; quiz: { ask: string; options: string[]; answer: number; why: string }[] };
export type Content = {
  lesson: { id: string; title: string };
  /** What the post is about, so the same thing isn't picked again soon. */
  key: string;
  /** What it teaches, in a few words: the name on its page. */
  title: string;
  /** The cover line in words: the title on TikTok. */
  hook: string;
  slides: Slide[];
  page: Page;
  /** The little scene it ends on after its pictures, one of ENDINGS. The first posts had none; the first 16 with one were saved with an older name (`five-minutes`, no `-web`). */
  ending?: Ending | Scene;
};
/**
 * The scenes a swipe post can end on (Trevor, 2026-12-26): his logo, then the
 * friends and one small joke, about 18 seconds, captions and the friends' voices
 * (his rule, 2026-12-26: "Let's always use voices in these little outros"). The same
 * ids as ENDINGS in the landing repo's src/posts/endings.js, which has their
 * names. `-web` has his web address under the logo, in the two colors he picked,
 * `address`. Everything goes out with it (Trevor, 2026-12-27: "include that to
 * be everything that's going out"): `endingFiles` has no way to a cut without.
 * The two colors take turns from post to post, so both sides weigh the same.
 * `weight` is how often each one comes up next to the others (Trevor,
 * 2026-12-26: "weigh them so the high performers will show up slightly more
 * often"): a first guess, for the jokes that work with the sound off, until the
 * posts' own numbers say otherwise. This is the only place to change it.
 * `cast` is who's in it. `calm` ones are the only ones for a quiet holiday.
 */
export const ENDINGS = {
  "just-one-more-web": { weight: 3, address: "green", cast: ["duda", "livia"] },
  "five-minutes-web": { weight: 2, address: "brown", cast: ["livia"] },
  "your-line-web": { weight: 2, address: "brown", cast: ["camila"] },
  "whats-the-catch-web": { weight: 3, address: "brown", cast: ["teo"] },
  "the-usual-web": { weight: 3, address: "green", cast: ["ben", "nanda"] },
  "first-time-here-web": { weight: 2, address: "brown", cast: ["nanda"], calm: true },
  "it-fits-web": { weight: 2, address: "brown", cast: ["juliana"] },
  "both-web": { weight: 2, address: "green", cast: ["lucas"], calm: true },
  "its-just-us-web": { weight: 3, address: "green", cast: ["camila", "lucas"] },
} satisfies Record<string, { weight: number; address: "green" | "brown"; cast: string[]; calm?: true }>;
export type Ending = keyof typeof ENDINGS;
/** The two quietest jokes, for a holiday that remembers someone: no shouting, no party. */
const CALM = (Object.keys(ENDINGS) as Ending[]).filter((id) => "calm" in ENDINGS[id]);
type SceneOf<Id> = Id extends `${infer Scene}-web` ? Scene : never;
export type Scene = SceneOf<Ending>;
/** The same scene under its old name and its new one. */
const sceneOf = (id: string) => id.replace(/-web$/, "");
/**
 * This app's own `public/endings/`, where Buffer fetches them: the clip, and a
 * picture of it for the networks that don't mix the two, both with his web
 * address, also for a post saved with the old name. At its vercel.app
 * address: on schedule.* Cloudflare answers Buffer 403 for a video (tried 2026-12-26).
 */
const FILES = "https://english-portuguese-schedule-app.vercel.app/endings/";
export const endingFiles = (id: Ending | Scene) => ({ clip: `${FILES}${sceneOf(id)}-web-voices.mp4`, still: `${FILES}${sceneOf(id)}-web.jpg` });

/**
 * An ending for each new post, taking turns by weight: the one whose wait since
 * it last came up, times its weight, is longest, so never the same one twice in
 * a row, nor the same color of his address. One whose friends are already on the
 * post's pictures lets another go first. `earlier` is newest first. `quiet`
 * takes only the calm ones.
 */
export function pickEndings(posts: { slides?: { friends?: string[] }[] }[], earlier: { content: { ending?: string } }[], quiet = false): Ending[] {
  const ids = quiet ? CALM : (Object.keys(ENDINGS) as Ending[]);
  const before = earlier.flatMap((post) => post.content.ending ?? []).map(sceneOf);
  // An older cut, without his address, has no color.
  let color = ENDINGS[earlier.find((post) => post.content.ending)?.content.ending as Ending]?.address;
  return posts.map(({ slides = [] }) => {
    const there = new Set(slides.flatMap((slide) => slide.friends ?? []).map((name) => name.split("-")[0]));
    const free = ids.filter((id) => sceneOf(id) !== before[0] && ENDINGS[id].address !== color);
    const fresh = free.filter((id) => !ENDINGS[id].cast.some((who) => there.has(who)));
    const turn = (id: Ending) => {
      const since = before.indexOf(sceneOf(id));
      return (since < 0 ? 1e6 : since) * ENDINGS[id].weight;
    };
    const next = (fresh.length ? fresh : free).reduce((a, b) => (turn(b) > turn(a) ? b : a));
    before.unshift(sceneOf(next));
    color = ENDINGS[next].address;
    return next;
  });
}

/** A post for a holiday (holidays.ts): which of its two days it goes out on, and all it may say about it. */
export type ForHoliday = { id: string; name: string; pt: string; quiet: boolean; day: string; when: "before" | "day"; facts: string };
export type Topic = { kind: Kind; lesson: Content["lesson"]; card?: Card; holiday?: ForHoliday };
export type Written = Pick<Content, "title" | "hook" | "slides" | "page"> & { caption: string; tags: string[] };

const clean = (text: string) => text.replace(/[ \t]+/g, " ").trim();

/** "O Cafezinho — Coffee Time" -> "O Cafezinho". */
export const shortTitle = (title: string) => title.split(" — ")[0].trim();

/** Lessons 0 to 6, open to everyone: at least half of every week comes from them (Trevor, 2026-12-25: "At least 8 should be from the first lessons"). */
export const FIRST_LESSONS = ["before-you-start", "ar", "er", "ir", "prepositions-articles", "question-words", "gostar-ir"];
/** The lessons a verb post comes from. */
const VERB_LESSONS = ["ar", "er", "ir", "gostar-ir", "ser-estar", "ter", "estar-com-ficar", "querer", "querer-family", "pedir-perder-ouvir", "dar-por", "irregular-present"];
/** The lessons about life in Brazil. */
const CULTURE_LESSONS = ["cafezinho", "arroz-e-feijao", "brigadeiro", "carnaval", "churrasco", "cpf", "decimo-terceiro", "feriados-nacionais", "festa-junina", "fusos-horarios", "futebol", "natal", "regioes-do-brasil", "sus"];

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

/** True when a text holds one of these names, capital and all (students' first names never go in a post). */
export function hasName(line: string, names: string[]) {
  const words = new Set(line.match(/\p{L}+/gu));
  return names.some((name) => words.has(name[0].toUpperCase() + name.slice(1).toLowerCase()));
}

export type Earlier = { kind: string; post_at: string | null; created_at: string; content: Partial<Pick<Content, "key" | "lesson" | "title" | "page" | "ending">> };

/**
 * What each opening is about. Half of them, rounded up, come from the first
 * lessons; the rest from the others. Within each group the lesson with the
 * fewest posts so far goes next, so all of them take turns.
 */
export function pickTopics(openings: { at: Date; kind: Kind }[], { lessons, expressions }: { lessons: Lesson[]; expressions: Card[] }, earlier: Earlier[], random: () => number = Math.random): Topic[] {
  const courses = lessons.filter((lesson) => !lesson.id.startsWith("review"));
  const uses = new Map<string, number>();
  for (const { content } of earlier) if (content.lesson?.id) uses.set(content.lesson.id, (uses.get(content.lesson.id) ?? 0) + 1);
  const made = new Map<string, number>();
  const pick = (pool: Lesson[]) => {
    const count = (id: string) => 100 * (made.get(id) ?? 0) + (uses.get(id) ?? 0);
    const [best] = shuffle(pool, random).sort((a, b) => count(a.id) - count(b.id));
    if (best) made.set(best.id, (made.get(best.id) ?? 0) + 1);
    return best && { id: best.id, title: shortTitle(best.title) };
  };
  const from = (ids: string[]) => courses.filter((lesson) => ids.includes(lesson.id));
  const first = from(FIRST_LESSONS);
  const others = courses.filter((lesson) => !FIRST_LESSONS.includes(lesson.id));

  const free = openings.flatMap(({ kind }, i) => (["culture", "expression", "review"].includes(kind) ? [] : [i]));
  const early = new Set(shuffle(free, random).slice(0, Math.ceil(openings.length / 2)));
  const used = new Set(earlier.map((post) => post.content.key));
  const cards = shuffle(expressions.filter((c) => !NOT_POSTED.test(c.front) && c.front.length <= 40), random).sort((a, b) => Number(used.has(`expression:${clean(a.front)}`)) - Number(used.has(`expression:${clean(b.front)}`)));

  return openings.map(({ kind }, i) => {
    if (kind === "review") return { kind, lesson: { id: "", title: "A semana" } };
    if (kind === "expression" && cards.length) return { kind, lesson: { id: "", title: "Expressões" }, card: cards.shift()! };
    const group = kind === "culture" ? from(CULTURE_LESSONS) : early.has(i) ? first : others;
    const verbs = kind === "verb" ? group.filter((lesson) => VERB_LESSONS.includes(lesson.id)) : [];
    return { kind, lesson: pick(verbs.length ? verbs : group.length ? group : courses)! };
  });
}

/** The twelve friends who stand on the pictures, in their poses: FRIENDS in the landing repo's src/posts/friends.js, whose files have these names. */
const POSES = ["drama", "hair-flip", "laughing", "on-the-phone", "pointing", "shocked", "ta-da", "whispering", "wink"];
const FRIENDS: Record<string, [who: string, poses: string[]]> = {
  duda: ["27, from Rio, always late, big laugh", ["begging", "dancing", "excited", "in-a-hurry", "laughing", "oops", "pointing", "sleepy", "voice-message"]],
  nanda: ["31, runs a bakery, warm", ["delicious", "hello", "knowing", "laughing", "offering-bread", "offering-coffee", "pointing", "surprised", "touched"]],
  livia: ["29, a nurse, dry and direct", ["doubtful", "drinking", "eye-roll", "no", "pointing", "reading-phone", "shocked", "sleepy", "thumbs-up"]],
  caio: ["28, a musician, never in a hurry", ["annoyed", "cold", "feeling-it", "guitar", "laughing", "on-time", "pointing", "storytelling", "thinking"]],
  teo: ["33, works in an office, stressed", ["afraid", "bad-news-phone", "coffee-happy", "confused", "exhausted", "pointing", "relieved", "sorry", "thumbs-up"]],
  ben: ["30, American, learning Portuguese like the readers", ["aha", "confused", "hello", "hot", "pointing", "proud", "shrug", "thirsty", "writing"]],
  lucas: ["28, reads a lot, can't decide", ["calm-down", "explaining", "facepalm", "laughing", "pointing", "reading", "surprised", "thinking", "undecided"]],
  rafael: ["30, sporty, always hungry", ["clapping", "come-here", "drinking", "hungry", "lets-go", "me", "pointing", "sulking", "winning"]],
  diego: ["26, a photographer, shy", ["about-to-speak", "hiding", "listening", "pointing", "showing-photo", "shy-smile", "surprised", "taking-photo", "thinking"]],
  ana: ["27, cheerful, brings snacks and an umbrella", ["bravo", "counting", "hug", "hurt-smile", "listening", "offering-food", "pointing", "umbrella", "worried"]],
  camila: ["29, glamorous and sure of herself; tailored for every day, evening for parties and dates", ["tailored", "evening"].flatMap((look) => POSES.map((pose) => `${look}-${pose}`))],
  juliana: ["31, organized, explains well", ["explaining", "in-charge", "laughing", "patient", "pointing", "thinking", "thumbs-up", "welcome", "writing"]],
};
const CAST = new Set(Object.entries(FRIENDS).flatMap(([name, [, poses]]) => poses.map((pose) => `${name}-${pose}`)));
/** A post always opens with someone, so one the writer left empty gets a face that fits any question. */
const ANYONE = "lucas-thinking";
const TONES = ["blue", "forest", "coral", "yellow", "cream", "sage", "ice", "blush"];

/** A whole post as the AI should write it. */
const EXAMPLE = {
  title: "Em + a = na",
  hook: "One of these is wrong",
  slides: [
    { tone: "coral", friends: ["juliana-thinking"], next: "Found it?", blocks: [{ kind: "head", text: "One of these\nis *wrong.*" }, { kind: "options", pt: true, list: ["Moro no Brasil.", "Estou em a praia.", "Trabalho em casa."] }] },
    { tone: "cream", friends: ["juliana-thumbs-up"], next: "The other three", banner: "It's B.", blocks: [{ kind: "fix", wrong: "em a praia", right: "*na* praia" }, { kind: "sub", text: "~Em~ is in, on or at. When ~a~ (the) comes next, they join up: *em + a = na.*" }] },
    { tone: "sage", next: "Now this one", blocks: [{ kind: "head", text: "The same with *o, os, as*" }, { kind: "rows", list: [["*no* parque", "em + o: at the park"], ["*nos* hotéis", "em + os: in the hotels"], ["*nas* lojas", "em + as: in the stores"]] }] },
    { tone: "yellow", friends: ["livia-sleepy"], next: "Your turn", blocks: [{ kind: "head", text: "So why is this\none *right?*" }, { kind: "pt", text: "em casa" }, { kind: "sub", text: "At home. On its own, ~casa~ takes no ~a,~ so there's nothing to join." }] },
    { tone: "ice", friends: ["duda-voice-message"], turn: { ask: "Onde você está agora?", en: "Where are you right now?", line: "Estou ______.", chips: ["em casa", "no trabalho", "na escola"] } },
  ],
  caption: "Two little words that don't stand next to each other: \"em\" (in, on, at) and \"a\" (the). They join up and become \"na\". So you're \"na praia\", at the beach.\n\nYour own home works differently: \"em casa\", with nothing to join.\n\nOnde você está agora? (Where are you right now?)",
  tags: ["brazilianportuguese", "learnportuguese", "portuguesemistakes", "portuguesegrammar"],
  page: {
    point: "Em (in, on, at) joins the word for “the”: em + o = no, em + a = na, em + os = nos, em + as = nas. On its own, casa for your home takes no article: em casa.",
    quiz: [
      { ask: "I'm at the beach.", options: ["Estou em a praia.", "Estou na praia.", "Estou no praia."], answer: 1, why: "Praia is feminine: em + a = na." },
      { ask: "He works at the restaurant.", options: ["Ele trabalha no restaurante.", "Ele trabalha em o restaurante.", "Ele trabalha na restaurante."], answer: 0, why: "Restaurante is masculine: em + o = no." },
      { ask: "I have dinner at home.", options: ["Janto na casa.", "Janto no casa.", "Janto em casa."], answer: 2, why: "Your own home: em casa." },
    ],
  },
};

/** What the AI is told. It explains in English, like the site's lessons for Portuguese learners. */
export function socialPrompt() {
  return `You write social media posts for Trevor, who teaches Brazilian Portuguese to English speakers, mostly beginners. A post is 4 or 5 pictures to swipe through on Instagram, TikTok and Facebook. Each one teaches one small thing from one of his lessons.

What makes a post good:
- One idea, carried from the first slide to the last. Never two.
- Slide 1 stops a beginner: a real mistake, a real moment, a question they want to answer. Never a label ("5 words about food", "How to conjugate morar").
- Before you settle on slide 1, think of five openings and keep the strongest.
- Every slide earns the next one: hold the answer back until slide 2, then add something new on each slide.
- The last slide is a question a beginner can answer in a comment, with the start of the answer and up to three words to use.
- They can use it today.

You get a numbered list of posts to write: the type, the lesson's text, and what earlier posts from that lesson already taught. Take one point the earlier posts didn't use (no list means none yet), from the lesson's tips and knowledge checks above all. Teach only what the lesson says, in Portuguese a beginner at that lesson can follow; the example sentences may be yours. An expression comes with no lesson: use what you know for certain about it.

The limits count what a reader sees, not the *stars*, ~waves~ and line breaks. For each post write:
- title: what it teaches, at most 40 characters.
- hook: slide 1's question or line in plain words, at most 60 characters. It's the post's title on TikTok.
- slides: 4 or 5. Each has a tone (one of ${TONES.join(", ")}; a different one each time), next (at most 22 characters, what's on the next slide, a little teasing) and blocks, 1 to 4 of these, top to bottom:
  - {"kind":"head","text":""} English, big. At most 45 characters.
  - {"kind":"pt","text":""} Portuguese, very big. At most 40 characters.
  - {"kind":"sub","text":""} an English line that explains. At most 120 characters.
  - {"kind":"bubble","pt":"","en":""} a chat bubble with its English. Leave en out only when guessing it is the point. Add "me":true for the other speaker. At most 50 characters of Portuguese.
  - {"kind":"options","list":["","",""]} two or three answers to pick from, at most 32 characters each. Add "pt":true when they're Portuguese.
  - {"kind":"blank","text":""} one Portuguese sentence with ____ in it, at most 28 characters.
  - {"kind":"fix","wrong":"","right":""} the wrong words crossed out over the right ones, at most 22 characters each.
  - {"kind":"rows","list":[["Portuguese","English"]]} two to four rows, at most 26 and 38 characters.
  - {"kind":"cols","list":[{"pt":"","en":"","note":""},{"pt":"","en":"","note":""}]} two things side by side, at most 16, 24 and 34 characters.
  Friends stand on the slides, drawn from the waist up in one pose: friends: ["duda-laughing"]. Slide 1 and the last slide always have one, and one or two slides between them do too when the slide has at most three blocks and no "rows" or "cols". Two only when two people talk, three only for a group. The pose must fit what that slide says: someone thirsty on a slide about being thirsty, someone confused where a learner would be. Under a chat bubble, it's the person talking. Use at least three different friends in a post, never the same pose twice. Their names never appear in the words. The friends and their poses, written as name-pose:
${Object.entries(FRIENDS).map(([name, [who, poses]]) => `  - ${name} (${who}): ${poses.join(", ")}`).join("\n")}
  A slide that answers slide 1's question also has banner: "It's B." or the answer in at most 30 characters.
  In any text, *stars* color the words that matter, ~waves~ mark Portuguese inside an English line, and \\n breaks a line.
  The last slide has no next and no blocks, only turn: {"ask": the question in Portuguese (at most 45 characters), "en": its English, "line": the start of the answer with ______, "chips": up to three words or phrases}.
- caption: 2 to 5 short sentences in English with the post's Portuguese in it, in two short paragraphs, then on its own line the last slide's question and its English in parentheses. Start with the point, not a greeting. When slide 1 asks something, the caption may explain it.
- tags: 4 to 6 hashtags without the #, lowercase, no spaces: brazilianportuguese, learnportuguese, then ones about this post's topic.
- page: the post's own page on his site. point: what it teaches in one to three sentences. quiz: exactly 3 questions on the same point, each with 3 options, answer (0, 1 or 2; vary it) and why in one short sentence. Only one option may be right, and the wrong ones are things a learner would really say.

Rules:
- Brazilian Portuguese as people speak it, always você, never tu, teu or tua. Every Portuguese line correct and natural, and its meaning clear from its slide unless guessing it is the point.
- Say only what's true. Say "often" or "in most of Brazil" where that's the truth, not "always". No facts about Brazil beyond the lesson's text, no statistics of your own.
- No people's names. Say meu irmão, minha amiga, a professora.
- Nothing about prices of classes, discounts, results or testimonials, and no promises. Never mention a student.
- Plain, warm and friendly, like a good teacher. No emoji, no dashes as punctuation, no "Unlock", "Master" or "Level up". No links and no "link in bio": those are added later.

One post, as an example of the shape and the quality (never copy it):
${JSON.stringify(EXAMPLE)}

Answer with only a JSON array, one object like that per post, in the same order.`;
}

const longDay = (day: string) => formatInTimeZone(new Date(`${day}T12:00:00Z`), "UTC", "EEEE, MMMM d");

/** What a holiday's post comes from, in place of a lesson. */
function aboutHoliday({ name, pt, quiet, day, when, facts }: ForHoliday) {
  return `For a holiday: ${name} (${pt}), ${longDay(day)}. This post goes out ${when === "before" ? "the day before, so it gets people ready: what to say, what happens tomorrow" : "on the day itself, so it's about today"}. Teach one useful piece of Portuguese that fits the day; slide 1 or 2 makes clear which holiday it is. The facts below are all you may say about the holiday. A historical person named in them may be named. For a US holiday, the angle is talking about it with Brazilians. Give no year and no weekday.${
    quiet
      ? " This day remembers people: calm and respectful from the first slide to the last. No jokes, no party, no puns, no exclamation marks, no wishing anyone a happy day, and friends only in calm poses (listening, thinking, explaining, patient, hello, touched, storytelling, hug, reading). The last question is gentle, never about someone's own loss."
      : ""
  }
<facts>
${facts}
</facts>`;
}

/** One AI call's posts. `text` is each lesson's own text, `taught` what earlier posts from it were about. */
export function socialMessage(topics: Topic[], text: (id: string) => string, taught: (topic: Topic) => string[]) {
  return topics
    .map((topic, i) => {
      const { kind, lesson, card, holiday } = topic;
      const before = taught(topic);
      const about = holiday
        ? aboutHoliday(holiday)
        : card
        ? `The expression: ${clean(card.front)} = ${clean(card.back)}${card.example ? ` (${clean(card.example)})` : ""}`
        : kind === "review"
          ? "The week's posts are below. Take one sentence from each of five of them."
          : `From the lesson "${lesson.title}":\n<lesson>\n${text(lesson.id)}\n</lesson>`;
      const list = before.length ? `\n${kind === "review" ? "The week's posts" : "Earlier posts already taught"}:\n${before.map((line) => `- ${line}`).join("\n")}` : "";
      return `Post ${i + 1}, ${KINDS[kind]}.\n${about}${list}`;
    })
    .join("\n\n");
}

const text = (value: unknown, max: number) => {
  const line = typeof value === "string" ? clean(value) : "";
  return line && line.replace(/[*~]/g, "").length <= max ? line : null;
};
const texts = (value: unknown, max: number, [few, many]: [number, number]) => {
  const list = Array.isArray(value) ? value.map((one) => text(one, max)) : [];
  return list.length >= few && list.length <= many && list.every((one) => one !== null) ? (list as string[]) : null;
};
/** Keeps an object only when every field it needs came through. */
const whole = <T extends Record<string, unknown>>(fields: T) => (Object.values(fields).some((value) => value === null) ? null : fields);

/** One block, down to the fields the pictures know; null for anything else. The limits leave a little room over the prompt's. */
function block(raw: Record<string, unknown>): Block | null {
  switch (raw?.kind) {
    case "head":
      return whole({ kind: "head", text: text(raw.text, 60) });
    case "pt":
      return whole({ kind: "pt", text: text(raw.text, 52) });
    case "sub":
      return whole({ kind: "sub", text: text(raw.text, 160) });
    case "blank":
      return whole({ kind: "blank", text: text(raw.text, 36) });
    case "bubble":
      return whole({ kind: "bubble", pt: text(raw.pt, 70), ...(raw.en ? { en: text(raw.en, 90) } : {}), ...(raw.me ? { me: true } : {}) });
    case "options":
      return whole({ kind: "options", list: texts(raw.list, 40, [2, 3]), ...(raw.pt ? { pt: true } : {}) });
    case "fix":
      return whole({ kind: "fix", wrong: text(raw.wrong, 28), right: text(raw.right, 28) });
    case "rows": {
      const list = Array.isArray(raw.list) ? raw.list.map((row) => texts(row, 48, [2, 2])) : [];
      return list.length >= 2 && list.length <= 4 && list.every(Boolean) ? { kind: "rows", list } : null;
    }
    case "cols": {
      const list = Array.isArray(raw.list) ? raw.list.map((c) => whole({ pt: text(c?.pt, 20), en: text(c?.en, 30), ...(c?.note ? { note: text(c.note, 44) } : {}) })) : [];
      return list.length === 2 && list.every(Boolean) ? { kind: "cols", list } : null;
    }
    default:
      return null;
  }
}

/** Up to three friends who exist; the first slide is never without one. */
function cast(raw: unknown, first: boolean) {
  const friends = (Array.isArray(raw) ? raw.map(String) : []).filter((name) => CAST.has(name)).slice(0, 3);
  return friends.length ? { friends } : first ? { friends: [ANYONE] } : {};
}

function slide(raw: Record<string, unknown>, first: boolean, last: boolean): Slide | null {
  const tone = TONES.includes(String(raw?.tone)) ? String(raw.tone) : "cream";
  if (last) {
    const turn = (raw?.turn ?? {}) as Record<string, unknown>;
    const chips = texts(turn.chips ?? [], 26, [0, 3]) ?? [];
    // Two rows of chips at most, two short ones side by side.
    const rows = chips.length === 3 ? [chips.slice(0, 2), chips.slice(2)] : chips.length ? [chips] : [];
    const said = whole({ ask: text(turn.ask, 60), en: text(turn.en, 80), line: text(turn.line, 40) });
    return said && { tone, ...cast(raw?.friends, false), turn: { ...said, ...(rows.length ? { chips: rows } : {}) } as Slide["turn"] };
  }
  const blocks = Array.isArray(raw?.blocks) ? raw.blocks.map(block) : [];
  if (!blocks.length || blocks.length > 5 || blocks.some((one) => !one)) return null;
  const next = text(raw.next, 28);
  const banner = text(raw.banner, 36);
  return { tone, ...cast(raw.friends, first), ...(next ? { next } : {}), ...(banner ? { banner } : {}), blocks: blocks as Block[] };
}

/** Never in a post, whatever the AI writes: tu, links, promises. */
const NEVER = /(^|[^\p{L}])(tu|teu|tua|teus|tuas)(?=[^\p{L}]|$)|https?:|www\.|link in bio|testimonial|discount|fluent in/iu;

/** The AI's answer, one per topic in order; null where a post came back incomplete or breaks a rule. */
export function parsePosts(reply: string, topics: Topic[], names: string[] = []): (Written | null)[] {
  let list: unknown;
  try {
    list = JSON.parse(reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1));
  } catch {
    list = null;
  }
  const rows = Array.isArray(list) ? list : [];
  return topics.map((_, i) => {
    const row = rows[i] as Record<string, unknown> | undefined;
    // The friends on the pictures have names too (a student may share one), so only the words are checked.
    const said = JSON.stringify(row ?? "", (key, value) => (key === "friends" ? undefined : value));
    if (!row || NEVER.test(said) || hasName(said.replace(/\\n/g, " "), names)) return null;
    const raw = Array.isArray(row.slides) ? row.slides : [];
    const slides = raw.map((one, n) => slide(one, n === 0, n === raw.length - 1));
    if (slides.length < 3 || slides.length > 6 || slides.some((one) => !one)) return null;
    const page = (row.page ?? {}) as Record<string, unknown>;
    const quiz = (Array.isArray(page.quiz) ? page.quiz : []).map((q) => {
      const options = texts(q?.options, 80, [3, 3]);
      const answer = [0, 1, 2].includes(q?.answer) ? (q.answer as number) : null;
      return whole({ ask: text(q?.ask, 140), options: options && new Set(options).size === 3 ? options : null, answer, why: text(q?.why, 160) });
    });
    const point = text(page.point, 420);
    if (!point || quiz.length !== 3 || quiz.some((q) => !q)) return null;
    const tags = (Array.isArray(row.tags) ? row.tags : [])
      .map((tag) => String(tag).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
      .filter(Boolean)
      .slice(0, 6);
    const flat = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ") : value);
    const words = whole({ title: text(flat(row.title), 52), hook: text(flat(row.hook), 80), caption: text(row.caption, 900) });
    return words && ({ ...words, tags, slides, page: { point, quiz } } as Written);
  });
}

/** What's saved as the draft. */
export function finish({ kind, lesson, card, holiday }: Topic, { title, hook, slides, page }: Written): Content {
  return { lesson, key: holiday ? `holiday:${holiday.id}:${title}` : card ? `expression:${clean(card.front)}` : `${kind}:${lesson.id}:${title}`, title, hook, slides, page };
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

export type PostText = { id: string; caption: string; tags: string[]; lesson: { id: string; title: string }; page: boolean; bio?: boolean; /** False only for a post directly from Trevor (`social_posts.ai_label`). */ ai?: boolean };

/**
 * Said in the caption where Buffer can't set the AI label: on Facebook, and on
 * TikTok's photo posts (Trevor, 2026-12-29: "add the caption pictures made with
 * AI. Because, like, it has to be there"). Instagram has the label itself.
 */
export const AI_LINE = "Pictures made with AI.";

/** Where a post's own free page is, for the link on Facebook. */
export const pageAddress = (id: string) => `https://${SITE}/links/#/p/${id.slice(0, 8)}`;

/** The way through his Instagram bio: his Linktree's link to the page has this name (BIO_LINE in the landing repo's src/posts/posts.js). */
const BIO_LINE = "tap the link in my bio, then Free Portuguese Practice.";

/**
 * What goes under the post on one network. Only Facebook makes a link in the
 * text tappable; Instagram's readers go through his bio, and TikTok's type it.
 * Until his bio leads to the page (`bio`), Instagram's get the address too.
 */
export function textFor(network: Network, post: PostText): string {
  const more = { facebook: pageAddress(post.id), instagram: post.bio ? BIO_LINE : `${SITE}/links`, tiktok: `${SITE}/links` }[network];
  // The drafts written before the posts had pages of their own (December 25) point to the site.
  const line = post.page ? `Practice this one free: ${more}` : `More Portuguese at ${network === "facebook" ? `https://${SITE}` : SITE}`;
  const tags = post.tags.map((tag) => `#${tag}`).join(" ");
  const made = post.ai !== false && network !== "instagram" && AI_LINE;
  return [post.caption, line, made, tags].filter(Boolean).join("\n\n").slice(0, 2200);
}
