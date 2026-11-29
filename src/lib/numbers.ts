/**
 * Text normalisation and spoken-number handling for Hindi / Bhojpuri speech
 * that mixes Devanagari, romanised Hindi and English.
 *
 * Speech-to-text engines disagree on spelling ("वज़न" / "वजन", "पाँच" / "पांच",
 * "सुजन" / "सूजन") and on numbers ("140", "एक सौ चालीस", "one forty"). Every
 * word is therefore reduced to a "skeleton" before it is compared, and every
 * spoken number is turned into a numeric token.
 */

const DEV_DIGITS = "०१२३४५६७८९";

/** NFC, lowercase, Devanagari digits to ASCII, zero-width characters removed. */
export function normalize(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)))
    .replace(/[\u200b-\u200d\ufeff]/g, "");
}

const hasDevanagari = (w: string) => /[\u0900-ॿ]/.test(w);

/**
 * A spelling-tolerant key for a single word. Two spellings of the same word
 * should give the same skeleton; different words should not.
 */
export function skeleton(word: string): string {
  const w = normalize(word);
  if (hasDevanagari(w)) {
    return w
      .replace(/\u093c/g, "") // nukta: ज़ → ज, ड़ → ड
      .replace(/[\u0901\u0902\u0903]/g, "") // chandrabindu, anusvara, visarga
      .replace(/\u0940/g, "\u093f") // ी → ि
      .replace(/\u0942/g, "\u0941") // ू → ु
      .replace(/ई/g, "इ") // ई → इ
      .replace(/ऊ/g, "उ") // ऊ → उ
      .replace(/ऑ/g, "आ") // ऑ → आ
      .replace(/\u0949/g, "\u093e") // ॉ → ा
      .replace(/[नम]\u094d(?=[क-ह])/g, "") // न्द → द, so पन्द्रह = पंद्रह
      .replace(/ट\u094dठ/g, "ठ") // ट्ठ → ठ
      .replace(/च\u094dछ/g, "छ") // च्छ → छ
      .replace(/([क-ह])\u094d\1/g, "$1"); // doubled consonant
  }
  return w
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ph/g, "f")
    .replace(/([a-z])\1+/g, "$1");
}

type NumEntry = { value: number; eng?: boolean };

/**
 * Hindi cardinals 0–99 are irregular, so each one is listed, with the regional
 * and Bhojpuri forms a recogniser may write ("पिचानवे" for 95, "दू" for 2).
 */
