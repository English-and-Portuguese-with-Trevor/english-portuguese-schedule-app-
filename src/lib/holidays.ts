import { addDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

/**
 * The post maker's holiday calendar (Trevor, 2027-01-01: "relevant posts that
 * are going to go out the day before and the day of for all major holidays,
 * Brazil and United States"). Every date is worked out from its rule, so it
 * holds for any year: Brazil's from the federal government's list for 2027
 * (Portaria MGI 10.334/2026), the US ones from 5 U.S.C. 6103, plus the big days
 * that aren't days off. `facts` is all the writer may say about one. Pure.
 */
export type Holiday = {
  id: string;
  name: string;
  /** Its name in Portuguese, as people write it. */
  pt: string;
  where: ("br" | "us")[];
  /** A day to remember someone: its posts are calm. */
  quiet?: true;
  on: (year: number) => string;
  /** The lesson whose text has more about it. */
  lesson?: string;
  facts: string;
};
/** One year's day of a holiday; `key` is what a post made for it carries (`social_posts.holiday`). */
export type HolidayDate = { key: string; id: string; name: string; pt: string; where: ("br" | "us")[]; quiet: boolean; before: string; day: string };

const iso = (date: Date) => date.toISOString().slice(0, 10);
const utc = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day));
const after = (day: string, n: number) => iso(addDays(new Date(`${day}T00:00:00Z`), n));
const fixed = (month: number, day: number) => (year: number) => iso(utc(year, month, day));
/** The nth weekday of a month (0 is Sunday); -1 is the last one. */
const nth = (n: number, weekday: number, month: number) => (year: number) => {
  if (n < 0) {
    const end = utc(year, month + 1, 0);
    return after(iso(end), -((end.getUTCDay() - weekday + 7) % 7));
  }
  return after(iso(utc(year, month, 1)), ((weekday - utc(year, month, 1).getUTCDay() + 7) % 7) + 7 * (n - 1));
};
/** Easter Sunday (the Gregorian computus); Carnaval, Good Friday and Corpus Christi count from it. */
export function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(utc(year, Math.floor(n / 31), (n % 31) + 1));
}
const fromEaster = (n: number) => (year: number) => after(easter(year), n);

