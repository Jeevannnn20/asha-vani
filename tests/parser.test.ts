import { describe, expect, it } from "vitest";
import { tokenize } from "@/lib/numbers";
import { hasContent, parseUtterance } from "@/lib/parser";

const nums = (text: string) => tokenize(text).toks.filter((t) => t.kind === "num").map((t) => (t as { value: number }).value);

describe("spoken numbers", () => {
  it.each([
    ["140", [140]],
    ["एक सौ चालीस", [140]],
    ["एक सौ चालीस बाय पंचानवे", [140, 95]],
    ["ek sau chalis", [140]],
    ["baawan kilo", [52]],
    ["बावन", [52]],
    ["डेढ़ सौ", [150]],
    ["साढ़े बावन", [52.5]],
    ["नौ पॉइंट पांच", [9.5]],
    ["9.5", [9.5]],
    ["one forty by ninety five", [140, 95]],
    ["one hundred and twenty", [120]],
    ["१४० बाय ९५", [140, 95]],
    ["140/95", [140, 95]],
    ["पाँच", [5]],
    ["अट्ठाईस", [28]],
    ["अठ्ठाईस", [28]],
    ["पन्द्रह", [15]],
  ])("%s", (text, expected) => {
    expect(nums(text)).toEqual(expected);
  });

  it("keeps hundreds and the diastolic apart", () => {
    expect(nums("एक सौ बीस अस्सी")).toEqual([120, 80]);
  });
});

describe("a whole visit in one go", () => {
  it("the Round 1 example sentence, in Devanagari", () => {
    const ex = parseUtterance("सुनीता देवी रामपुर सातवां महीना बीपी 140 बाय 95 वजन 52 किलो पैर में सूजन है आयरन की गोली रोज ले रही है");
    expect(ex.fields).toMatchObject({ months: 7, bpSys: 140, bpDia: 95, weightKg: 52, iron: true });
    expect(ex.danger).toEqual({ swelling: true });
    expect(ex.sources.bp).toBe("बीपी 140 बाय 95");
    expect(ex.sources.weight).toBe("वजन 52 किलो");
    expect(ex.sources.months).toBe("सातवां महीना");
  });

  it("the same sentence in Roman letters", () => {
    const ex = parseUtterance("Sunita Devi, Rampur, saatwa mahina, BP 140 by 95, wajan 52 kilo, pair mein sujan hai, iron ki goli roz le rahi hai.");
    expect(ex.fields).toMatchObject({ months: 7, bpSys: 140, bpDia: 95, weightKg: 52, iron: true });
    expect(ex.danger).toEqual({ swelling: true });
  });

  it("numbers spoken as Hindi words", () => {
    const ex = parseUtterance("रेखा कुमारी आठवां महीना बीपी एक सौ बीस बाई अस्सी वजन अट्ठावन किलो आयरन ले रही है कोई तकलीफ नहीं है");
    expect(ex.fields).toMatchObject({ months: 8, bpSys: 120, bpDia: 80, weightKg: 58, iron: true });
    expect(ex.danger).toEqual({});
    expect(ex.noDangerSaid).toBe(true);
  });

  it("code-mixed English, the way a recogniser may write it", () => {
    const ex = parseUtterance("पूनम देवी 6 month BP 110/70 weight 49 kg hemoglobin 9.5 TT का दूसरा टीका लग गया");
    expect(ex.fields).toMatchObject({ months: 6, bpSys: 110, bpDia: 70, weightKg: 49, hb: 9.5, tdDose: "second" });
  });

  it("no keywords at all, only units", () => {
    const ex = parseUtterance("गीता देवी 7 महीना 140 बाय 90 52 किलो");
    expect(ex.fields).toMatchObject({ months: 7, bpSys: 140, bpDia: 90, weightKg: 52 });
  });

  it("weight said before the BP", () => {
    const ex = parseUtterance("वजन 61 किलो है बीपी 130 बाय 85 है नौवां महीना चल रहा है");
    expect(ex.fields).toMatchObject({ months: 9, bpSys: 130, bpDia: 85, weightKg: 61 });
  });

  it("upper and lower BP said separately", () => {
    const ex = parseUtterance("बीपी ऊपर का 150 नीचे का 100 है");
    expect(ex.fields).toMatchObject({ bpSys: 150, bpDia: 100 });
  });

  it("a BP reading the recogniser ran together", () => {
    expect(parseUtterance("बीपी 14095").fields).toMatchObject({ bpSys: 140, bpDia: 95 });
    expect(parseUtterance("bp 12080").fields).toMatchObject({ bpSys: 120, bpDia: 80 });
  });

  it("weeks are turned into the month", () => {
    expect(parseUtterance("28 हफ्ते हो गए").fields.months).toBe(7);
  });

  it("Bhojpuri phrasing", () => {
    const ex = parseUtterance("सतवां महीना चलत बा बीपी 140 बाय 90 बा गोड़ फूल गइल बा आयरन के गोली नइखे खात");
    expect(ex.fields).toMatchObject({ months: 7, bpSys: 140, bpDia: 90, iron: false });
    expect(ex.danger.swelling).toBe(true);
  });

  it("weight with grams", () => {
    expect(parseUtterance("वजन 52 किलो 500 ग्राम").fields.weightKg).toBe(52.5);
    expect(parseUtterance("वजन साढ़े बावन किलो").fields.weightKg).toBe(52.5);
  });

  it("next visit", () => {
    expect(parseUtterance("अगली विजिट 7 दिन बाद").fields.nextVisitDays).toBe(7);
    expect(parseUtterance("दो हफ्ते बाद फिर आऊंगी").fields.nextVisitDays).toBe(14);
    expect(parseUtterance("अगले महीने").fields.nextVisitDays).toBe(30);
  });
});

