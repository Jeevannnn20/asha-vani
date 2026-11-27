/**
 * Turns the literal transcript of what an ASHA said into visit fields.
 *
 * This is rule-based on purpose: the same words always give the same record,
 * nothing is guessed, and it runs with no API key. It works on the transcript
 * exactly as heard, never on a "cleaned" rewrite.
 *
 *   "सुनीता देवी, सातवां महीना, बीपी 140 बाय 95, वजन 52 किलो, पैर में सूजन है"
 *     → months 7, BP 140/95, weight 52, swelling: true
 */
import { BREAK, skeleton, sourceText, tokenize, type Tok } from "./numbers";
import { VALID_RANGES, type DangerSign, type SourceKey, type TdDose, type VisitFields } from "./types";

/** The field the app has just asked about, so a bare "बावन" can be understood. */
export type ExpectField = "months" | "bp" | "weight" | "hb" | "iron";

export interface Extraction {
  fields: Partial<Omit<VisitFields, "danger">>;
  /** Only the danger signs she mentioned: true = present, false = she said it is absent. */
  danger: Partial<Record<DangerSign, boolean>>;
  /** The exact words each value came from. */
  sources: Partial<Record<SourceKey, string>>;
  /** Values that were heard but are impossible, with the words they came from. */
  invalid: Partial<Record<"months" | "bp" | "weight" | "hb", string>>;
  /** "हाँ, सही है" or "नहीं, गलत है", when nothing else was said. */
  intent: "affirm" | "deny" | null;
  /** She said there is no problem at all ("कोई तकलीफ नहीं"). */
  noDangerSaid: boolean;
  /** The transcript as words, for matching the woman's name. */
  words: string[];
}

// ---------------------------------------------------------------- vocabulary

const W = (...words: string[]) => new Set(words.map(skeleton));

const MONTH = W("महीना", "महीने", "महीनों", "माह", "मंथ", "month", "months", "mahina", "mahine");
const WEEK = W("हफ्ता", "हफ्ते", "हफ्तों", "सप्ताह", "week", "weeks", "hafta", "hafte");
const DAY = W("दिन", "दिनों", "din", "day", "days");
const DATE = W("तारीख", "tarikh", "tareekh");
const AFTER = W("बाद", "baad", "later");
const SINCE = W("से", "se", "तक", "tak", "since");
const NEXT = W("अगले", "अगला", "अगली", "agle", "agla", "agli", "next");
const KG = W("किलो", "किलोग्राम", "केजी", "kg", "kgs", "kilo", "kilos", "kilogram");
const GRAM = W("ग्राम", "gram", "grams", "gm");
const BY = W("बाय", "बाई", "बाइ", "by", "बटा", "बटे", "पर", "upon", "अपॉन", "स्लैश", "slash");
const BLOOD = W("खून", "khoon", "khun", "blood", "ब्लड");
const CONJ = W("और", "या", "व", "एवं", "and", "aur", "ya");
const NEG = W("नहीं", "नाही", "नाहीं", "ना", "न", "नइखे", "नइखी", "नईखे", "मत", "नो", "no", "not", "nahi", "nahin", "nai", "nhi", "na", "naikhe");
/** "ना" at the end of "सूजन है ना" is a question tag, not a denial. */
const WEAK_NEG = W("ना", "न", "na");
const COPULA = W("है", "हैं", "बा", "बाटे", "hai", "hain", "ba");
const PRE_NEG = W("ना", "न", "नो", "no", "na", "बिना");
const WRONG = W("गलत", "galat", "wrong", "बदलो", "बदलना", "badlo");
const AFFIRM = W("हां", "हा", "जी", "सही", "ठीक", "बिल्कुल", "दर्ज", "सेव", "ओके", "yes", "haan", "han", "ha", "ji", "sahi", "theek", "thik", "correct", "ok", "okay", "save");
const FILLER = W("है", "हैं", "था", "थी", "थे", "बा", "रहा", "रही", "तो", "भी", "किलो", "केजी", "kg", "kilo", "ग्राम", "gram", "hai", "tha", "thi");
const STOPPED = W("खत्म", "खतम", "बंद", "khatam", "band", "finished", "stopped");
const STOPPED_PREFIX = ["छोड", "भुल", "chhod", "chod", "bhul"].map(skeleton);
const BOOSTER = W("बूस्टर", "booster");
const REDUCED = W("कम", "कमती", "बंद", "धीमा", "धीमी", "kam", "band", "less", "reduced");
const FINE = W("ठीक", "सही", "अच्छा", "अच्छी", "बढ़िया", "खूब", "नॉर्मल", "normal", "theek", "thik", "sahi", "fine");
const ANY = W("कोई", "कौनो", "कोनो", "कुछ", "koi", "kono", "kauno", "any");
const PROBLEM = W("तकलीफ", "परेशानी", "दिक्कत", "खतरा", "खतरे", "लक्षण", "समस्या", "शिकायत", "प्रॉब्लम", "taklif", "pareshani", "dikkat", "problem", "khatra");
const HEAD = W("सिर", "सर", "माथा", "माथे", "कपार", "मूड़ी", "मूड़", "sir", "sar", "head", "matha");
const PAIN_PREFIX = ["दर्द", "बथ", "पीड़ा", "दुख", "फट", "dard", "ache", "pain"].map(skeleton);
const LIMB = W("पैर", "पैरों", "पांव", "गोड़", "हाथ", "हाथों", "चेहरा", "चेहरे", "मुंह", "pair", "paon", "hath", "chehra");
const SWELL_PREFIX = ["फूल", "फुल", "phool", "phul"].map(skeleton);
const EYE_PREFIX = ["आंख", "aankh", "ankh"].map(skeleton);
const DARK = W("अंधेरा", "अंधियारा", "andhera");
const BABY = W("बच्चा", "बच्चे", "शिशु", "बेबी", "लइका", "लईका", "बचवा", "baby", "bachcha", "bachche");
const MOVE_PREFIX = ["हिल", "घूम", "डोल", "hil", "ghum"].map(skeleton);
const MOVE_WORD = W("हलचल", "हरकत", "मूवमेंट", "movement", "halchal", "harkat");

