// Lesson pages (feature "lessonpage", admin only, from the tools pool; Trevor,
// 2026-12-04): the Generate button on the student hub's Lesson plan tab
// (landing repo, src/admin/screens/Hub.jsx) asks for a full 30-minute lesson
// page built like the "Oração da refeição" mini-lesson from Thanksgiving, his
// favorite ("the visuals are going to be key"). The page is JSON the landing
// repo draws (src/admin/lessonPage.js has the same levels and formats, and
// readPage drops anything it can't draw); it's saved in lesson_plans.page for
// Trevor alone. Keep LESSON_LEVELS and LESSON_FORMATS in step with that file.

export const LESSON_LEVELS = [
  {
    id: "beginner",
    name: "Beginner",
    pt: "Iniciante",
    model: "gloss",
    rule: "The Thanksgiving model. One short model text (a line or two, 15 words at most) shown word by word with pronunciation and meaning, read in chunks. 8 to 10 words with pronunciation, 4 to 6 phrases, grammar in three small steps. Fill-in items are 2 to 4 words with one blank each; the last part rebuilds the model text from memory. Every instruction in both languages.",
  },
  {
    id: "upper-beginner",
    name: "Upper beginner",
    pt: "Básico",
    model: "dialogue",
    rule: "A short dialogue (6 to 8 lines) with the support language under each line. 10 words, pronunciation only for new or hard words. Grammar in three steps. Fill-in parts: a word bank part, a verb-form part and completing the dialogue (up to two blanks a line). Speaking: read the dialogue in both roles, then redo it with the student's own details. Instructions in both languages.",
  },
  {
    id: "lower-intermediate",
    name: "Lower intermediate",
    pt: "Intermediário 1",
    model: "text",
    rule: "A short text (120 to 180 words) on something from the student's life, key words in a glossary. 10 words with meanings, pronunciation only where it trips people up. Two or three grammar notes built on contrast pairs (this vs that). Fill-in: typed answers to questions about the text, verb forms across two tenses, sentence building. Speaking: 4 to 6 questions about the text and the student's own life. Writing: a 5-sentence paragraph. Instructions in the target language with a short support-language hint.",
  },
  {
    id: "upper-intermediate",
    name: "Upper intermediate",
    pt: "Intermediário 2",
    model: "text",
    rule: "An article (200 to 300 words), like the lessons site's reading lessons. 8 to 10 words and collocations explained in the target language. Two grammar or usage notes. Fill-in: typed comprehension answers, rewrite-the-sentence, fix-the-mistake, collocations. Speaking: discussion questions plus phrases for giving an opinion. Writing: an 80 to 120 word opinion paragraph. Instructions in the target language only; the support language only in notes where it saves time.",
  },
  {
    id: "lower-advanced",
    name: "Lower advanced",
    pt: "Avançado",
    model: "text",
    rule: "An opinion or news-style text (300 to 400 words). Idioms and register (formal vs informal) instead of single words. One or two notes on nuance or style. Fill-in: paraphrase, change the register, connectors, fix-the-mistake. Speaking: a debate or role play with a stance to defend. Writing: a 150-word argument or email. Everything in the target language.",
  },
] as const;

export const LESSON_FORMATS = [
  { id: "mini", name: "Mini-lesson", parts: [["model", 0, 5], ["vocab", 5, 9], ["phrases", 9, 11], ["notes", 11, 15], ["fill", 15, 25], ["write", 25, 30]] },
  { id: "conversation", name: "Conversation", parts: [["speak", 0, 4], ["dialogue", 4, 9], ["phrases", 9, 13], ["notes", 13, 16], ["speak", 16, 24], ["fill", 24, 28], ["write", 28, 30]] },
  { id: "reading", name: "Reading", parts: [["speak", 0, 3], ["vocab", 3, 7], ["text", 7, 14], ["fill", 14, 23], ["speak", 23, 28], ["write", 28, 30]] },
  { id: "errors", name: "Fix my mistakes", parts: [["speak", 0, 3], ["notes", 3, 10], ["fill", 10, 23], ["speak", 23, 28], ["write", 28, 30]] },
  { id: "review", name: "Review", parts: [["speak", 0, 4], ["vocab", 4, 8], ["fill", 8, 18], ["speak", 18, 26], ["write", 26, 30]] },
] as const;