export const HOLIDAYS: Holiday[] = [
  {
    id: "new-year", name: "New Year's Day", pt: "Ano-Novo", where: ["br", "us"], on: fixed(1, 1),
    facts: `"Feliz ano novo!" is "Happy New Year!": novo comes after ano. Answers: "Pra você também!" (You too!), "Igualmente!" (Same to you!). New Year's Eve is o Réveillon, or a véspera de Ano-Novo; the change of the year is a virada. Many Brazilians wear white on the night, for peace, and at the beach many jump seven waves (pular sete ondas) and make wishes. Fireworks are fogos de artifício. Plans for the year: "Este ano eu vou..." + verb (Este ano eu vou aprender português). January is summer in Brazil.`,
  },
  {
    id: "mlk", name: "Martin Luther King Jr. Day", pt: "Dia de Martin Luther King Jr.", where: ["us"], quiet: true, on: nth(3, 1, 1),
    facts: `A US federal holiday on the third Monday of January, in honor of Dr. Martin Luther King Jr., who led the civil rights movement without violence. Brazil doesn't have this holiday, so explain it: "Hoje é feriado nos Estados Unidos." (Today is a holiday in the US.) His most famous line, "I have a dream", is "Eu tenho um sonho" in Portuguese. Sonho is a dream, sonhar is to dream: "Eu sonho com..." (I dream of...). Um sonho is also a cream-filled doughnut in Brazilian bakeries: leave that joke out on this day. Civil rights: os direitos civis. Equality: a igualdade. Peace: a paz. Justice: a justiça. Many people do volunteer work that day: trabalho voluntário; ajudar is to help.`,
  },
  {
    id: "carnaval", name: "Carnaval", pt: "Carnaval", where: ["br"], on: fromEaster(-47), lesson: "carnaval",
    facts: `The date here is Carnaval Tuesday, a terça-feira de Carnaval, the last big day; the party is already on from the weekend before, so on the day before it's in full swing. Say "Bom Carnaval!" (Have a good Carnaval!). Um bloco is a street party that moves with its band: "Vamos pro bloco?" Curtir or pular Carnaval is to enjoy or celebrate it. Uma fantasia here is a costume (the word can also mean fantasy): "Qual é a sua fantasia?" The day after is a Quarta-feira de Cinzas (Ash Wednesday). It's in February or early March, 47 days before Easter. It isn't a national holiday by law, though most of the country stops. Not everyone goes out: many people travel or rest. Keep it about the party, the music and the costumes, never about bodies.`,
  },
  {
    id: "valentines", name: "Valentine's Day", pt: "Dia de São Valentim", where: ["us"], on: fixed(2, 14),
    facts: `February 14 is an ordinary day for couples in Brazil, often close to Carnaval. Brazil's day for couples is o Dia dos Namorados, on June 12. Valentine's Day is called "Valentine's Day" or "o Dia de São Valentim" there. Namorado and namorada are boyfriend and girlfriend; marido and esposa (or mulher) are husband and wife; namorar is to be dating someone. "Estou com saudade de você." (I miss you.) "Eu te amo." (I love you: serious.) "Gosto muito de você." (I like you a lot: lighter.) "Você é especial." Flowers: flores. Chocolate: chocolate. Meu amor works for a partner, and many people say it kindly to others too.`,
  },
  {
    id: "presidents", name: "Presidents' Day", pt: "Dia dos Presidentes", where: ["us"], on: nth(3, 1, 2),
    facts: `A US federal holiday on the third Monday of February; its name in the law is Washington's Birthday. Brazil doesn't have it. For most people it's a long weekend: um feriado prolongado, or informally um feriadão. "Vou viajar no feriado." (I'm going to travel on the holiday.) "O que você vai fazer no feriado?" "Não trabalho na segunda." (I don't work on Monday.) O presidente, a presidente (presidenta is also used). Aniversário is a birthday. Keep politics and every president of today out of it: use it for long weekend and day off Portuguese.`,
  },
  {
    id: "good-friday", name: "Good Friday", pt: "Sexta-feira Santa", where: ["br"], quiet: true, on: fromEaster(-2),
    facts: `A national holiday in Brazil (Paixão de Cristo), not a US federal one. Santa is holy, so it's "Holy Friday": the name has no "good" in it. Many Catholic families eat fish and no meat that day; bacalhau (salt cod) is the classic. "Hoje a gente não come carne." (We don't eat meat today.) Peixe is fish, both the animal and the food. It's part of a Semana Santa (Holy Week). Some towns stage the story of Christ's death outdoors. It's a serious day for many people, so "Feliz Sexta-feira Santa" sounds off to many; "Uma abençoada Sexta-feira Santa" is a safe wish. "Boa Páscoa" or "Feliz Páscoa" is for the weekend.`,
  },
  {
    id: "easter", name: "Easter", pt: "Páscoa", where: ["br", "us"], on: fromEaster(0),
    facts: `"Feliz Páscoa!" is "Happy Easter!". A Páscoa is feminine. In Brazil the gift is a big hollow chocolate egg, um ovo de Páscoa, wrapped and given to family and children; an egg hunt is much less common than in the US. O coelho da Páscoa is the Easter bunny. Ovo is an egg, and its plural changes sound: ovo has a closed o, ovos an open one. Ovo de colher is half a chocolate egg filled with something creamy, eaten with a spoon. Family lunch: o almoço de Páscoa. "Ganhei um ovo de Páscoa." (I got an Easter egg: ganhar is to get a gift, and to win.)`,
  },
  {
    id: "tiradentes", name: "Tiradentes Day", pt: "Dia de Tiradentes", where: ["br"], on: fixed(4, 21),
    facts: `A national holiday in Brazil on April 21. Tiradentes was Joaquim José da Silva Xavier, part of a plan in Minas Gerais against Portuguese rule, a Inconfidência Mineira; he was executed on April 21, 1792, and became a national hero. His nickname means "tooth puller": tira (pulls, takes out) + dentes (teeth), because he is said to have also worked pulling teeth. Brazilian words made the same way, verb + noun: guarda-chuva (umbrella: guards against rain), guarda-roupa (wardrobe: keeps clothes), abre-latas (can opener), saca-rolhas (corkscrew), quebra-cabeça (puzzle: breaks head). Tirar is to take off or out: tirar foto (take a photo), tirar férias (take a vacation), tirar o sapato (take off your shoes).`,
  },
  {
    id: "may-day", name: "Brazil's Labor Day", pt: "Dia do Trabalho", where: ["br"], on: fixed(5, 1),
    facts: `A national holiday in Brazil on May 1; the US has its own in September. Also called Dia do Trabalhador (Worker's Day). Trabalho is the work, trabalhador the worker, trabalhar to work. "Hoje é feriado, ninguém trabalha." "Eu trabalho com..." (I work in/with...), "Trabalho em casa" (I work from home). "O que você faz?" (What do you do?) asks about a job. Jobs take no article: "Sou professora", never "Sou uma professora" for a plain job. Folga is a day off: "Estou de folga." When a holiday falls near a weekend, people emendar o feriado (join it to the weekend).`,
  },
  {
    id: "mothers", name: "Mother's Day", pt: "Dia das Mães", where: ["br", "us"], on: nth(2, 0, 5),
    facts: `The second Sunday of May in both countries. "Feliz Dia das Mães!": in Portuguese it's the day of the mothers, plural. Mãe is mother, mamãe is mommy; the plural is mães. To talk to her: "Te amo, mãe!", "Obrigado por tudo, mãe!" (a man) or "Obrigada por tudo, mãe!" (a woman). "A minha mãe" or "minha mãe": both are right. "Saudade da minha mãe." (I miss my mom.) Lunch with the whole family is the classic: o almoço de domingo. Be kind to people for whom the day is hard: never say that everyone has a mother to call.`,
  },
  {
    id: "corpus-christi", name: "Corpus Christi", pt: "Corpus Christi", where: ["br"], on: fromEaster(60),
    facts: `A Catholic day on a Thursday, 60 days after Easter Sunday. It isn't a national holiday by law, but the federal government gives the day off and many cities have it as a holiday. In many towns people cover the streets with long carpets of colored sawdust, sand, flowers or coffee grounds (tapetes de serragem) for the procession (a procissão) to walk on. The name is Latin and stays Latin in Portuguese. Since it's always a Thursday, many people also take the Friday: emendar o feriado (join the holiday to the weekend). Um tapete is a rug or carpet; a rua is the street; enfeitar is to decorate.`,
  },
  {
    id: "memorial", name: "Memorial Day", pt: "Memorial Day", where: ["us"], quiet: true, on: nth(-1, 1, 5),
    facts: `A US federal holiday on the last Monday of May, for members of the military who died serving. Brazil has no such day, and the name is usually left in English or explained: "É um dia para lembrar os militares que morreram em serviço." (It's a day to remember the service members who died on duty.) Lembrar is to remember: "lembrar alguém" or "lembrar-se de alguém"; people mostly say "lembrar de". "Em memória de..." is "In memory of...". Homenagear is to honor: "Hoje a gente homenageia..." Nobody says "Happy Memorial Day" in this post. Gratidão is gratitude.`,
  },
  {
    id: "namorados", name: "Brazil's Valentine's Day", pt: "Dia dos Namorados", where: ["br"], on: fixed(6, 12),
    facts: `June 12 in Brazil, the day before the feast of Santo Antônio, who is known there as the matchmaker saint (o santo casamenteiro). "Feliz Dia dos Namorados!" Namorado, namorada: boyfriend, girlfriend. Namorados are people who date, and married couples celebrate too. Stages: ficar (go out or kiss, nothing official), namorar (be a couple), noivar (get engaged), casar (marry). "A gente está namorando." "Quer namorar comigo?" (Will you be my girlfriend or boyfriend?) Namorar takes com in everyday speech: "Ela namora com meu primo." Single: solteiro, solteira. Date, the evening out: um encontro.`,
  },
  {
    id: "juneteenth", name: "Juneteenth", pt: "Juneteenth", where: ["us"], quiet: true, on: fixed(6, 19),
    facts: `A US federal holiday since 2021. On June 19, 1865, in Galveston, Texas, Union soldiers announced that enslaved people there were free, more than two years after the Emancipation Proclamation. The name stays in English in Portuguese; explain it: "É o dia que celebra o fim da escravidão nos Estados Unidos." (It's the day that celebrates the end of slavery in the US.) Don't say slavery ended everywhere that day: the 13th Amendment ended it by law in December 1865. Livre is free as in freedom: "pessoas livres". Grátis, or de graça, is free as in no cost. Never mix the two. Liberdade is freedom. Brazil ended slavery by law on May 13, 1888 (a Lei Áurea), and its own day of Black awareness is November 20. Respectful and warm; it's a day people do celebrate.`,
  },
  {
    id: "fathers-us", name: "Father's Day in the US", pt: "Dia dos Pais nos Estados Unidos", where: ["us"], on: nth(3, 0, 6),
    facts: `The third Sunday of June in the US. In Brazil it's the second Sunday of August, so a Brazilian father won't expect a message in June. Pai is father; papai is daddy; os pais is "the fathers" and also "the parents": "Meus pais moram no Texas" (My parents live in Texas). Parentes are relatives, never parents: a classic false friend. "Te amo, pai!" Be kind to people for whom the day is hard.`,
  },
  {
    id: "sao-joao", name: "São João", pt: "São João", where: ["br"], on: fixed(6, 24), lesson: "festa-junina",
    facts: `June 24, the biggest day of the June festivals (festas juninas), above all in the Northeast, where many cities have the day off; it isn't a national holiday. The night before, a véspera de São João, has the bonfire (a fogueira). Corn is everywhere: milho, pamonha, canjica, bolo de milho. Quentão is a hot spiced drink with alcohol (cachaça, or wine in the South). People dress in checked shirts (camisa xadrez) and straw hats (chapéu de palha) and dance quadrilha, a group dance with a caller; forró is the music. "Viva São João!" Late June is the start of winter, cold mostly in the South and Southeast.`,
  },
  {
    id: "july-4", name: "Independence Day in the US", pt: "Dia da Independência dos Estados Unidos", where: ["us"], on: fixed(7, 4),
    facts: `July 4 in the US. Dates in Portuguese go day first, with de: "quatro de julho", written 4/7, so 7/4 is the seventh of April in Brazil. Brazil's own independence day is September 7. Fogos de artifício or just fogos: fireworks. Um churrasco is the nearest thing to a cookout, though a Brazilian one is beef, sausage and chicken grilled and passed around in pieces as they're ready, rarely burgers. "Os Estados Unidos" is plural and takes os: "Moro nos Estados Unidos." (em + os). Americano or americana; some people say estadunidense.`,
  },
  {
    id: "pais", name: "Father's Day in Brazil", pt: "Dia dos Pais", where: ["br"], on: nth(2, 0, 8),
    facts: `The second Sunday of August in Brazil; the US has it in June. "Feliz Dia dos Pais!" Pai is father, papai is daddy. Os pais can be "the fathers" or "the parents". Padrasto is stepfather (nothing bad in the word), avô is grandfather. "Obrigado por tudo, pai!" (a man), "Obrigada por tudo, pai!" (a woman). "Meu pai é..." + what he's like: engraçado (funny), calmo, trabalhador, carinhoso (affectionate). "Puxei ao meu pai": I take after my dad (puxar a alguém). Lunch or churrasco with the family is common. Be kind to people for whom the day is hard.`,
  },
  {
    id: "labor-us", name: "Labor Day in the US", pt: "Dia do Trabalho nos Estados Unidos", where: ["us"], on: nth(1, 1, 9),
    facts: `The first Monday of September in the US; Brazil's is May 1. For many people it's the last long weekend of summer, while in Brazil September is the end of winter and spring starts later that month. Trabalho is work, emprego is a job, trampo is slang for work. "Estou de folga hoje." (I'm off today.) "Trabalho demais." (I work too much.) "Amanhã eu volto ao trabalho." (I go back to work tomorrow.) Descansar is to rest: "Hoje eu só quero descansar."`,
  },
  {
    id: "independencia", name: "Brazil's Independence Day", pt: "Dia da Independência", where: ["br"], on: fixed(9, 7),
    facts: `September 7, a national holiday, often just called "o Sete de Setembro". In 1822 Dom Pedro, the son of Portugal's king, declared Brazil independent by the Ipiranga stream in São Paulo; the line he's remembered for is "Independência ou morte!" (Independence or death!). He became the country's first emperor. There are military and school parades (desfiles). The flag is a bandeira: verde, amarelo, azul e branco; green and yellow together is "verde e amarelo", and the nickname of a national team shirt is "a amarelinha". "Sou brasileiro", "sou brasileira". Dates: day first, "sete de setembro". Keep today's politics out.`,
  },
  {
    id: "columbus", name: "Columbus Day and Indigenous Peoples' Day", pt: "Dia de Colombo e Dia dos Povos Indígenas", where: ["us"], on: nth(2, 1, 10),
    facts: `The second Monday of October in the US: Columbus Day in federal law, and many states and cities mark Indigenous Peoples' Day. In Portuguese: o Dia de Colombo, o Dia dos Povos Indígenas. In Brazil o Dia dos Povos Indígenas is April 19. Everyday Brazilian Portuguese is full of words from Tupi: abacaxi (pineapple), pipoca (popcorn), jacaré (caiman), mandioca (cassava), capim (grass), tatu (armadillo), Ipanema, Ipiranga. Povo is a people, povos indígenas is the respectful name; "índio" is out of date. Teach the words; take no side on the name of the day.`,
  },
  {
    id: "aparecida", name: "Our Lady of Aparecida and Children's Day", pt: "Nossa Senhora Aparecida e Dia das Crianças", where: ["br"], on: fixed(10, 12),
    facts: `October 12, a national holiday for Brazil's patron saint (a padroeira do Brasil), and Children's Day on the same date. In 1717 fishermen found a small statue of Mary in the Paraíba do Sul river, in São Paulo; the city of Aparecida has one of the biggest churches in the world. For most children it's the day of gifts: "Feliz Dia das Crianças!" Criança is always feminine, also for a boy: "O Pedro é uma criança feliz." Brinquedo is a toy. Brincar is to play (a child, or to joke), jogar is to play a sport or a game, tocar is to play an instrument. "Quando eu era criança..." (When I was a child...).`,
  },
  {
    id: "halloween", name: "Halloween", pt: "Dia das Bruxas", where: ["us"], on: fixed(10, 31),
    facts: `October 31. In Brazil it's called Halloween or o Dia das Bruxas (Witches' Day), mostly at English schools and parties; going door to door isn't a tradition there. "Doces ou travessuras?" is "Trick or treat?": sweets or pranks. October 31 is also o Dia do Saci, official in São Paulo state and some cities, for Saci-Pererê, a boy from folklore with one leg, a red cap and a pipe, who plays tricks. Bruxa is a witch, fantasma a ghost, abóbora a pumpkin, fantasia a costume here (the word can also mean fantasy), medo fear: "Estou com medo" (I'm scared: with fear), "Você tem medo de quê?"`,
  },
  {
    id: "finados", name: "All Souls' Day in Brazil", pt: "Dia de Finados", where: ["br"], quiet: true, on: fixed(11, 2),
    facts: `November 2, a national holiday in Brazil to remember those who died. Finado is a formal word for someone who has died. Families go to the cemetery with flowers, often chrysanthemums, and light candles (velas). It's quiet, not a party like Mexico's Day of the Dead. "Sinto muito." is "I'm sorry" for someone's loss, and "Meus sentimentos." is "My condolences."; "Desculpa" is for something you did, never for a loss. Saudade is missing someone: "Tenho saudade da minha avó" (I miss my grandmother). "Que descanse em paz." (May they rest in peace.) Nobody says "Feliz Dia de Finados".`,
  },
  {
    id: "veterans", name: "Veterans Day", pt: "Dia dos Veteranos", where: ["us"], quiet: true, on: fixed(11, 11),
    facts: `November 11 in the US, for everyone who served in the military, living ones above all. Brazil has no such national holiday. "Obrigado pelo seu serviço" is a word for word "Thank you for your service"; Brazilians will understand it, but it isn't a set phrase there. Obrigado por + noun or verb: por + o = pelo, por + a = pela: "Obrigada pela ajuda" (Thank you for the help), "Obrigado por vir" (Thank you for coming). "Ele serviu no Exército." (He served in the Army.) "Minha avó é veterana." Veterano in Brazil often means an older student at a university.`,
  },
  {
    id: "republica", name: "Republic Day", pt: "Proclamação da República", where: ["br"], on: fixed(11, 15),
    facts: `November 15, a national holiday in Brazil. In 1889 Marshal Deodoro da Fonseca led the move that ended the monarchy, and Brazil became a republic; its last emperor, Dom Pedro II, left for Europe with his family days later. Words: o rei (king), a rainha (queen), o imperador (emperor), o país (country, masculine with an accent) against os pais (parents). Feriado is a public holiday; férias (always plural) is a vacation: "Estou de férias" (I'm on vacation), "Hoje é feriado" (Today is a holiday). Keep today's politics out.`,
  },
  {
    id: "consciencia-negra", name: "Black Awareness Day", pt: "Dia da Consciência Negra", where: ["br"], quiet: true, on: fixed(11, 20),
    facts: `November 20, a national holiday in Brazil since a law of 2023, first held everywhere in 2024. Its full name is Dia Nacional de Zumbi e da Consciência Negra. Zumbi led the Quilombo dos Palmares, a community of people who had escaped slavery, and was killed on November 20, 1695. Um quilombo was such a community; today many quilombola communities, mostly descendants of those people, still exist. Many everyday words in Brazilian Portuguese came from African languages, above all Kimbundu and Kikongo: cafuné (running your fingers through someone's hair), quitanda (a small produce shop), caçula (the youngest child), dengo (affection), samba, quitute (a tasty snack). Negro and negra are the usual respectful words (a cultura negra, a população negra); they mean Black, not the dated English word, and a post doesn't go further into terms for people. Proud and respectful; no jokes.`,
  },
  {
    id: "thanksgiving", name: "Thanksgiving", pt: "Dia de Ação de Graças", where: ["us"], on: nth(4, 4, 11),
    facts: `The fourth Thursday of November in the US. In Portuguese it's "Dia de Ação de Graças", and most Brazilians don't celebrate it: no day off, no turkey. They do have Black Friday sales, with that name. Peru is turkey, and Peru with a capital is the country. In Brazil the turkey comes at Christmas. "Sou grato por..." (a man) and "Sou grata por..." (a woman): I'm grateful for. "Sou grata pela minha família" (por + a = pela). Agradecer is to thank: "Quero agradecer a vocês." "Estou cheio", "estou cheia": I'm full; "Estou satisfeito", "satisfeita" is more polite at someone's table.`,
  },
  {
    id: "christmas", name: "Christmas", pt: "Natal", where: ["br", "us"], on: fixed(12, 25), lesson: "natal",
    facts: `"Feliz Natal!" is "Merry Christmas!". In Brazil the big moment is the night of the 24th, a véspera de Natal: a ceia de Natal is a late family supper, often around midnight, and presents are opened then. Panetone, peru, rabanada (like French toast) and farofa are on the table. It's summer. Papai Noel is Santa Claus. Amigo secreto, or amigo oculto, is Secret Santa. Presente is a gift: "Ganhei um presente" (I got a gift). "Boas festas!" covers Christmas and New Year. Feliz Natal is for everyone, and many also say "Pra você e pra sua família!"`,
  },
];

const dated = ({ id, name, pt, where, quiet, on }: Holiday, year: number): HolidayDate => {
  const day = on(year);
  return { key: `${id}-${year}`, id, name, pt, where, quiet: Boolean(quiet), before: after(day, -1), day };
};

/** Every holiday whose day is still ahead, or today, in Denver, up to `days` away, soonest first. */
export function upcoming(now: Date, days: number): HolidayDate[] {
  const today = formatInTimeZone(now, "America/Denver", "yyyy-MM-dd");
  const year = Number(today.slice(0, 4));
  const last = after(today, days);
  return [year, year + 1, year + 2]
    .flatMap((y) => HOLIDAYS.map((holiday) => dated(holiday, y)))
    .filter(({ day }) => day >= today && day <= last)
    .sort((a, b) => a.day.localeCompare(b.day));
}

export const holidayOf = (id: string) => HOLIDAYS.find((holiday) => holiday.id === id)!;