type Concept =
  | "iron" | "bleeding" | "hb" | "bp" | "weight" | "td" | "noDanger"
  | "swelling" | "headache" | "blurredVision" | "fever" | "reducedMovement";

interface Pattern { parts: { s: string; prefix: boolean }[] }

const phrases = (...list: string[]): Pattern[] =>
  list
    .map((phrase) => ({
      parts: phrase.trim().split(/\s+/).map((t) =>
        t.endsWith("*") ? { s: skeleton(t.slice(0, -1)), prefix: true } : { s: skeleton(t), prefix: false },
      ),
    }))
    .sort((a, b) => b.parts.length - a.parts.length);

/** Checked in this order at every position, so "खून की गोली" is iron, not bleeding. */
const PHRASES: [Concept, Pattern[], fixed?: boolean][] = [
  ["iron", phrases(
    "आयरन की गोली", "आयरन की दवा", "आयरन गोली", "आयरन", "आइरन", "आयरण", "आईएफए", "आई एफ ए",
    "खून की गोली", "खून बढ़ाने की गोली", "खून वाली गोली", "लाल गोली", "फोलिक",
    "iron ki goli", "iron", "ifa", "khoon ki goli", "lal goli",
  )],
  ["bleeding", phrases(
    "ब्लीडिंग", "रक्तस्राव", "स्पॉटिंग", "खून के धब्बे", "खून का धब्बा",
    "खून आ", "खून आया", "खून आता", "खून आती", "खून आना", "खून आने", "खून आइल", "खून आवत", "खून आवता",
    "खून बह*", "खून गिर*", "खून निकल*", "खून पड़*", "खून जा", "खून जाता", "खून जाना", "खून जात",
    "bleeding", "spotting", "khoon aa", "khun aa", "khoon beh*", "khoon gir*",
  )],
  ["hb", phrases("हीमोग्लोबिन", "हेमोग्लोबिन", "एचबी", "एच बी", "hemoglobin", "haemoglobin", "hb", "h b")],
  ["bp", phrases("बीपी", "बी पी", "वीपी", "ब्लड प्रेशर", "ब्लडप्रेशर", "प्रेशर", "रक्तचाप", "bp", "b p", "blood pressure", "pressure")],
  ["weight", phrases("वजन", "वेट", "तौल", "weight", "wajan", "vajan", "wazan")],
  ["td", phrases("टीटी", "टी टी", "टीडी", "टी डी", "टिटनेस", "टेटनस", "टिटनस", "टीका", "सुई", "इंजेक्शन", "tt", "t t", "td", "t d", "tetanus", "tika", "injection")],
  ["noDanger", phrases("सब ठीक", "सब कुछ ठीक", "सब बढ़िया", "सब नॉर्मल", "sab theek", "sab thik", "sab kuch theek", "all fine")],
  ["swelling", phrases("सूजन", "सूजा", "सूजे", "सूजी", "सूजल", "सूज", "सूजने", "sujan", "soojan", "swelling")],
  ["headache", phrases("सिरदर्द", "सरदर्द", "हेडेक", "headache", "sirdard", "sardard")],
  ["blurredVision", phrases("धुंधला", "धुंधली", "धुंधले", "धुंधलापन", "dhundhla", "dhundla", "dhundhli", "blurred", "blurry", "blur")],
  // these already contain the "not", so a later "नहीं" must not flip them
  ["blurredVision", phrases("दिखाई नहीं", "कम दिखाई", "दिखाई कम", "कम दिख*", "साफ नहीं दिख*", "ठीक से नहीं दिख*"), true],
  ["fever", phrases("बुखार", "बोखार", "फीवर", "ज्वर", "bukhar", "bukhaar", "fever")],
];

