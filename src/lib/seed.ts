/**
 * Demo data: one ASHA, one village, eight pregnant women and a few earlier
 * visits. Every person here is made up. Dates are set relative to the day the
 * database is first created, so there are always visits due "today".
 */
import type { DatabaseSync } from "node:sqlite";
import { addDays, todayIST } from "./dates";
import { assessRisk } from "./rules";
import type { DangerSign } from "./types";

export const ASHA = { nameHi: "मीना देवी", nameEn: "Meena Devi", villageHi: "रामपुर", villageEn: "Rampur", blockEn: "Barauli, Gopalganj", blockHi: "बरौली, गोपालगंज" };

interface SeedWoman {
  id: string;
  nameHi: string;
  nameEn: string;
  husbandHi: string;
  age: number;
  /** Month of pregnancy today. */
  months: number;
  /** Days until her next visit is due; negative means overdue. */
  dueIn: number;
}

// Two women share the first name Sunita on purpose: saying only "सुनीता"
// makes the app ask which one.
const WOMEN: SeedWoman[] = [
  { id: "b-sunita-devi", nameHi: "सुनीता देवी", nameEn: "Sunita Devi", husbandHi: "राजेश यादव", age: 24, months: 7, dueIn: 0 },
  { id: "b-rekha-kumari", nameHi: "रेखा कुमारी", nameEn: "Rekha Kumari", husbandHi: "संतोष साह", age: 21, months: 8, dueIn: 0 },
  { id: "b-poonam-devi", nameHi: "पूनम देवी", nameEn: "Poonam Devi", husbandHi: "दिनेश राम", age: 27, months: 5, dueIn: -3 },
  { id: "b-geeta-devi", nameHi: "गीता देवी", nameEn: "Geeta Devi", husbandHi: "अशोक महतो", age: 30, months: 6, dueIn: 0 },
  { id: "b-anita-yadav", nameHi: "अनीता यादव", nameEn: "Anita Yadav", husbandHi: "विनोद यादव", age: 22, months: 4, dueIn: 0 },
  { id: "b-kiran-devi", nameHi: "किरण देवी", nameEn: "Kiran Devi", husbandHi: "मुकेश सिंह", age: 26, months: 9, dueIn: 2 },
  { id: "b-mamta-kumari", nameHi: "ममता कुमारी", nameEn: "Mamta Kumari", husbandHi: "रवि प्रसाद", age: 19, months: 3, dueIn: 5 },
  { id: "b-sunita-kumari", nameHi: "सुनीता कुमारी", nameEn: "Sunita Kumari", husbandHi: "मनोज कुमार", age: 23, months: 6, dueIn: 9 },
];

interface SeedVisit {
  woman: string;
  daysAgo: number;
  months: number;
  bp: [number, number];
  weight: number;
  hb?: number;
  iron: boolean;
  danger?: Partial<Record<DangerSign, boolean>>;
  transcript: string;
}

const PAST_VISITS: SeedVisit[] = [
  { woman: "b-sunita-devi", daysAgo: 30, months: 6, bp: [118, 76], weight: 50, hb: 10.5, iron: true, transcript: "सुनीता देवी छठा महीना बीपी 118 बाय 76 वजन 50 किलो हीमोग्लोबिन साढ़े दस आयरन की गोली ले रही है" },
  { woman: "b-rekha-kumari", daysAgo: 14, months: 8, bp: [126, 82], weight: 57, iron: true, transcript: "रेखा कुमारी आठवां महीना बीपी 126 बाय 82 वजन 57 किलो आयरन ले रही है कोई तकलीफ नहीं" },
  { woman: "b-geeta-devi", daysAgo: 30, months: 5, bp: [110, 70], weight: 54, iron: false, transcript: "गीता देवी पांचवां महीना बीपी 110 बाय 70 वजन 54 किलो आयरन की गोली खत्म हो गई" },
  { woman: "b-kiran-devi", daysAgo: 5, months: 9, bp: [142, 92], weight: 63, iron: true, transcript: "किरण देवी नौवां महीना बीपी 142 बाय 92 वजन 63 किलो आयरन ले रही है सूजन नहीं है" , danger: { swelling: false } },
  { woman: "b-mamta-kumari", daysAgo: 25, months: 2, bp: [108, 68], weight: 46, hb: 9.8, iron: true, transcript: "ममता कुमारी दूसरा महीना बीपी 108 बाय 68 वजन 46 किलो हीमोग्लोबिन 9.8 आयरन ले रही है" },
];

export function seed(database: DatabaseSync): void {
  const today = todayIST();
  const addWoman = database.prepare(
    `INSERT INTO beneficiaries (id, name_hi, name_en, husband_hi, village_hi, village_en, age, lmp_date, next_visit_date, risk_level)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const addVisit = database.prepare(
    `INSERT INTO visits (id, beneficiary_id, visit_date, months, bp_sys, bp_dia, weight_kg, hb, iron, td_dose, danger,
       next_visit_date, risk_level, risk_reasons, transcript, sources, stt_provider, status, created_at, confirmed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, '{}', 'seed', 'confirmed', ?, ?)`,
  );

  const riskOf = new Map<string, string>();
  for (const v of PAST_VISITS) {
    const danger = v.danger ?? {};
    const risk = assessRisk({ bpSys: v.bp[0], bpDia: v.bp[1], hb: v.hb ?? null, danger });
    riskOf.set(v.woman, risk.level);
  }

  for (const w of WOMEN) {
    const lmp = addDays(today, -((w.months - 1) * 30 + 15));
    addWoman.run(w.id, w.nameHi, w.nameEn, w.husbandHi, ASHA.villageHi, ASHA.villageEn, w.age, lmp, addDays(today, w.dueIn), riskOf.get(w.id) ?? "normal");
  }

  PAST_VISITS.forEach((v, i) => {
    const woman = WOMEN.find((w) => w.id === v.woman)!;
    const danger = v.danger ?? {};
    const risk = assessRisk({ bpSys: v.bp[0], bpDia: v.bp[1], hb: v.hb ?? null, danger });
    const date = addDays(today, -v.daysAgo);
    const at = `${date}T0${5 + i}:30:00.000Z`;
    addVisit.run(
      `seed-${i + 1}`, v.woman, date, v.months, v.bp[0], v.bp[1], v.weight, v.hb ?? null, v.iron ? 1 : 0,
      JSON.stringify(danger), addDays(today, woman.dueIn), risk.level, JSON.stringify(risk.reasons), v.transcript, at, at,
    );
  });
}