export type LessonLevel = (typeof LESSON_LEVELS)[number]["id"];
export type LessonFormat = (typeof LESSON_FORMATS)[number]["id"];
export const LESSON_LEVEL_IDS = LESSON_LEVELS.map((l) => l.id) as [LessonLevel, ...LessonLevel[]];
export const LESSON_FORMAT_IDS = LESSON_FORMATS.map((f) => f.id) as [LessonFormat, ...LessonFormat[]];
export const LESSON_LANGUAGES = ["Portuguese", "English"] as const;
export type LessonLanguage = (typeof LESSON_LANGUAGES)[number];

/** The Thanksgiving page, as the reply should look: the model copies its shape and size. */
export const LESSON_EXAMPLE = {
  "topic": "Oração da refeição",
  "goal": "The student says a short grace before a meal and matches este/esta/estes/estas and adjectives to the noun.",
  "page": {
    "language": "Portuguese",
    "support": "English",
    "level": "beginner",
    "format": "mini",
    "eyebrow": "Mini-aula · Português (Brasil) · Iniciante",
    "title": "Oração da refeição",
    "intro": [
      "Hoje você vai aprender a agradecer antes de comer.",
      "Today you will learn to say a short grace before a meal."
    ],
    "sections": [
      {
        "type": "gloss",
        "title": "A oração",
        "minutes": [
          0,
          5
        ],
        "teach": "Read it once yourself, then chunk by chunk with the student.",
        "words": [
          [
            "Obrigado,",
            "oh-bree-GAH-doo",
            "thank you"
          ],
          [
            "Senhor,",
            "sen-YOR",
            "Lord"
          ],
          [
            "por",
            "poor",
            "for"
          ],
          [
            "esta",
            "ES-tah",
            "this"
          ],
          [
            "comida",
            "koh-MEE-dah",
            "food"
          ],
          [
            "e",
            "ee",
            "and"
          ],
          [
            "por",
            "poor",
            "for"
          ],
          [
            "estas",
            "ES-tahs",
            "these"
          ],
          [
            "pessoas",
            "peh-SOH-ahs",
            "people"
          ],
          [
            "maravilhosas.",
            "mah-rah-vee-LYOH-zahs",
            "wonderful"
          ],
          [
            "Amém.",
            "ah-MEYN",
            "amen"
          ]
        ],
        "whole": "Thank you, Lord, for this food and for these wonderful people. Amen.",
        "steps": [
          [
            "Leia devagar, palavra por palavra.",
            "Read slowly, word by word."
          ],
          [
            "Leia em três partes: Obrigado, Senhor / por esta comida / e por estas pessoas maravilhosas.",
            "Read it in three chunks."
          ],
          [
            "Diga tudo sem olhar.",
            "Say it all without looking."
          ]
        ]
      },
      {
        "type": "vocab",
        "title": "Vocabulário",
        "minutes": [
          5,
          9
        ],
        "rows": [
          [
            "a comida",
            "koh-MEE-dah",
            "food"
          ],
          [
            "a refeição",
            "heh-fay-SOWN",
            "meal"
          ],
          [
            "o alimento",
            "ah-lee-MEN-too",
            "food, nourishment (common in prayers)"
          ],
          [
            "o pão",
            "pown (nasal)",
            "bread"
          ],
          [
            "as pessoas",
            "peh-SOH-ahs",
            "people"
          ],
          [
            "a família",
            "fah-MEE-lyah",
            "family"
          ],
          [
            "os amigos",
            "ah-MEE-goos",
            "friends"
          ],
          [
            "o dia",
            "JEE-ah",
            "day"
          ],
          [
            "Senhor / Deus",
            "sen-YOR / DEH-oos",
            "Lord / God"
          ],
          [
            "maravilhoso",
            "mah-rah-vee-LYOH-zoo",
            "wonderful"
          ]
        ]
      },
      {
        "type": "phrases",
        "title": "Frases para a mesa",
        "subtitle": "Phrases for the table",
        "minutes": [
          9,
          11
        ],
        "rows": [
          [
            "Vamos orar.",
            "Let's pray. (Vamos rezar is also common, especially among Catholics.)"
          ],
          [
            "Graças a Deus.",
            "Thank God. / Thanks be to God."
          ],
          [
            "Abençoa este alimento.",
            "Bless this food."
          ],
          [
            "Bom apetite!",
            "Enjoy your meal!"
          ],
          [
            "Que delícia!",
            "How delicious!"
          ],
          [
            "Obrigado pela comida.",
            "Thank you for the food."
          ]
        ]
      },
      {
        "type": "notes",
        "title": "Gramática em três passos",
        "minutes": [
          11,
          15
        ],
        "notes": [
          {
            "head": "1. Obrigado ou obrigada?",
            "text": "Homem diz obrigado. Mulher diz obrigada.",
            "support": "The word matches the person speaking, not the person being thanked."
          },
          {
            "head": "2. Este, esta, estes, estas",
            "text": "este pão · esta comida · estes amigos · estas pessoas",
            "support": "\"This\" and \"these\" match the noun: masculine or feminine, one or many. Careful: o dia is masculine even though it ends in -a."
          },
          {
            "head": "3. O adjetivo vem depois",
            "text": "pessoas maravilhosas · um dia maravilhoso",
            "support": "The adjective usually comes after the noun and matches it too: -o, -a, -os, -as."
          }
        ]
      },
      {
        "type": "fill",
        "title": "Este, esta, estes, estas",
        "minutes": [
          15,
          18
        ],
        "prompt": [
          "Complete com este, esta, estes ou estas.",
          "Fill in with este, esta, estes or estas."
        ],
        "items": [
          [
            "{0} comida",
            [
              [
                "esta"
              ]
            ]
          ],
          [
            "{0} pessoas",
            [
              [
                "estas"
              ]
            ]
          ],
          [
            "{0} pão",
            [
              [
                "este"
              ]
            ]
          ],
          [
            "{0} amigos",
            [
              [
                "estes"
              ]
            ]
          ],
          [
            "{0} família",
            [
              [
                "esta"
              ]
            ]
          ],
          [
            "{0} dia",
            [
              [
                "este"
              ]
            ]
          ],
          [
            "{0} refeição",
            [
              [
                "esta"
              ]
            ]
          ],
          [
            "{0} alimentos",
            [
              [
                "estes"
              ]
            ]
          ]
        ]
      },
      {
        "type": "fill",
        "title": "Maravilhoso",
        "minutes": [
          18,
          21
        ],
        "prompt": [
          "Escreva a forma certa de maravilhoso.",
          "Write the right form of maravilhoso."
        ],
        "items": [
          [
            "pessoas {0}",
            [
              [
                "maravilhosas"
              ]
            ]
          ],
          [
            "uma comida {0}",
            [
              [
                "maravilhosa"
              ]
            ]
          ],
          [
            "amigos {0}",
            [
              [
                "maravilhosos"
              ]
            ]
          ],
          [
            "um dia {0}",
            [
              [
                "maravilhoso"
              ]
            ]
          ],
          [
            "uma família {0}",
            [
              [
                "maravilhosa"
              ]
            ]
          ],
          [
            "um pão {0}",
            [
              [
                "maravilhoso"
              ]
            ]
          ]
        ]
      },
      {
        "type": "fill",
        "title": "Complete a oração",
        "minutes": [
          21,
          25
        ],
        "prompt": [
          "Complete a oração sem olhar para cima.",
          "Complete the grace without looking above."
        ],
        "flow": true,
        "items": [
          [
            "{0}, Senhor, por {1} comida e por {2} pessoas {3}. {4}.",
            [
              [
                "obrigado",
                "obrigada"
              ],
              [
                "esta"
              ],
              [
                "estas"
              ],
              [
                "maravilhosas"
              ],
              [
                "amém"
              ]
            ]
          ]
        ]
      },
      {
        "type": "write",
        "title": "Sua oração",
        "minutes": [
          25,
          30
        ],
        "teach": "Have them say each one aloud after writing it.",
        "prompt": [
          "Escreva em português.",
          "Write in Portuguese. There is more than one right answer."
        ],
        "items": [
          [
            "Thank you, Lord, for this family.",
            ""
          ],
          [
            "Thank you, Lord, for these wonderful friends.",
            ""
          ],
          [
            "Thank you, God, for this wonderful day.",
            ""
          ],
          [
            "Agora escreva a sua própria oração.",
            "Now write your own grace."
          ]
        ],
        "examples": [
          "Obrigado, Senhor, por esta família.",
          "Obrigado, Senhor, por estes amigos maravilhosos.",
          "Obrigado, Deus, por este dia maravilhoso.",
          "Senhor, obrigado por esta refeição, por esta família e por estes amigos. Abençoa este alimento. Amém."
        ]
      }
    ]
  }
};