const DANGER: ReadonlySet<Concept> = new Set(["swelling", "headache", "blurredVision", "bleeding", "fever", "reducedMovement"]);

interface Hit { c: Concept; at: number; len: number; fixed?: boolean }

const isWord = (t: Tok | undefined, set: Set<string>): boolean => !!t && t.kind === "word" && set.has(t.skel);
const hasPrefix = (t: Tok | undefined, prefixes: string[]): boolean =>
  !!t && t.kind === "word" && prefixes.some((p) => t.skel.startsWith(p));
const isCardinal = (t: Tok | undefined): t is Extract<Tok, { kind: "num" }> => !!t && t.kind === "num" && !t.ordinal;

function matchAt(toks: Tok[], at: number, list: Pattern[]): number {
  for (const pattern of list) {
    const ok = pattern.parts.every((part, j) => {
      const t = toks[at + j];
      return !!t && t.kind === "word" && (part.prefix ? t.skel.startsWith(part.s) : t.skel === part.s);
    });
    if (ok) return pattern.parts.length;
  }
  return 0;
}

function findHits(toks: Tok[]): Hit[] {
  const hits: Hit[] = [];
  const covered = (c: Concept, from: number, to: number) =>
    hits.some((h) => h.c === c && h.at <= to && from <= h.at + h.len - 1);

  for (let i = 0; i < toks.length; ) {
    let len = 0;
    for (const [c, list, fixed] of PHRASES) {
      len = matchAt(toks, i, list);
      if (len) {
        hits.push({ c, at: i, len, fixed });
        break;
      }
    }
    i += len || 1;
  }

  /** Two words that mean something together even with a few words between them. */
  const pairs = (c: Concept, first: (t: Tok) => boolean, second: (t: Tok) => boolean, gap: number) => {
    toks.forEach((t, i) => {
      if (!first(t)) return;
      for (let j = i + 1; j <= i + 1 + gap && j < toks.length; j++) {
        if (toks[j].kind === "brk") break;
        if (second(toks[j])) {
          if (!covered(c, i, j)) hits.push({ c, at: i, len: j - i + 1 });
          break;
        }
      }
    });
  };
  pairs("headache", (t) => isWord(t, HEAD), (t) => hasPrefix(t, PAIN_PREFIX), 3); // सिर में बहुत दर्द
  pairs("swelling", (t) => isWord(t, LIMB), (t) => hasPrefix(t, SWELL_PREFIX), 2); // पैर फूल गए
  pairs("blurredVision", (t) => hasPrefix(t, EYE_PREFIX), (t) => isWord(t, DARK), 4); // आंखों के आगे अंधेरा
  pairs("reducedMovement", (t) => isWord(t, BABY), (t) => hasPrefix(t, MOVE_PREFIX), 4); // बच्चा कम हिल रहा
  toks.forEach((t, i) => {
    if (isWord(t, MOVE_WORD) && !covered("reducedMovement", i, i)) hits.push({ c: "reducedMovement", at: i, len: 1 });
  });

  // "कोई तकलीफ नहीं है": any + problem word + a "no" close by
  toks.forEach((t, i) => {
    if (!isWord(t, PROBLEM)) return;
    let from = -1;
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) if (isWord(toks[j], ANY)) from = j;
    if (from < 0) return;
    for (let j = i + 1; j <= i + 3 && j < toks.length; j++) {
      if (toks[j].kind === "brk") break;
      if (isWord(toks[j], NEG)) return void hits.push({ c: "noDanger", at: from, len: j - from + 1 });
    }
  });

  return hits.sort((a, b) => a.at - b.at);
}

