/**
 * Everything the app says, as Hindi text with an English gloss. The Hindi is
 * what is spoken; the gloss is shown small underneath for readers who do not
 * read Devanagari.
 */
import { englishOrdinal, hindiOrdinal } from "./numbers";
import type { ExpectField } from "./parser";
import { DANGER_SIGNS, type DangerSign, type FieldKey, type Say, type TdDose, type VisitFields } from "./types";

export const FIELD_LABEL: Record<FieldKey, Say> = {
  months: { hi: "महीना", en: "Month" },
  bp: { hi: "बीपी", en: "Blood pressure" },
  weight: { hi: "वज़न", en: "Weight" },
  hb: { hi: "हीमोग्लोबिन", en: "Haemoglobin" },
  iron: { hi: "आयरन की गोली", en: "Iron tablets" },
  td: { hi: "टीटी का टीका", en: "Tetanus (TD) dose" },
  danger: { hi: "खतरे के लक्षण", en: "Danger signs" },
  nextVisit: { hi: "अगली विज़िट", en: "Next visit" },
};

export const DANGER_LABEL: Record<DangerSign, Say> = {
  swelling: { hi: "सूजन", en: "Swelling" },
  headache: { hi: "सिर दर्द", en: "Headache" },
  blurredVision: { hi: "धुंधला दिखना", en: "Blurred vision" },
  bleeding: { hi: "खून आना", en: "Bleeding" },
  fever: { hi: "बुखार", en: "Fever" },
  reducedMovement: { hi: "बच्चे की हलचल कम", en: "Baby moving less" },
};

const TD_TEXT: Record<TdDose, Say> = {
  none: { hi: "नहीं लगा", en: "not given" },
  first: { hi: "पहला लग गया", en: "1st dose given" },
  second: { hi: "दूसरा लग गया", en: "2nd dose given" },
  booster: { hi: "बूस्टर लग गया", en: "booster given" },
  given: { hi: "लग गया", en: "given" },
};

/** The question the app asks aloud when a required field is missing. */
export const QUESTION: Record<ExpectField, Say> = {
  months: { hi: "कौन सा महीना चल रहा है?", en: "Which month of pregnancy is it?" },
  bp: { hi: "बीपी कितना था?", en: "What was the BP?" },
  weight: { hi: "वज़न कितना था?", en: "What was the weight?" },
  hb: { hi: "हीमोग्लोबिन कितना था?", en: "What was the haemoglobin?" },
  iron: { hi: "आयरन की गोली ले रही हैं?", en: "Is she taking her iron tablets?" },
};

/** Said when a value was heard but cannot be right, so it is asked again instead of saved. */
export const REASK: Record<"months" | "bp" | "weight" | "hb", Say> = {
  months: { hi: "महीना एक से नौ के बीच होना चाहिए। कौन सा महीना चल रहा है?", en: "The month must be between 1 and 9. Which month is it?" },
  bp: { hi: "बीपी साफ़ नहीं सुना। बीपी फिर से बोलिए, जैसे 120 बाय 80।", en: "I did not get the BP. Please say it again, like 120 by 80." },
  weight: { hi: "वज़न सही नहीं लग रहा। वज़न फिर से बोलिए।", en: "That weight does not look right. Please say the weight again." },
  hb: { hi: "हीमोग्लोबिन सही नहीं लग रहा। फिर से बोलिए।", en: "That haemoglobin does not look right. Please say it again." },
};

export const SAY = {
  start: { hi: "बोलिए, किसकी विज़िट है और क्या देखा?", en: "Tell me whose visit this is and what you found." },
  startFor: (nameHi: string, nameEn: string): Say => ({ hi: `${nameHi} की विज़िट। बोलिए, क्या देखा?`, en: `Visit for ${nameEn}. Tell me what you found.` }),
  notHeard: { hi: "आवाज़ साफ़ नहीं आई, दोबारा बोलिए।", en: "I could not hear that clearly. Please say it again." },
  tooNoisy: { hi: "ज़्यादा शोर है, फोन पास लाकर बोलिए।", en: "It is too noisy. Hold the phone closer and speak." },
  oneByOne: { hi: "कोई बात नहीं, मैं एक-एक करके पूछती हूँ।", en: "No problem, I will ask one thing at a time." },
  whoIsIt: { hi: "किसकी विज़िट है? नाम बोलिए।", en: "Whose visit is this? Say her name." },
  nameNotFound: { hi: "यह नाम सूची में नहीं मिला। नाम दोबारा बोलिए, या सूची से चुनिए।", en: "I could not find that name. Say it again, or pick from the list." },
  whichOne: (names: string[], namesEn: string[]): Say => ({ hi: `${names.join(" या ")}? कौन सी?`, en: `${namesEn.join(" or ")}? Which one?` }),
  isItRight: { hi: "क्या यह सही है?", en: "Is this correct?" },
  whatToChange: { hi: "क्या बदलना है? बोलिए।", en: "What should I change? Tell me." },
  didNotGet: { hi: "समझ नहीं आया। सही है तो हाँ बोलिए, या जो बदलना है वह बोलिए।", en: "I did not follow. Say yes if it is right, or say what to change." },
  useKeypad: { hi: "नंबर साफ़ नहीं सुन पा रही। इस बार नंबर दबाकर भरिए।", en: "I cannot hear the number clearly. Please key it in this once." },
  saved: { hi: "विज़िट दर्ज हो गया।", en: "The visit is saved." },
  savedAndAlerted: { hi: "विज़िट दर्ज हो गया। एएनएम दीदी को सूचना चली गई है।", en: "The visit is saved. The ANM has been alerted." },
  saveFailed: { hi: "नेटवर्क नहीं है। विज़िट फोन में रखी है, नेटवर्क आने पर भेज देंगे।", en: "No network. The visit is kept on the phone and will be sent when the network is back." },
  micBlocked: { hi: "माइक की अनुमति नहीं मिली। ब्राउज़र में माइक चालू कीजिए।", en: "Microphone permission was not given. Please allow the microphone in the browser." },
  cancelled: { hi: "विज़िट रद्द की गई।", en: "Visit cancelled." },
} as const;