const SECTION_TYPES = `Each section has "type", "title" (in the target language), "minutes": [from, to], and sometimes "teach", plus the fields of its type:
- gloss: "words": [[word, pronunciation, meaning]] for every word of the model text in order, "whole": the whole text in the support language, "steps": [[step in the target language, the same in the support language]] (how to read it: word by word, in chunks, from memory).
- dialogue: "lines": [[speaker, line, the line in the support language or ""]].
- text: "paragraphs": [string], "glossary": [[word, meaning]] (may be empty).
- vocab: "rows": [[word with its article, pronunciation or "", meaning]].
- phrases: "subtitle" (the title in the support language, or ""), "rows": [[phrase, meaning]].
- notes: "notes": [{"head", "text", "support"}]: head is the point ("1. Este ou esta?"), text the rule or examples in the target language, support a short explanation in the support language or "".
- fill: "prompt": [instruction in the target language, the same in the support language or ""], "items": [["text with blanks {0} {1}", [[answers for {0}], [answers for {1}]]]], and "flow": true only for one running text in a single item (like rebuilding the model text). The student types each blank.
- speak: "prompt": [target, support], "items": [[question or task, support-language hint or ""]], "examples": [model answers].
- write: "prompt": [target, support], "items": [[what to write, support-language hint or ""]], "examples": [model answers].`;

