/**
 * Danger-sign rules. These are fixed code, never an AI judgement: the same
 * readings always give the same alert.
 *
 *   BP 140/90 or above                                  → high risk
 *   high BP with swelling, headache or blurred vision   → refer today
 *   BP 160/110 or above                                 → refer today
 *   any bleeding, or the baby moving less               → refer today
 *   Hb below 7 (severe anaemia)                         → refer today
 *   fever                                               → high risk
 */
import type { Risk, RiskLevel, RiskReason, Say, VisitFields } from "./types";

export function assessRisk(f: Pick<VisitFields, "bpSys" | "bpDia" | "hb" | "danger">): Risk {
  const reasons: RiskReason[] = [];
  let level: RiskLevel = "normal";
  const raise = (to: RiskLevel) => {
    if (to === "refer_today" || level === "normal") level = to;
  };

  const highBp = (f.bpSys !== null && f.bpSys >= 140) || (f.bpDia !== null && f.bpDia >= 90);
  const severeBp = (f.bpSys !== null && f.bpSys >= 160) || (f.bpDia !== null && f.bpDia >= 110);
  if (severeBp) {
    reasons.push("bp_severe");
    raise("refer_today");
  } else if (highBp) {
    reasons.push("bp_high");
    raise("high_risk");
  }

  // signs of pre-eclampsia only become an emergency alongside high BP
  for (const sign of ["swelling", "headache", "blurredVision"] as const) {
    if (!f.danger[sign]) continue;
    reasons.push(sign);
    if (highBp) raise("refer_today");
  }
  for (const sign of ["bleeding", "reducedMovement"] as const) {
    if (!f.danger[sign]) continue;
    reasons.push(sign);
    raise("refer_today");
  }
  if (f.hb !== null && f.hb < 7) {
    reasons.push("hb_severe");
    raise("refer_today");
  }
  if (f.danger.fever) {
    reasons.push("fever");
    raise("high_risk");
  }
  return { level, reasons };
}

export const REASON_TEXT: Record<RiskReason, Say> = {
  bp_high: { hi: "बीपी ज़्यादा है", en: "BP is high" },
  bp_severe: { hi: "बीपी बहुत ज़्यादा है", en: "BP is very high" },
  swelling: { hi: "सूजन है", en: "there is swelling" },
  headache: { hi: "सिर दर्द है", en: "she has a headache" },
  blurredVision: { hi: "धुंधला दिख रहा है", en: "her vision is blurred" },
  bleeding: { hi: "खून आ रहा है", en: "she is bleeding" },
  reducedMovement: { hi: "बच्चे की हलचल कम है", en: "the baby is moving less" },
  hb_severe: { hi: "खून की बहुत कमी है", en: "she is severely anaemic" },
  fever: { hi: "बुखार है", en: "she has a fever" },
};

const joinHi = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} और ${parts[parts.length - 1]}`);
const joinEn = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** What the app says aloud when a visit is risky. `null` for a normal visit. */
export function riskMessage(risk: Risk): Say | null {
  if (risk.level === "normal") return null;
  const hi = joinHi(risk.reasons.map((r) => REASON_TEXT[r].hi));
  const en = joinEn(risk.reasons.map((r) => REASON_TEXT[r].en));
  const cap = en.charAt(0).toUpperCase() + en.slice(1);
  return risk.level === "refer_today"
    ? { hi: `${hi}। आज ही पीएचसी रेफर करें।`, en: `${cap}. Refer her to the PHC today.` }
    : { hi: `${hi}। यह हाई रिस्क है, एएनएम दीदी को बताएं।`, en: `${cap}. This is high risk; tell the ANM.` };
}

/** Days until the next home visit when she did not say: sooner for riskier cases. */
export function defaultNextVisitDays(level: RiskLevel, months: number | null): number {
  if (level === "refer_today") return 2;
  if (level === "high_risk") return 7;
  return months !== null && months >= 8 ? 14 : 30;
}