const DEVANAGARI_NUMBERS: [number, ...string[]][] = [
  [0, "शून्य", "जीरो"],
  [1, "एक", "एगो"], [2, "दो", "दू"], [3, "तीन"], [4, "चार"], [5, "पांच"],
  [6, "छह", "छः", "छे", "छै", "छव"], [7, "सात"], [8, "आठ"], [9, "नौ", "नव"], [10, "दस"],
  [11, "ग्यारह", "इग्यारह"], [12, "बारह"], [13, "तेरह"], [14, "चौदह"],
  [15, "पंद्रह"], [16, "सोलह"], [17, "सत्रह", "सतरह"], [18, "अठारह", "अट्ठारह"],
  [19, "उन्नीस"], [20, "बीस"],
  [21, "इक्कीस"], [22, "बाईस"], [23, "तेईस"], [24, "चौबीस"], [25, "पच्चीस"],
  [26, "छब्बीस"], [27, "सत्ताईस"], [28, "अट्ठाईस"], [29, "उनतीस", "उन्तीस"], [30, "तीस"],
  [31, "इकतीस", "इकत्तीस"], [32, "बत्तीस"], [33, "तैंतीस", "तेंतीस"], [34, "चौंतीस"],
  [35, "पैंतीस"], [36, "छत्तीस"], [37, "सैंतीस"], [38, "अड़तीस", "अठतीस"],
  [39, "उनतालीस", "उन्तालीस", "उनचालीस"], [40, "चालीस"],
  [41, "इकतालीस"], [42, "बयालीस", "ब्यालीस"], [43, "तैंतालीस", "तिरतालीस", "तिरालीस", "तेतालीस"],
  [44, "चवालीस", "चौवालीस"], [45, "पैंतालीस"], [46, "छियालीस", "छयालीस"], [47, "सैंतालीस"],
  [48, "अड़तालीस", "अठतालीस"], [49, "उनचास", "उनंचास", "उनपचास"], [50, "पचास"],
  [51, "इक्यावन", "इक्कावन", "इकावन"], [52, "बावन"], [53, "तिरपन", "तिरेपन"], [54, "चौवन", "चौअन"], [55, "पचपन"],
  [56, "छप्पन"], [57, "सत्तावन"], [58, "अट्ठावन"], [59, "उनसठ"], [60, "साठ"],
  [61, "इकसठ"], [62, "बासठ"], [63, "तिरसठ", "तिरेसठ"], [64, "चौंसठ"], [65, "पैंसठ"],
  [66, "छियासठ", "छयासठ", "छाछठ"], [67, "सड़सठ", "सरसठ"], [68, "अड़सठ"], [69, "उनहत्तर"], [70, "सत्तर"],
  [71, "इकहत्तर", "इकत्तर"], [72, "बहत्तर"], [73, "तिहत्तर"], [74, "चौहत्तर"], [75, "पचहत्तर", "पिचहत्तर"],
  [76, "छिहत्तर", "छियत्तर"], [77, "सतहत्तर", "सतत्तर"], [78, "अठहत्तर", "अठत्तर"], [79, "उनासी", "उन्यासी"], [80, "अस्सी"],
  [81, "इक्यासी", "इकासी"], [82, "बयासी"], [83, "तिरासी"], [84, "चौरासी"], [85, "पचासी", "पिचासी"],
  [86, "छियासी", "छयासी"], [87, "सत्तासी"], [88, "अट्ठासी"], [89, "नवासी"], [90, "नब्बे"],
  [91, "इक्यानवे", "इक्यानबे", "इकानवे"], [92, "बानवे", "बानबे"], [93, "तिरानवे", "तिरानबे"],
  [94, "चौरानवे", "चौरानबे"], [95, "पंचानवे", "पंचानबे", "पिचानवे", "पिचानबे", "पिच्यानवे"], [96, "छियानवे", "छियानबे", "छयानवे"],
  [97, "सत्तानवे", "सत्तानबे"], [98, "अट्ठानवे", "अट्ठानबे"], [99, "निन्यानवे", "निन्यानबे", "निन्नानवे"],
];

/** The same numbers as people type them in Roman letters. */
const ROMAN_NUMBERS: [number, ...string[]][] = [
  [1, "ek"], [2, "do"], [3, "teen", "tin"], [4, "char"], [5, "paanch", "panch"],
  [6, "chhah", "chhe", "cheh"], [7, "saat"], [8, "aath"], [9, "nau"], [10, "das", "dus"],
  [11, "gyarah"], [12, "barah"], [13, "terah"], [14, "chaudah"], [15, "pandrah"],
  [16, "solah"], [17, "satrah"], [18, "atharah"], [19, "unnis"], [20, "bees"],
  [21, "ikkis"], [22, "bais", "baees"], [23, "teis", "teyis"], [24, "chaubis"],
  [25, "pachis", "pachchis"], [26, "chhabbis"], [27, "sattais", "sattaees"],
  [28, "atthais", "athais"], [29, "untis", "unatis"], [30, "tees"],
  [31, "ikattis", "iktis"], [32, "battis"], [33, "taintis", "tentis"], [34, "chauntis"],
  [35, "paintis", "pentis"], [36, "chhattis"], [37, "saintis", "sentis"],
  [38, "adtis", "artis"], [39, "untalis", "unatalis"], [40, "chalis"],
  [41, "iktalis", "ikatalis"], [42, "bayalis"], [43, "taintalis", "tentalis"],
  [44, "chavalis", "chauvalis"], [45, "paintalis", "pentalis"], [46, "chhiyalis"],
  [47, "saintalis", "sentalis"], [48, "adtalis", "artalis"], [49, "unchas"], [50, "pachas"],
  [51, "ikyavan"], [52, "bavan"], [53, "tirpan", "tirepan"], [54, "chauvan", "chovan"],
  [55, "pachpan"], [56, "chhappan"], [57, "sattavan"], [58, "atthavan", "athavan"],
  [59, "unsath"], [60, "saath"],
  [61, "iksath"], [62, "basath"], [63, "tirsath"], [64, "chaunsath", "chausath"],
  [65, "painsath", "pensath"], [66, "chhiyasath"], [67, "sadsath", "sarsath"],
  [68, "adsath", "arsath"], [69, "unhattar"], [70, "sattar"],
  [71, "ikhattar"], [72, "bahattar"], [73, "tihattar"], [74, "chauhattar"],
  [75, "pachhattar", "pachattar"], [76, "chhihattar"], [77, "sathattar", "satattar"],
  [78, "athhattar", "athattar"], [79, "unasi", "unyasi"], [80, "assi"],
  [81, "ikyasi"], [82, "bayasi"], [83, "tirasi"], [84, "chaurasi"], [85, "pachasi"],
  [86, "chhiyasi"], [87, "sattasi"], [88, "atthasi", "athasi"], [89, "navasi"],
  [90, "nabbe", "nabbey"],
  [91, "ikyanve", "ikyanave"], [92, "banve", "banave"], [93, "tiranve", "tiranave"],
  [94, "chauranve", "chauranave"], [95, "panchanve", "pachanve", "panchanave"],
  [96, "chhiyanve"], [97, "sattanve", "sattanave"], [98, "atthanve", "athanve"],
  [99, "ninyanve", "ninyanave"],
];