/** What the model is told: who the page is for, the level's rule, the format's parts, the page shape and the Thanksgiving example. */
export function lessonpagePrompt(language: LessonLanguage, levelId: LessonLevel, formatId: LessonFormat) {
  const level = LESSON_LEVELS.find((l) => l.id === levelId) ?? LESSON_LEVELS[0];
  const format = LESSON_FORMATS.find((f) => f.id === formatId) ?? LESSON_FORMATS[0];
  const support = language === "English" ? "Portuguese" : "English";
  const target = language === "English" ? "American English" : "Brazilian Portuguese (você, never tu; natural everyday Brazilian usage)";
  const parts = format.parts.map(([type, from, to], i) => `${i + 1}. ${type === "model" ? level.model : type} (${from}–${to} min)`).join("\n");
  const label = language === "English" ? level.name : level.pt;
  return `You build a 30-minute lesson page for one private student of Trevor, who teaches English and Brazilian Portuguese online. Trevor shares the page on his screen in class: the student reads it, types the fill-in answers on it, and does the speaking and writing with him. It has to look and work like the example at the end, his favorite: short, clear and visual, one topic, every part doable in its minutes.

The student is learning ${target}. The support language is ${support}.

Level: ${level.name}. ${level.rule}

Format: ${format.name}. The sections, in this order, with these minutes:
${parts}
Several sections of one type in a row are fine where the level asks for more than one part (the example has three fill sections from 15 to 25); keep the minutes adding up to 30.

What to teach: Trevor's focus when he gives one. Otherwise more practice on what the student has been studying: a point from their class notes or recent mistakes that they still get wrong comes first, then the lessons they just finished. Build on words they already know, and teach one clear point.

Stay inside what the student has covered (Trevor's rule: the page follows the lessons he works on with them). Covered means the lessons they finished, the lessons and topics their mistakes and scores come from, their class notes, their homework and the words in the notebook notes they shared. "Lessons on the site", "Activities topics" and "Flashcard decks" list everything the site has, not what the student has studied: never teach from those lists. Every sentence on the page (dialogue, text, examples, prompts and answers) uses only the tenses, verbs and structures of covered lessons, so a student with no past-tense lesson sees no past tense anywhere. Lean on what they have practiced most; a point they have met only once, or not at all, stays out, or shows up once at most, glossed, never as a blank or a question. When Trevor's focus names something new, that one point is the new part and everything around it stays inside what's covered. With little on file, keep to the present tense and the level's first topics. Where this rule and the level's rule differ (more tenses, longer texts), this rule wins.

The page is a JSON object:
{"language": "${language}", "support": "${support}", "level": "${level.id}", "format": "${format.id}", "eyebrow": "<the format's name in the target language> · ${language === "English" ? "English" : "Português (Brasil)"} · ${label}", "title": "<the topic, in the target language>", "intro": ["<one line on what the student will learn, in the target language>", "<the same in the support language, or \\"\\" at the higher levels>"], "sections": [...]}

${SECTION_TYPES}

Rules:
- Blanks are {0} to {4}, at most five in a line. answers[k] lists every answer that should count for blank k, spelled exactly, accents included. Make each blank have one answer or a few; if many words fit, rewrite the item so one does.
- Pronunciation is a respelling the student can read aloud, with the stressed syllable in capitals, like the example's "oh-bree-GAH-doo" for an English speaker; for a Brazilian learning English, a respelling a Brazilian reads naturally.
- "teach" is one short line in English for Trevor only (what to do or what to watch for), on the sections where it helps; leave it out elsewhere. Nothing else on the page speaks to Trevor.
- Keep the student's personal details (names, places, work, family) off the page: draw on their interests only in general terms.
- No Markdown or HTML inside the strings.

Reply with only one JSON object, {"topic": ..., "goal": ..., "page": {...}}: "topic" names the lesson in 2 to 6 words in the target language (it becomes the plan's title); "goal" is one sentence in English on what the student can say or do by the end. No code fences, nothing before or after the object.

The example (Beginner, Mini-lesson, a student learning Portuguese):
${JSON.stringify(LESSON_EXAMPLE)}`;
}

