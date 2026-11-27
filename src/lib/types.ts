/** Shared shapes for a visit, used by the parser, the rules, the API and the UI. */

export const DANGER_SIGNS = ["swelling", "headache", "blurredVision", "bleeding", "fever", "reducedMovement"] as const;
export type DangerSign = (typeof DANGER_SIGNS)[number];

export type TdDose = "none" | "first" | "second" | "booster" | "given";

/** What an ASHA records at one antenatal home visit. `null` means "not said yet". */
export interface VisitFields {
  /** Month of pregnancy, 1–9. */
  months: number | null;
  bpSys: number | null;
  bpDia: number | null;
  weightKg: number | null;
  /** Haemoglobin in g/dL. Optional. */
  hb: number | null;
  /** Is she taking her iron tablets? */
  iron: boolean | null;
  tdDose: TdDose | null;
  /** Only signs that were explicitly mentioned. `false` means she said it is absent. */
  danger: Partial<Record<DangerSign, boolean>>;
  /** Days until the next visit, if she said when. */
  nextVisitDays: number | null;
}

export const emptyFields = (): VisitFields => ({
  months: null,
  bpSys: null,
  bpDia: null,
  weightKg: null,
  hb: null,
  iron: null,
  tdDose: null,
  danger: {},
  nextVisitDays: null,
});

/** The rows of the review card. BP is one row even though it is two numbers. */
export type FieldKey = "months" | "bp" | "weight" | "hb" | "iron" | "td" | "danger" | "nextVisit";

/** Fields the visit cannot be saved without. The app asks for these aloud. */
export const REQUIRED_FIELDS: FieldKey[] = ["months", "bp", "weight", "iron"];

/** Anything outside these is treated as misheard and asked again, never saved. */
export const VALID_RANGES = {
  months: [1, 9],
  bpSys: [70, 220],
  bpDia: [40, 140],
  weightKg: [30, 120],
  hb: [3, 18],
} as const;

export type SourceKey = FieldKey | DangerSign | "name";

export type RiskLevel = "normal" | "high_risk" | "refer_today";

export type RiskReason =
  | "bp_high"
  | "bp_severe"
  | "swelling"
  | "headache"
  | "blurredVision"
  | "bleeding"
  | "reducedMovement"
  | "hb_severe"
  | "fever";

export interface Risk {
  level: RiskLevel;
  reasons: RiskReason[];
}

export interface Beneficiary {
  id: string;
  nameHi: string;
  nameEn: string;
  husbandHi: string;
  villageHi: string;
  villageEn: string;
  age: number;
  /** Last menstrual period, YYYY-MM-DD. */
  lmpDate: string;
  nextVisitDate: string;
  riskLevel: RiskLevel;
}

export interface BeneficiaryView extends Beneficiary {
  /** Month of pregnancy worked out from the LMP date. */
  monthsNow: number;
  due: "overdue" | "today" | "upcoming";
  daysOverdue: number;
  lastVisitDate: string | null;
}

export interface Visit extends VisitFields {
  id: string;
  beneficiaryId: string;
  visitDate: string;
  nextVisitDate: string;
  risk: Risk;
  /** The literal transcript of everything she said during the visit. */
  transcript: string;
  /** The exact words each value came from. */
  sources: Partial<Record<SourceKey, string>>;
  sttProvider: string;
  status: "confirmed";
  createdAt: string;
  confirmedAt: string;
}

export interface VisitView extends Visit {
  nameHi: string;
  nameEn: string;
  villageHi: string;
  villageEn: string;
  husbandHi: string;
}

/** Text the app speaks, with an English gloss shown under it for non-Hindi readers. */
export interface Say {
  hi: string;
  en: string;
}