// ------------------------------------------------------------------- helpers

/** Where the words that belong to this hit stop: the next concept, or `max` tokens on. */
function scopeEnd(toks: Tok[], hits: Hit[], hit: Hit, max: number): number {
  const start = hit.at + hit.len;
  const next = hits.find((h) => h.at >= start);
  return Math.min(toks.length, start + max, next ? next.at : Infinity);
}

/** Is this "no" really a denial? "सूजन है ना" ends in a question tag, not a denial. */
function denies(toks: Tok[], j: number): boolean {
  const t = toks[j];
  if (!isWord(t, NEG)) return false;
  return !(t.kind === "word" && WEAK_NEG.has(t.skel) && isWord(toks[j - 1], COPULA));
}

function isNegated(toks: Tok[], hits: Hit[], hit: Hit): boolean {
  if (hit.fixed) return false;
  const start = hit.at + hit.len;
  // "सूजन और सिर दर्द नहीं है": the "नहीं" covers both
  if (isWord(toks[start], CONJ)) {
    const partner = hits.find((h) => h.at === start + 1 && DANGER.has(h.c));
    if (partner) return isNegated(toks, hits, partner);
  }
  if (isWord(toks[hit.at - 1], PRE_NEG)) return true; // "ना सूजन है, ना बुखार"
  const end = scopeEnd(toks, hits, hit, 6);
  for (let j = start; j < end; j++) {
    if (toks[j].kind === "brk") break;
    if (denies(toks, j)) return true;
  }
  return false;
}

/**
 * Reads up to `need` numbers that follow a keyword. Handles a spoken
 * correction ("52 नहीं, 54" → 54) and stops at a number that plainly belongs
 * to another field ("… 52 किलो").
 */
function collect(toks: Tok[], start: number, end: number, need: number, allowed: (j: number) => boolean): number[] {
  let found: number[] = [];
  let lastNum = -1;
  for (let j = start; j < end; j++) {
    const t = toks[j];
    if (isCardinal(t)) {
      if (!allowed(j) || found.length === need) break;
      found.push(j);
      lastNum = j;
      continue;
    }
    if (found.length && isWord(t, NEG) && j - lastNum <= 3) {
      const onlyFiller = toks.slice(lastNum + 1, j).every((x) => x.kind !== "word" || FILLER.has(x.skel));
      const numberSoon = toks.slice(j + 1, j + 4).some((x) => isCardinal(x));
      if (onlyFiller && numberSoon) {
        found = [];
        continue;
      }
    }
    if (found.length === need && t.kind === "word" && !FILLER.has(t.skel)) break;
  }
  return found;
}

const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

/** "14095" or "12080" is a BP reading the recogniser ran together. */
function splitRunTogether(digits: string | undefined): [number, number] | null {
  if (!digits || !/^\d{4,6}$/.test(digits)) return null;
  const cut = digits.length === 4 ? 2 : 3;
  return [Number(digits.slice(0, cut)), Number(digits.slice(cut))];
}

function daysUntilDate(dayOfMonth: number, today: Date): number | null {
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) return null;
  const target = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
  if (target <= today) target.setMonth(target.getMonth() + 1);
  return Math.round((target.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000);
}

// -------------------------------------------------------------------- parser