/** English number words, plus how they look when written in Devanagari. */
const ENGLISH_NUMBERS: [number, ...string[]][] = [
  [0, "zero"], [1, "one", "वन"], [2, "two", "टू"], [3, "three", "थ्री"],
  [4, "four", "फोर"], [5, "five", "फाइव"], [6, "six", "सिक्स"], [7, "seven", "सेवन"],
  [8, "eight", "एट"], [9, "nine", "नाइन"], [10, "ten", "टेन"], [11, "eleven", "इलेवन"],
  [12, "twelve", "ट्वेल्व"], [13, "thirteen"], [14, "fourteen"], [15, "fifteen"],
  [16, "sixteen"], [17, "seventeen"], [18, "eighteen"], [19, "nineteen"],
  [20, "twenty", "ट्वेंटी"], [30, "thirty", "थर्टी"], [40, "forty", "fourty", "फोर्टी"],
  [50, "fifty", "फिफ्टी"], [60, "sixty", "सिक्सटी"], [70, "seventy", "सेवंटी"],
  [80, "eighty", "एटी"], [90, "ninety", "नाइंटी"],
];

const ORDINALS: [number, ...string[]][] = [
  [1, "पहला", "पहले", "पहली", "पहिला", "pehla", "pahla", "pehle", "first"],
  [2, "दूसरा", "दूसरे", "दूसरी", "dusra", "doosra", "dusre", "second"],
  [3, "तीसरा", "तीसरे", "तीसरी", "tisra", "teesra", "tisre", "third"],
  [4, "चौथा", "चौथे", "चौथी", "chautha", "chauthe", "chotha", "fourth"],
  [5, "पांचवां", "पांचवें", "पांचवीं", "panchva", "paanchwa", "panchvan", "panchve", "fifth"],
  [6, "छठा", "छठे", "छठी", "छठवां", "छठवें", "chhatha", "chhathe", "chhathva", "sixth"],
  [7, "सातवां", "सातवें", "सातवीं", "सतवां", "satva", "saatwa", "saatvan", "saatwe", "seventh"],
  [8, "आठवां", "आठवें", "आठवीं", "अठवां", "athva", "aathwa", "aathvan", "aathwe", "eighth"],
  [9, "नौवां", "नौवें", "नौवीं", "नवां", "नवें", "nauva", "nauwa", "nauvan", "nava", "nauve", "ninth"],
];

const NUMBER_WORDS = new Map<string, NumEntry>();
for (const [value, ...words] of DEVANAGARI_NUMBERS) for (const w of words) NUMBER_WORDS.set(skeleton(w), { value });
for (const [value, ...words] of ROMAN_NUMBERS) for (const w of words) NUMBER_WORDS.set(skeleton(w), { value });
for (const [value, ...words] of ENGLISH_NUMBERS) for (const w of words) NUMBER_WORDS.set(skeleton(w), { value, eng: true });

const ORDINAL_WORDS = new Map<string, number>();
for (const [value, ...words] of ORDINALS) for (const w of words) ORDINAL_WORDS.set(skeleton(w), value);