describe("danger signs", () => {
  it("a sign she says is absent is recorded as absent", () => {
    const ex = parseUtterance("पैर में सूजन नहीं है, सिर दर्द है");
    expect(ex.danger).toEqual({ swelling: false, headache: true });
  });

  it("one 'नहीं' covering two signs", () => {
    expect(parseUtterance("सूजन और बुखार नहीं है").danger).toEqual({ swelling: false, fever: false });
  });

  it("neither-nor", () => {
    expect(parseUtterance("ना सूजन है ना बुखार है").danger).toEqual({ swelling: false, fever: false });
  });

  it("a question tag is not a denial", () => {
    expect(parseUtterance("पैर में सूजन है ना").danger).toEqual({ swelling: true });
  });

  it("headache with words in between", () => {
    expect(parseUtterance("सिर में बहुत तेज दर्द है").danger.headache).toBe(true);
  });

  it("blurred vision, including phrasings that contain 'नहीं'", () => {
    expect(parseUtterance("आंखों से धुंधला दिख रहा है").danger.blurredVision).toBe(true);
    expect(parseUtterance("ठीक से दिखाई नहीं दे रहा").danger.blurredVision).toBe(true);
    expect(parseUtterance("धुंधला नहीं दिखता").danger.blurredVision).toBe(false);
  });

  it("bleeding, and blood words that are not bleeding", () => {
    expect(parseUtterance("कल से खून आ रहा है").danger.bleeding).toBe(true);
    expect(parseUtterance("ब्लीडिंग नहीं है").danger.bleeding).toBe(false);
    const tablets = parseUtterance("खून की गोली ले रही है");
    expect(tablets.danger.bleeding).toBeUndefined();
    expect(tablets.fields.iron).toBe(true);
    const hb = parseUtterance("खून 9 ग्राम है");
    expect(hb.fields.hb).toBe(9);
    expect(hb.danger.bleeding).toBeUndefined();
  });

  it("the baby moving less", () => {
    expect(parseUtterance("बच्चा कम हिल रहा है").danger.reducedMovement).toBe(true);
    expect(parseUtterance("बच्चे की हलचल कम है").danger.reducedMovement).toBe(true);
    expect(parseUtterance("बच्चा नहीं हिल रहा").danger.reducedMovement).toBe(true);
    expect(parseUtterance("बच्चा ठीक से हिल रहा है").danger.reducedMovement).toBe(false);
  });

  it("a woman called Sujata does not have swelling", () => {
    expect(parseUtterance("सुजाता देवी सातवां महीना").danger).toEqual({});
  });
});

describe("iron tablets", () => {
  it.each([
    ["आयरन की गोली रोज ले रही है", true],
    ["आयरन की गोली नहीं ले रही है", false],
    ["आयरन की गोली खत्म हो गई", false],
    ["आयरन की गोली छोड़ दी है", false],
    ["iron ki goli le rahi hai", true],
    ["आयरन की गोली रोज ले रही है कोई तकलीफ नहीं है", true],
  ])("%s", (text, taking) => {
    expect(parseUtterance(text).fields.iron).toBe(taking);
  });
});