export function parseUtterance(text: string, opts: { expect?: ExpectField; today?: Date } = {}): Extraction {
  const { words, toks } = tokenize(text);
  const ex: Extraction = {
    fields: {},
    danger: {},
    sources: {},
    invalid: {},
    intent: null,
    noDangerSaid: false,
    words: words.filter((w) => w !== BREAK),
  };
  const hits = findHits(toks);
  const said = (fromTok: number, toTok: number) => sourceText(words, toks[fromTok].from, toks[toTok].to);
  const used = new Set<number>();

  // 1. Numbers that announce their own unit: "सातवां महीना", "52 किलो", "7 दिन बाद".
  type Claim = "month" | "week" | "kg" | "gram" | "next";
  const claims = new Map<number, Claim>();
  toks.forEach((t, j) => {
    if (t.kind !== "num") return;
    const a = toks[j + 1];
    const b = toks[j + 2];
    if (isWord(a, MONTH)) claims.set(j, isWord(b, AFTER) || isWord(b, SINCE) ? "next" : "month");
    else if (isWord(a, WEEK)) claims.set(j, isWord(b, AFTER) || isWord(b, SINCE) ? "next" : "week");
    else if (isWord(a, DAY) || isWord(a, DATE)) claims.set(j, "next");
    else if (isWord(a, KG)) claims.set(j, "kg");
    else if (isWord(a, GRAM)) claims.set(j, "gram");
  });
  const free = (j: number) => !claims.has(j) && !used.has(j);

  // 2. Month of pregnancy.
  const setMonths = (value: number, from: number, to: number) => {
    if (ex.fields.months !== undefined || ex.invalid.months) return;
    if (Number.isInteger(value) && inRange(value, VALID_RANGES.months)) {
      ex.fields.months = value;
      ex.sources.months = said(from, to);
    } else ex.invalid.months = said(from, to);
  };
  for (const [j, claim] of claims) {
    const t = toks[j] as Extract<Tok, { kind: "num" }>;
    if (claim === "month") setMonths(t.value, j, j + 1);
    else if (claim === "week" && !t.ordinal && t.value >= 4 && t.value <= 42) {
      setMonths(Math.min(9, Math.ceil(t.value / 4.345)), j, j + 1); // 28 हफ्ते → सातवां महीना
    }
  }
  toks.forEach((t, j) => {
    const after = toks[j + 1];
    if (isWord(t, MONTH) && after?.kind === "num" && after.ordinal && !claims.has(j + 1)) setMonths(after.value, j, j + 1);
  });

  // 3. Next visit: "7 दिन बाद", "दो हफ्ते बाद", "अगले महीने", "15 तारीख".
  toks.forEach((t, j) => {
    if (ex.fields.nextVisitDays !== undefined) return;
    const a = toks[j + 1];
    const b = toks[j + 2];
    let days: number | null = null;
    let to = j + 1;
    if (isCardinal(t) && isWord(b, AFTER)) {
      if (isWord(a, DAY)) days = t.value;
      else if (isWord(a, WEEK)) days = t.value * 7;
      else if (isWord(a, MONTH)) days = t.value * 30;
      to = j + 2;
    } else if (isCardinal(t) && isWord(a, DATE)) days = daysUntilDate(t.value, opts.today ?? new Date());
    else if (isWord(t, NEXT) && isWord(a, WEEK)) days = 7;
    else if (isWord(t, NEXT) && isWord(a, MONTH)) days = 30;
    if (days !== null && days >= 1 && days <= 120) {
      ex.fields.nextVisitDays = Math.round(days);
      ex.sources.nextVisit = said(j, to);
    }
  });

  // 4. Blood pressure.
  const setBp = (sys: number, dia: number, from: number, to: number) => {
    if (ex.fields.bpSys !== undefined || ex.invalid.bp) return;
    const ok = inRange(sys, VALID_RANGES.bpSys) && inRange(dia, VALID_RANGES.bpDia) && sys > dia;
    if (ok) {
      ex.fields.bpSys = sys;
      ex.fields.bpDia = dia;
      ex.sources.bp = said(from, to);
    } else ex.invalid.bp = said(from, to);
  };
  const readBp = (start: number, end: number, from: number) => {
    const found = collect(toks, start, end, 2, free);
    if (!found.length) return false;
    const first = toks[found[0]] as Extract<Tok, { kind: "num" }>;
    const last = found[found.length - 1];
    found.forEach((j) => used.add(j));
    if (found.length === 2) setBp(first.value, (toks[found[1]] as { value: number }).value, from, last);
    else {
      const split = splitRunTogether(first.digits);
      if (split) setBp(split[0], split[1], from, last);
      else if (!ex.fields.bpSys) ex.invalid.bp ??= said(from, last); // only one number heard
    }
    return true;
  };
  for (const hit of hits.filter((h) => h.c === "bp")) {
    if (ex.fields.bpSys !== undefined) break;
    readBp(hit.at + hit.len, scopeEnd(toks, hits, hit, 12), hit.at);
  }
  if (ex.fields.bpSys === undefined && !ex.invalid.bp) {
    // no keyword, but "140 बाय 95" or "140/95" can only be a BP reading
    for (let j = 0; j < toks.length - 2; j++) {
      const a = toks[j];
      const mid = toks[j + 1];
      const b = toks[j + 2];
      if (!isCardinal(a) || !isCardinal(b) || !free(j) || !free(j + 2)) continue;
      if (mid.kind !== "sep" && !isWord(mid, BY)) continue;
      if (inRange(a.value, VALID_RANGES.bpSys) && inRange(b.value, VALID_RANGES.bpDia) && a.value > b.value) {
        setBp(a.value, b.value, j, j + 2);
        used.add(j).add(j + 2);
        break;
      }
    }
  }

  // 5. Weight.
  const kilos = (j: number): { value: number; to: number } => {
    const t = toks[j] as Extract<Tok, { kind: "num" }>;
    const grams = toks[j + 2];
    // "52 किलो 500 ग्राम"
    if (claims.get(j) === "kg" && isCardinal(grams) && claims.get(j + 2) === "gram") {
      used.add(j + 2);
      return { value: t.value + grams.value / 1000, to: j + 3 };
    }
    return { value: t.value, to: claims.get(j) === "kg" ? j + 1 : j };
  };
  const setWeight = (j: number, from: number) => {
    if (ex.fields.weightKg !== undefined || ex.invalid.weight) return;
    const { value, to } = kilos(j);
    used.add(j);
    if (inRange(value, VALID_RANGES.weightKg)) {
      ex.fields.weightKg = Math.round(value * 10) / 10;
      ex.sources.weight = said(from, to);
    } else ex.invalid.weight = said(from, to);
  };
  for (const hit of hits.filter((h) => h.c === "weight")) {
    const found = collect(toks, hit.at + hit.len, scopeEnd(toks, hits, hit, 7), 1, (j) => !used.has(j) && (!claims.has(j) || claims.get(j) === "kg"));
    if (found.length) setWeight(found[0], hit.at);
  }
  if (ex.fields.weightKg === undefined && !ex.invalid.weight) {
    for (const [j, claim] of claims) if (claim === "kg" && !used.has(j)) setWeight(j, j);
  }

  // 6. Haemoglobin.
  const setHb = (j: number, from: number) => {
    if (ex.fields.hb !== undefined || ex.invalid.hb) return;
    const t = toks[j] as Extract<Tok, { kind: "num" }>;
    const to = claims.get(j) === "gram" ? j + 1 : j;
    used.add(j);
    if (inRange(t.value, VALID_RANGES.hb)) {
      ex.fields.hb = t.value;
      ex.sources.hb = said(from, to);
    } else ex.invalid.hb = said(from, to);
  };
  const hbAllowed = (j: number) => !used.has(j) && (!claims.has(j) || claims.get(j) === "gram");
  for (const hit of hits.filter((h) => h.c === "hb")) {
    const found = collect(toks, hit.at + hit.len, scopeEnd(toks, hits, hit, 5), 1, hbAllowed);
    if (found.length) setHb(found[0], hit.at);
  }
  toks.forEach((t, j) => {
    // "खून 9 ग्राम है": the bare word for blood, followed closely by a number
    if (!isWord(t, BLOOD) || hits.some((h) => h.at <= j && j < h.at + h.len)) return;
    const found = collect(toks, j + 1, Math.min(toks.length, j + 4), 1, hbAllowed);
    if (found.length) setHb(found[0], j);
  });

  // 7. Iron tablets and the TD (tetanus) injection.
  for (const hit of hits.filter((h) => h.c === "iron")) {
    if (ex.fields.iron !== undefined) break;
    const end = scopeEnd(toks, hits, hit, 8);
    let taking = !isWord(toks[hit.at - 1], PRE_NEG);
    let to = hit.at + hit.len - 1;
    for (let j = hit.at + hit.len; j < end && toks[j].kind !== "brk"; j++) {
      to = j;
      if (denies(toks, j) || isWord(toks[j], STOPPED) || hasPrefix(toks[j], STOPPED_PREFIX)) taking = false;
    }
    ex.fields.iron = taking;
    ex.sources.iron = said(hit.at, to);
  }
  for (const hit of hits.filter((h) => h.c === "td")) {
    const end = scopeEnd(toks, hits, hit, 6);
    let dose = "given" as TdDose; // also assigned inside look()
    let to = hit.at + hit.len - 1;
    const look = (j: number) => {
      const t = toks[j];
      if (!t) return;
      if (t.kind === "num" && !claims.has(j) && !used.has(j)) {
        if (t.value === 1) dose = "first";
        else if (t.value === 2) dose = "second";
      } else if (isWord(t, BOOSTER)) dose = "booster";
    };
    look(hit.at - 1);
    look(hit.at - 2);
    let refused = false;
    for (let j = hit.at + hit.len; j < end && toks[j].kind !== "brk"; j++) {
      to = j;
      look(j);
      if (denies(toks, j)) refused = true;
    }
    if (refused) dose = "none";
    // "टीटी का पहला टीका" names the injection twice; keep the more specific reading
    if (ex.fields.tdDose === undefined || ex.fields.tdDose === "given") {
      ex.fields.tdDose = dose;
      ex.sources.td = said(Math.max(0, hit.at - (dose === "first" || dose === "second" ? 1 : 0)), to);
    }
  }

  // 8. Danger signs.
  for (const hit of hits) {
    if (hit.c === "noDanger") {
      ex.noDangerSaid = true;
      continue;
    }
    if (!DANGER.has(hit.c)) continue;
    const sign = hit.c as DangerSign;
    const end = scopeEnd(toks, hits, hit, 6);
    let to = hit.at + hit.len - 1;
    for (let j = hit.at + hit.len; j < end && toks[j].kind !== "brk" && toks[j].kind === "word"; j++) to = j;
    let present: boolean;
    if (sign === "reducedMovement") {
      // the sign is "less movement", so a "कम" or a "नहीं" makes it present
      const around = [toks[hit.at - 1], toks[hit.at - 2], ...toks.slice(hit.at, end)];
      const reduced = around.some((t, k) => isWord(t, REDUCED) || (k >= 2 && isWord(t, NEG)));
      const fine = around.some((t) => isWord(t, FINE));
      present = reduced && !fine;
    } else present = !isNegated(toks, hits, hit);
    // a sign said twice: "present" wins, so a danger is never talked away by accident
    if (ex.danger[sign] !== true) {
      ex.danger[sign] = present;
      ex.sources[sign] = said(hit.at, to);
    }
  }

  // 9. A bare answer to the question the app just asked: "बावन", "140 95", "हाँ".
  const nothingForExpected = (f: ExpectField) =>
    f === "bp" ? ex.fields.bpSys === undefined && !ex.invalid.bp
    : f === "weight" ? ex.fields.weightKg === undefined && !ex.invalid.weight
    : f === "hb" ? ex.fields.hb === undefined && !ex.invalid.hb
    : f === "months" ? ex.fields.months === undefined && !ex.invalid.months
    : ex.fields.iron === undefined;
  const hasNeg = toks.some((t, j) => denies(toks, j) || isWord(t, WRONG));
  const hasAffirm = toks.some((t) => isWord(t, AFFIRM));
  if (opts.expect && nothingForExpected(opts.expect)) {
    const bare = collect(toks, 0, toks.length, opts.expect === "bp" ? 2 : 1, free);
    if (opts.expect === "months") {
      const j = toks.findIndex((t, k) => t.kind === "num" && free(k));
      if (j >= 0) setMonths((toks[j] as { value: number }).value, j, j);
    } else if (opts.expect === "bp") {
      // "140/95" arrives as number, separator, number
      const end = bare.length ? Math.min(toks.length, bare[0] + 8) : 0;
      if (bare.length) readBp(bare[0], end, bare[0]);
    } else if (opts.expect === "weight" && bare.length) setWeight(bare[0], bare[0]);
    else if (opts.expect === "hb" && bare.length) setHb(bare[0], bare[0]);
    else if (opts.expect === "iron" && (hasNeg || hasAffirm)) {
      ex.fields.iron = !hasNeg;
      ex.sources.iron = ex.words.join(" ");
    }
  }

  // 10. Yes or no, when that is all she said.
  ex.intent = hasNeg ? "deny" : hasAffirm ? "affirm" : null;
  return ex;
}

/** True when the utterance carried any visit information at all. */
export function hasContent(ex: Extraction): boolean {
  return Object.keys(ex.fields).length > 0 || Object.keys(ex.danger).length > 0 || Object.keys(ex.invalid).length > 0;
}