const setOf = (...words: string[]) => new Set(words.map(skeleton));
const HUNDRED = setOf("सौ", "सै", "sau", "hundred", "हंड्रेड");
const HALF_MORE = setOf("साढ़े", "साढे", "sadhe", "saadhe"); // साढ़े बावन = 52.5
const POINT = setOf("पॉइंट", "पाइंट", "पोइंट", "प्वाइंट", "point", "दशमलव", "dashamlav");
const AND = setOf("और", "and", "aur");
const FRACTIONS = new Map<string, number>([
  [skeleton("डेढ़"), 1.5], [skeleton("dedh"), 1.5],
  [skeleton("ढाई"), 2.5], [skeleton("dhai"), 2.5],
]);

/** One unit of the token stream the parser works on. */
export type Tok =
  /** A number, however it was said. `from`/`to` index into `words`. */
  | { kind: "num"; value: number; ordinal?: boolean; digits?: string; from: number; to: number }
  /** A slash or dash written between two numbers, as in "140/95". */
  | { kind: "sep"; from: number; to: number }
  /** A clause break: comma, full stop, danda. */
  | { kind: "brk"; from: number; to: number }
  | { kind: "word"; skel: string; raw: string; from: number; to: number };

export interface Tokenized {
  /** The transcript split into words, exactly as heard. */
  words: string[];
  toks: Tok[];
}

type Pre =
  | { t: "num"; value: number; eng?: boolean; ordinal?: boolean; digits?: string; i: number }
  | { t: "hundred" | "half" | "point" | "sep" | "brk"; i: number }
  | { t: "word"; skel: string; raw: string; i: number };

/** Marks a clause break in `words`. */
export const BREAK = "‖";