describe("misheard or impossible values are never accepted", () => {
  it("BP out of range", () => {
    const ex = parseUtterance("बीपी 300 बाय 95");
    expect(ex.fields.bpSys).toBeUndefined();
    expect(ex.invalid.bp).toBe("बीपी 300 बाय 95");
  });

  it("only one BP number heard", () => {
    const ex = parseUtterance("बीपी 140");
    expect(ex.fields.bpSys).toBeUndefined();
    expect(ex.invalid.bp).toBeDefined();
  });

  it("weight and month out of range", () => {
    expect(parseUtterance("वजन 520 किलो").invalid.weight).toBeDefined();
    expect(parseUtterance("वजन 520 किलो").fields.weightKg).toBeUndefined();
    expect(parseUtterance("12 महीना").invalid.months).toBeDefined();
  });

  it("a duration is not the month of pregnancy", () => {
    expect(parseUtterance("दो महीने से आयरन ले रही है").fields.months).toBeUndefined();
  });

  it("the weight is not swallowed by the BP", () => {
    const ex = parseUtterance("बीपी 140 95 52 किलो");
    expect(ex.fields).toMatchObject({ bpSys: 140, bpDia: 95, weightKg: 52 });
  });

  it("an unrelated 'नहीं' after the BP does not undo it", () => {
    const ex = parseUtterance("बीपी 140 बाय 95 चक्कर नहीं आता 3 बार उल्टी हुई");
    expect(ex.fields).toMatchObject({ bpSys: 140, bpDia: 95 });
  });
});

describe("spoken corrections", () => {
  it("'52 नहीं, 54' keeps the second number", () => {
    expect(parseUtterance("वजन 52 नहीं, 54").fields.weightKg).toBe(54);
    expect(parseUtterance("wajan 52 nahi, 54").fields.weightKg).toBe(54);
    expect(parseUtterance("वजन 52 किलो नहीं 54 किलो").fields.weightKg).toBe(54);
  });

  it("a corrected BP", () => {
    expect(parseUtterance("बीपी 140 बाय 95 नहीं 130 बाय 85").fields).toMatchObject({ bpSys: 130, bpDia: 85 });
  });

  it("'नहीं, वजन 54 है' is a correction, not a refusal of the weight", () => {
    const ex = parseUtterance("नहीं, वजन 54 है");
    expect(ex.fields.weightKg).toBe(54);
    expect(hasContent(ex)).toBe(true);
  });
});

describe("answers to a question the app asked", () => {
  it("a bare number", () => {
    expect(parseUtterance("बावन", { expect: "weight" }).fields.weightKg).toBe(52);
    expect(parseUtterance("52 किलो", { expect: "weight" }).fields.weightKg).toBe(52);
    expect(parseUtterance("सातवां", { expect: "months" }).fields.months).toBe(7);
    expect(parseUtterance("सात", { expect: "months" }).fields.months).toBe(7);
    expect(parseUtterance("साढ़े नौ", { expect: "hb" }).fields.hb).toBe(9.5);
  });

  it("a bare BP", () => {
    expect(parseUtterance("140 95", { expect: "bp" }).fields).toMatchObject({ bpSys: 140, bpDia: 95 });
    expect(parseUtterance("140/95", { expect: "bp" }).fields).toMatchObject({ bpSys: 140, bpDia: 95 });
    expect(parseUtterance("एक सौ दस बाय सत्तर", { expect: "bp" }).fields).toMatchObject({ bpSys: 110, bpDia: 70 });
  });

  it("an impossible answer is flagged, not saved", () => {
    const ex = parseUtterance("पांच सौ", { expect: "weight" });
    expect(ex.fields.weightKg).toBeUndefined();
    expect(ex.invalid.weight).toBeDefined();
  });

  it("yes and no for iron", () => {
    expect(parseUtterance("हां ले रही है", { expect: "iron" }).fields.iron).toBe(true);
    expect(parseUtterance("नहीं", { expect: "iron" }).fields.iron).toBe(false);
    expect(parseUtterance("नइखे खात", { expect: "iron" }).fields.iron).toBe(false);
  });
});