/** Trevor's focus (may be empty) and what the hub knows about the student, as the message. */
export function lessonpageMessage(focus: string | undefined, context: string | undefined) {
  const parts = [];
  if (focus?.trim()) parts.push(`Focus: ${focus.trim()}`);
  parts.push(`About the student:\n${context?.trim() || "(Nothing on file yet: pick a useful first topic for the level.)"}`);
  return parts.join("\n\n");
}

/** The most a page may weigh (lesson_plans_page_shape allows 200 000 bytes). */
export const LESSON_PAGE_MAX = 150_000;

/**
 * The reply as {topic, goal, page}, or null when it isn't one: the JSON object
 * from the first "{" to the last "}", with a page that has sections. The page's
 * language, level and format are set from the request, whatever the model wrote.
 */
export function parseLessonPage(text: string, want: { language: LessonLanguage; level: LessonLevel; format: LessonFormat }) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const { topic, goal, page } = data as { topic?: unknown; goal?: unknown; page?: unknown };
  if (!page || typeof page !== "object" || Array.isArray(page)) return null;
  const sections = (page as { sections?: unknown }).sections;
  if (!Array.isArray(sections) || !sections.some((s) => s && typeof s === "object" && typeof (s as { type?: unknown }).type === "string")) return null;
  const out = {
    ...(page as Record<string, unknown>),
    language: want.language,
    support: want.language === "English" ? "Portuguese" : "English",
    level: want.level,
    format: want.format,
  };
  if (new TextEncoder().encode(JSON.stringify(out)).length > LESSON_PAGE_MAX) return null;
  const title = typeof (page as { title?: unknown }).title === "string" ? (page as { title: string }).title : "";
  return {
    topic: (typeof topic === "string" && topic.trim() ? topic.trim() : title || "Lesson").slice(0, 120),
    goal: typeof goal === "string" ? goal.trim().slice(0, 500) : "",
    page: out,
  };
}