function splitWords(text: string): string[] {
  return text
    .normalize("NFC")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/["“”‘’'()\[\]{}…]+/g, " ")
    // "B.P." is an abbreviation, not two sentences
    .replace(/(?<=(?:^|[^a-zA-Z])[a-zA-Z])\./g, " ")
    // a dot, dash or slash only survives between two digits
    .replace(/(?<![0-9०-९])[.\/\-–—]|[.\/\-–—](?![0-9०-९])/g, (m) => (m === "." ? ` ${BREAK} ` : " "))
    .replace(/[,;:!?।|]+/g, ` ${BREAK} `)
    .split(/\s+/)
    .filter(Boolean);
}

function preTokens(words: string[]): Pre[] {
  const pre: Pre[] = [];
  words.forEach((raw, i) => {
    if (raw === BREAK) return void pre.push({ t: "brk", i });
    const n = normalize(raw);
    let m: RegExpMatchArray | null;
    if ((m = n.match(/^(\d{1,3})[\/\-–](\d{1,3})$/))) {
      pre.push({ t: "num", value: Number(m[1]), digits: m[1], i }, { t: "sep", i }, { t: "num", value: Number(m[2]), digits: m[2], i });
    } else if (/^\d+(\.\d+)?$/.test(n)) {
      pre.push({ t: "num", value: Number(n), digits: n, i });
    } else if ((m = n.match(/^(\d+(?:\.\d+)?)(kgs?|किलो|केजी)$/))) {
      pre.push({ t: "num", value: Number(m[1]), digits: m[1], i }, { t: "word", skel: skeleton("kg"), raw, i });
    } else if ((m = n.match(/^(\d)(st|nd|rd|th|वां|वा|वाँ|वें|वीं|वे)$/))) {
      pre.push({ t: "num", value: Number(m[1]), ordinal: true, i });
    } else {
      const skel = skeleton(n);
      const num = NUMBER_WORDS.get(skel);
      const ord = ORDINAL_WORDS.get(skel);
      const frac = FRACTIONS.get(skel);
      if (num) pre.push({ t: "num", value: num.value, eng: num.eng, i });
      else if (ord !== undefined) pre.push({ t: "num", value: ord, ordinal: true, i });
      else if (frac !== undefined) pre.push({ t: "num", value: frac, i });
      else if (HUNDRED.has(skel)) pre.push({ t: "hundred", i });
      else if (HALF_MORE.has(skel)) pre.push({ t: "half", i });
      else if (POINT.has(skel)) pre.push({ t: "point", i });
      else pre.push({ t: "word", skel, raw, i });
    }
  });
  return pre;
}

/** Joins number words into single numbers: "एक सौ चालीस" → 140, "नौ पॉइंट पांच" → 9.5. */
function mergeNumbers(pre: Pre[]): Tok[] {
  type Num = Extract<Pre, { t: "num" }>;
  const out: Tok[] = [];
  const cardinal = (p: Pre | undefined): Num | null => (p && p.t === "num" && !p.ordinal ? p : null);
  const engTens = (p: Num) => !!p.eng && p.value >= 20 && p.value % 10 === 0;
  let k = 0;
  while (k < pre.length) {
    const p = pre[k];
    const head = cardinal(p);
    const afterHalf = p.t === "half" ? cardinal(pre[k + 1]) : null;
    if (afterHalf) {
      out.push({ kind: "num", value: afterHalf.value + 0.5, from: p.i, to: afterHalf.i }); // साढ़े बावन
      k += 2;
      continue;
    }
    if (p.t === "hundred" || head) {
      const from = p.i;
      let to = p.i;
      let value = 100;
      let hundreds = !head;
      let lastEngTens = false;
      let digits = head?.digits;
      k++;
      if (head) {
        value = head.value;
        lastEngTens = engTens(head);
        const next = pre[k];
        const nextNum = cardinal(next);
        const smallWord = !head.digits && ((Number.isInteger(value) && value >= 1 && value <= 9) || value === 1.5 || value === 2.5);
        if (smallWord && next?.t === "hundred") {
          value *= 100; // दो सौ, डेढ़ सौ
          hundreds = true;
          to = next.i;
          k++;
        } else if (head.eng && value >= 1 && value <= 9 && nextNum?.eng && nextNum.value >= 10 && nextNum.value <= 99) {
          value = value * 100 + nextNum.value; // "one forty" → 140
          lastEngTens = engTens(nextNum);
          to = nextNum.i;
          k++;
        }
      }
      if (hundreds) {
        digits = undefined;
        const maybeAnd = pre[k];
        const afterAnd = cardinal(pre[k + 1]);
        if (maybeAnd?.t === "word" && AND.has(maybeAnd.skel) && afterAnd && afterAnd.value < 100) k++; // "one hundred and twenty"
        const next = cardinal(pre[k]);
        if (next && Number.isInteger(next.value) && next.value < 100) {
          value += next.value; // एक सौ चालीस
          lastEngTens = engTens(next);
          to = next.i;
          k++;
        }
      }
      const unit = cardinal(pre[k]);
      if (lastEngTens && unit?.eng && unit.value >= 1 && unit.value <= 9) {
        value += unit.value; // "ninety five"
        to = unit.i;
        k++;
        digits = undefined;
      }
      const frac = pre[k]?.t === "point" ? cardinal(pre[k + 1]) : null;
      if (frac && Number.isInteger(frac.value)) {
        value = Number(`${value}.${frac.value}`); // नौ पॉइंट पांच
        to = frac.i;
        k += 2;
        digits = undefined;
      }
      out.push({ kind: "num", value, digits, from, to });
      continue;
    }
    if (p.t === "num") out.push({ kind: "num", value: p.value, ordinal: true, from: p.i, to: p.i });
    else if (p.t === "sep") out.push({ kind: "sep", from: p.i, to: p.i });
    else if (p.t === "brk") out.push({ kind: "brk", from: p.i, to: p.i });
    else if (p.t === "word") out.push({ kind: "word", skel: p.skel, raw: p.raw, from: p.i, to: p.i });
    // a stray "सौ", "पॉइंट" or "साढ़े" with nothing to attach to is dropped
    k++;
  }
  return out;
}

export function tokenize(text: string): Tokenized {
  const words = splitWords(text);
  return { words, toks: mergeNumbers(preTokens(words)) };
}

/** The words a token (or a run of tokens) came from, exactly as heard. */
export function sourceText(words: string[], from: number, to: number): string {
  return words
    .slice(from, to + 1)
    .filter((w) => w !== BREAK)
    .join(" ");
}

const HINDI_ORDINALS = ["", "पहला", "दूसरा", "तीसरा", "चौथा", "पांचवां", "छठा", "सातवां", "आठवां", "नौवां"];
const ENGLISH_ORDINALS = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

export const hindiOrdinal = (n: number) => HINDI_ORDINALS[n] ?? String(n);
export const englishOrdinal = (n: number) => ENGLISH_ORDINALS[n] ?? String(n);