describe("confirming the read-back", () => {
  it.each([
    ["हाँ, सही है", "affirm"],
    ["जी हां", "affirm"],
    ["haan sahi hai", "affirm"],
    ["ठीक है दर्ज करो", "affirm"],
    ["नहीं", "deny"],
    ["गलत है", "deny"],
    ["सही नहीं है", "deny"],
  ])("%s → %s", (text, intent) => {
    const ex = parseUtterance(text);
    expect(ex.intent).toBe(intent);
    expect(hasContent(ex)).toBe(false);
  });

  it("silence or noise means nothing", () => {
    const ex = parseUtterance("उम्म अच्छा");
    expect(ex.intent).toBeNull();
    expect(hasContent(ex)).toBe(false);
  });
});

// These are word-for-word what Sarvam Saaras returned for recorded Hindi
// speech, in each of its output modes. The parser has to cope with all three.
describe("real transcripts from Sarvam", () => {
  it.each([
    ["verbatim", "सुनीता देवी रामपुर सातवाँ महीना बीपी एक सौ चालीस बाय पिचानवे वज़न बावन किलो पैर में सूजन है आयरन की गोली रोज़ ले रही है"],
    ["transcribe", "सुनीता देवी, रामपुर, 7वाँ महीना, बीपी 140/95, वज़न 52 किलो, पैर में सूजन है, आयरन की गोली रोज़ ले रही है।"],
    ["codemix", "सुनीता देवी, रामपुर, सातवाँ महीना, BP 140/95, वज़न 52 kg, पैर में सूजन है, iron की गोली रोज़ ले रही है।"],
  ])("a full visit, %s mode", (_mode, transcript) => {
    const ex = parseUtterance(transcript);
    expect(ex.fields).toMatchObject({ months: 7, bpSys: 140, bpDia: 95, weightKg: 52, iron: true });
    expect(ex.danger).toEqual({ swelling: true });
    expect(ex.invalid).toEqual({});
  });

  it.each([
    ["verbatim", "गीता देवी छठा महीना बीपी एक सौ अठारह बाय छिहत्तर वज़न पचपन किलो हीमोग्लोबिन साढ़े नौ आयरन की गोली खत्म हो गई कोई तकलीफ नहीं है।"],
    ["transcribe", "गीता देवी, छठा महीना, बीपी 118/76, वज़न 55 किलो, हीमोग्लोबिन 9.5, आयरन की गोली खत्म हो गई, कोई तकलीफ नहीं है।"],
    ["codemix", "गीता देवी, छठा महीना, BP 118/76, वज़न 55 kg, हीमोग्लोबिन 9.5, iron की गोली खत्म हो गई, कोई तकलीफ नहीं है।"],
  ])("haemoglobin, stopped iron and no complaints, %s mode", (_mode, transcript) => {
    const ex = parseUtterance(transcript);
    expect(ex.fields).toMatchObject({ months: 6, bpSys: 118, bpDia: 76, weightKg: 55, hb: 9.5, iron: false });
    expect(ex.noDangerSaid).toBe(true);
    expect(ex.danger).toEqual({});
  });

  it("a weight the recogniser misheard (साठ heard as सात) is flagged, not saved", () => {
    const ex = parseUtterance("रेखा कुमारी आठवां महीना बीपी एक सौ पचास बाय सौ वज़न सात किलो पैर में सूजन है आयरन की गोली ले रही है।");
    expect(ex.fields).toMatchObject({ months: 8, bpSys: 150, bpDia: 100, iron: true });
    expect(ex.fields.weightKg).toBeUndefined();
    expect(ex.invalid.weight).toBe("वज़न सात किलो");
  });

  it("a spoken correction and short answers", () => {
    expect(parseUtterance("वज़न बावन नहीं, चौवन।").fields.weightKg).toBe(54);
    expect(parseUtterance("हाँ, सही है।").intent).toBe("affirm");
    expect(parseUtterance("52।", { expect: "weight" }).fields.weightKg).toBe(52);
    expect(parseUtterance("120/82।", { expect: "bp" }).fields).toMatchObject({ bpSys: 120, bpDia: 82 });
    expect(parseUtterance("नहीं ले रही।", { expect: "iron" }).fields.iron).toBe(false);
  });
});

describe("regional and Bhojpuri number words", () => {
  it.each([
    ["पिचानवे", 95], ["पिचासी", 85], ["पिचहत्तर", 75], ["तिरेपन", 53], ["छाछठ", 66],
    ["उनचालीस", 39], ["दू", 2], ["छव", 6], ["एक सै बीस", 120],
  ])("%s = %d", (word, value) => {
    expect(tokenize(word).toks).toMatchObject([{ kind: "num", value }]);
  });
});