export interface ValueText {
  hi: string;
  en: string;
}

/** How each field is shown on the review card. `null` when it has no value yet. */
export function fieldValue(key: FieldKey, f: VisitFields): ValueText | null {
  switch (key) {
    case "months":
      return f.months === null ? null : { hi: `${hindiOrdinal(f.months)} महीना`, en: `${englishOrdinal(f.months)} month` };
    case "bp":
      return f.bpSys === null || f.bpDia === null ? null : { hi: `${f.bpSys} / ${f.bpDia}`, en: `${f.bpSys}/${f.bpDia} mmHg` };
    case "weight":
      return f.weightKg === null ? null : { hi: `${f.weightKg} किलो`, en: `${f.weightKg} kg` };
    case "hb":
      return f.hb === null ? null : { hi: `${f.hb} ग्राम`, en: `${f.hb} g/dL` };
    case "iron":
      return f.iron === null ? null : f.iron ? { hi: "ले रही हैं", en: "taking them" } : { hi: "नहीं ले रही हैं", en: "not taking them" };
    case "td":
      return f.tdDose === null ? null : TD_TEXT[f.tdDose];
    case "danger": {
      const present = DANGER_SIGNS.filter((s) => f.danger[s]);
      if (present.length) return { hi: present.map((s) => DANGER_LABEL[s].hi).join(", "), en: present.map((s) => DANGER_LABEL[s].en).join(", ") };
      return { hi: "कोई नहीं बताया", en: "none reported" };
    }
    case "nextVisit":
      return f.nextVisitDays === null ? null : { hi: `${f.nextVisitDays} दिन बाद`, en: `in ${f.nextVisitDays} days` };
  }
}

/** The full entry, read back to her before anything is saved. */
export function readBack(name: { hi: string; en: string }, village: { hi: string; en: string }, f: VisitFields): Say {
  const hi: string[] = [`${name.hi}, ${village.hi}`];
  const en: string[] = [`${name.en}, ${village.en}`];
  const add = (h: string, e: string) => {
    hi.push(h);
    en.push(e);
  };
  if (f.months !== null) add(`${hindiOrdinal(f.months)} महीना`, `${englishOrdinal(f.months)} month`);
  if (f.bpSys !== null && f.bpDia !== null) add(`बीपी ${f.bpSys} बाय ${f.bpDia}`, `BP ${f.bpSys} over ${f.bpDia}`);
  if (f.weightKg !== null) add(`वज़न ${f.weightKg} किलो`, `weight ${f.weightKg} kg`);
  if (f.hb !== null) add(`हीमोग्लोबिन ${f.hb}`, `haemoglobin ${f.hb}`);
  if (f.iron !== null) add(f.iron ? "आयरन की गोली ले रही हैं" : "आयरन की गोली नहीं ले रही हैं", f.iron ? "taking iron tablets" : "not taking iron tablets");
  if (f.tdDose !== null) add(`टीटी का टीका ${TD_TEXT[f.tdDose].hi}`, `tetanus dose ${TD_TEXT[f.tdDose].en}`);
  const present = DANGER_SIGNS.filter((s) => f.danger[s]);
  if (present.length) add(`${present.map((s) => DANGER_LABEL[s].hi).join(", ")} है`, `danger signs: ${present.map((s) => DANGER_LABEL[s].en.toLowerCase()).join(", ")}`);
  else add("खतरे का कोई लक्षण नहीं", "no danger signs");
  if (f.nextVisitDays !== null) add(`अगली विज़िट ${f.nextVisitDays} दिन बाद`, `next visit in ${f.nextVisitDays} days`);
  return { hi: `${hi.join("। ")}। ${SAY.isItRight.hi}`, en: `${en.join(". ")}. ${SAY.isItRight.en}` };
}
