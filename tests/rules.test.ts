import { describe, expect, it } from "vitest";
import { matchBeneficiary, pickAmong, type PersonRef } from "@/lib/match";
import { parseUtterance } from "@/lib/parser";
import { assessRisk, riskMessage } from "@/lib/rules";
import { readBack } from "@/lib/speech-text";
import { emptyFields, type VisitFields } from "@/lib/types";

const visit = (over: Partial<VisitFields>): VisitFields => ({ ...emptyFields(), ...over });

describe("danger rules", () => {
  it("a normal visit raises nothing", () => {
    expect(assessRisk(visit({ bpSys: 118, bpDia: 76, hb: 11 }))).toEqual({ level: "normal", reasons: [] });
  });

  it("BP 140/90 on its own is high risk", () => {
    expect(assessRisk(visit({ bpSys: 140, bpDia: 90 })).level).toBe("high_risk");
    expect(assessRisk(visit({ bpSys: 128, bpDia: 92 })).level).toBe("high_risk");
  });

  it("high BP with swelling means refer today", () => {
    const risk = assessRisk(visit({ bpSys: 150, bpDia: 100, danger: { swelling: true } }));
    expect(risk).toEqual({ level: "refer_today", reasons: ["bp_high", "swelling"] });
    expect(riskMessage(risk)?.hi).toBe("बीपी ज़्यादा है और सूजन है। आज ही पीएचसी रेफर करें।");
  });

  it("swelling without high BP is recorded but is not an emergency", () => {
    expect(assessRisk(visit({ bpSys: 118, bpDia: 76, danger: { swelling: true } })).level).toBe("normal");
  });

  it("a sign she said is absent does not count", () => {
    expect(assessRisk(visit({ bpSys: 150, bpDia: 100, danger: { swelling: false } })).level).toBe("high_risk");
  });

  it("bleeding, less movement, severe anaemia and very high BP all mean refer today", () => {
    expect(assessRisk(visit({ danger: { bleeding: true } })).level).toBe("refer_today");
    expect(assessRisk(visit({ danger: { reducedMovement: true } })).level).toBe("refer_today");
    expect(assessRisk(visit({ hb: 6.5 })).level).toBe("refer_today");
    expect(assessRisk(visit({ bpSys: 164, bpDia: 100 })).level).toBe("refer_today");
    expect(assessRisk(visit({ hb: 7 })).level).toBe("normal");
  });

  it("fever is high risk", () => {
    expect(assessRisk(visit({ danger: { fever: true } })).level).toBe("high_risk");
  });

  it("end to end: the spoken sentence triggers the alert", () => {
    const ex = parseUtterance("रेखा कुमारी आठवां महीना बीपी 150 बाय 100 वजन 60 किलो पैर में सूजन है आयरन ले रही है");
    const fields = visit({ ...ex.fields, danger: ex.danger });
    expect(assessRisk(fields).level).toBe("refer_today");
  });
});

const people: PersonRef[] = [
  { id: "1", nameHi: "सुनीता देवी", nameEn: "Sunita Devi", villageHi: "रामपुर", villageEn: "Rampur", husbandHi: "राजेश यादव" },
  { id: "2", nameHi: "सुनीता कुमारी", nameEn: "Sunita Kumari", villageHi: "रामपुर", villageEn: "Rampur", husbandHi: "मनोज कुमार" },
  { id: "3", nameHi: "रेखा कुमारी", nameEn: "Rekha Kumari", villageHi: "रामपुर", villageEn: "Rampur", husbandHi: "संतोष साह" },
  { id: "4", nameHi: "पूनम देवी", nameEn: "Poonam Devi", villageHi: "रामपुर", villageEn: "Rampur", husbandHi: "दिनेश राम" },
];
const words = (text: string) => parseUtterance(text).words;

describe("finding the woman by her spoken name", () => {
  it("a full name is a clear match", () => {
    expect(matchBeneficiary(words("सुनीता देवी रामपुर सातवां महीना"), people).best?.id).toBe("1");
    expect(matchBeneficiary(words("रेखा कुमारी आठवां महीना"), people).best?.id).toBe("3");
  });

  it("spelling differences from the recogniser still match", () => {
    expect(matchBeneficiary(words("सुनिता देवी"), people).best?.id).toBe("1");
    expect(matchBeneficiary(words("पुनम देवी का वजन 50 किलो"), people).best?.id).toBe("4");
  });

  it("Roman letters match the same list", () => {
    expect(matchBeneficiary(words("Sunita Kumari saatwa mahina"), people).best?.id).toBe("2");
  });

  it("two women with the same first name are offered as a choice", () => {
    const result = matchBeneficiary(words("सुनीता का सातवां महीना"), people);
    expect(result.best).toBeNull();
    expect(result.candidates.map((p) => p.id).sort()).toEqual(["1", "2"]);
  });

  it("the choice is settled by surname or husband's name", () => {
    const both = people.slice(0, 2);
    expect(pickAmong(words("कुमारी"), both)?.id).toBe("2");
    expect(pickAmong(words("राजेश की पत्नी"), both)?.id).toBe("1");
    expect(pickAmong(words("सुनीता"), both)).toBeNull();
  });

  it("an unknown name matches nobody", () => {
    expect(matchBeneficiary(words("कविता देवी सातवां महीना"), people)).toEqual({ best: null, candidates: [] });
  });
});

describe("read-back", () => {
  it("reads every value back before saving", () => {
    const text = readBack(
      { hi: "सुनीता देवी", en: "Sunita Devi" },
      { hi: "रामपुर", en: "Rampur" },
      visit({ months: 7, bpSys: 140, bpDia: 95, weightKg: 52, iron: true, danger: { swelling: true } }),
    );
    expect(text.hi).toBe("सुनीता देवी, रामपुर। सातवां महीना। बीपी 140 बाय 95। वज़न 52 किलो। आयरन की गोली ले रही हैं। सूजन है। क्या यह सही है?");
  });
});
