/**
 * Storage. One SQLite file, using Node's built-in driver so the Docker image
 * needs no native build step. The file is created and seeded on first use.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { addDays, daysBetween, monthOfPregnancy, todayIST } from "./dates";
import { assessRisk, defaultNextVisitDays } from "./rules";
import { seed } from "./seed";
import { DANGER_SIGNS, VALID_RANGES, type BeneficiaryView, type Risk, type RiskLevel, type SourceKey, type VisitFields, type VisitView } from "./types";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS beneficiaries (
  id TEXT PRIMARY KEY,
  name_hi TEXT NOT NULL,
  name_en TEXT NOT NULL,
  husband_hi TEXT NOT NULL DEFAULT '',
  village_hi TEXT NOT NULL,
  village_en TEXT NOT NULL,
  age INTEGER NOT NULL,
  lmp_date TEXT NOT NULL,
  next_visit_date TEXT NOT NULL,
  risk_level TEXT NOT NULL DEFAULT 'normal'
);
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,               -- made on the phone, so a retried sync cannot save twice
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
  visit_date TEXT NOT NULL,
  months INTEGER NOT NULL,
  bp_sys INTEGER NOT NULL,
  bp_dia INTEGER NOT NULL,
  weight_kg REAL NOT NULL,
  hb REAL,
  iron INTEGER NOT NULL,
  td_dose TEXT,
  danger TEXT NOT NULL DEFAULT '{}',
  next_visit_date TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  risk_reasons TEXT NOT NULL DEFAULT '[]',
  transcript TEXT NOT NULL DEFAULT '',
  sources TEXT NOT NULL DEFAULT '{}',
  stt_provider TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'confirmed',
  created_at TEXT NOT NULL,
  confirmed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS visits_by_beneficiary ON visits (beneficiary_id, visit_date);
`;

const holder = globalThis as unknown as { __ashaVaniDb?: DatabaseSync; __ashaVaniTemporary?: boolean };

/**
 * Where the database file lives. Normally `DATA_DIR`, or `./data`. Serverless
 * hosts have a read-only disk, so there the system temp folder is used: the
 * app still works, but the data only lasts as long as that server instance.
 */
function dataDir(): string {
  const preferred = process.env.DATA_DIR || path.join(process.cwd(), "data");
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    holder.__ashaVaniTemporary = false;
    return preferred;
  } catch {
    const temporary = path.join(os.tmpdir(), "asha-vani");
    fs.mkdirSync(temporary, { recursive: true });
    holder.__ashaVaniTemporary = true;
    return temporary;
  }
}

/** True when visits are kept in temporary storage and will reset, as on the public demo link. */
export function storageIsTemporary(): boolean {
  db();
  return holder.__ashaVaniTemporary === true;
}

export function db(): DatabaseSync {
  if (holder.__ashaVaniDb) return holder.__ashaVaniDb;
  // loaded this way so the bundler leaves the built-in module alone
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const dir = dataDir();
  const database = new DatabaseSync(path.join(dir, "asha-vani.db"));
  database.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  database.exec(SCHEMA);
  const { n } = database.prepare("SELECT COUNT(*) AS n FROM beneficiaries").get() as { n: number };
  if (n === 0) seed(database);
  holder.__ashaVaniDb = database;
  return database;
}

type Row = Record<string, unknown>;

export function listBeneficiaries(): BeneficiaryView[] {
  const today = todayIST();
  const rows = db()
    .prepare(
      `SELECT b.*, (SELECT MAX(visit_date) FROM visits v WHERE v.beneficiary_id = b.id) AS last_visit_date
       FROM beneficiaries b ORDER BY b.next_visit_date, b.name_en`,
    )
    .all() as Row[];
  return rows.map((r) => {
    const nextVisitDate = String(r.next_visit_date);
    const overdueBy = daysBetween(nextVisitDate, today);
    return {
      id: String(r.id),
      nameHi: String(r.name_hi),
      nameEn: String(r.name_en),
      husbandHi: String(r.husband_hi),
      villageHi: String(r.village_hi),
      villageEn: String(r.village_en),
      age: Number(r.age),
      lmpDate: String(r.lmp_date),
      nextVisitDate,
      riskLevel: r.risk_level as RiskLevel,
      monthsNow: monthOfPregnancy(String(r.lmp_date), today),
      due: overdueBy > 0 ? "overdue" : overdueBy === 0 ? "today" : "upcoming",
      daysOverdue: Math.max(0, overdueBy),
      lastVisitDate: r.last_visit_date ? String(r.last_visit_date) : null,
    };
  });
}

function toVisit(r: Row): VisitView {
  return {
    id: String(r.id),
    beneficiaryId: String(r.beneficiary_id),
    visitDate: String(r.visit_date),
    months: Number(r.months),
    bpSys: Number(r.bp_sys),
    bpDia: Number(r.bp_dia),
    weightKg: Number(r.weight_kg),
    hb: r.hb === null ? null : Number(r.hb),
    iron: Boolean(r.iron),
    tdDose: (r.td_dose as VisitView["tdDose"]) ?? null,
    danger: JSON.parse(String(r.danger)),
    nextVisitDays: daysBetween(String(r.visit_date), String(r.next_visit_date)),
    nextVisitDate: String(r.next_visit_date),
    risk: { level: r.risk_level as RiskLevel, reasons: JSON.parse(String(r.risk_reasons)) },
    transcript: String(r.transcript),
    sources: JSON.parse(String(r.sources)),
    sttProvider: String(r.stt_provider),
    status: "confirmed",
    createdAt: String(r.created_at),
    confirmedAt: String(r.confirmed_at),
    nameHi: String(r.name_hi),
    nameEn: String(r.name_en),
    villageHi: String(r.village_hi),
    villageEn: String(r.village_en),
    husbandHi: String(r.husband_hi),
  };
}

const VISIT_SELECT = `SELECT v.*, b.name_hi, b.name_en, b.village_hi, b.village_en, b.husband_hi
                      FROM visits v JOIN beneficiaries b ON b.id = v.beneficiary_id`;

export function listVisits(): VisitView[] {
  return (db().prepare(`${VISIT_SELECT} ORDER BY v.visit_date DESC, v.confirmed_at DESC`).all() as Row[]).map(toVisit);
}

export function getVisit(id: string): VisitView | null {
  const row = db().prepare(`${VISIT_SELECT} WHERE v.id = ?`).get(id) as Row | undefined;
  return row ? toVisit(row) : null;
}

export interface SaveVisitInput {
  id: string;
  beneficiaryId: string;
  visitDate?: string;
  fields: VisitFields;
  transcript?: string;
  sources?: Partial<Record<SourceKey, string>>;
  sttProvider?: string;
}

export class VisitError extends Error {}

const within = (v: unknown, [lo, hi]: readonly [number, number]): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * Saves a confirmed visit. The server checks the ranges and works out the
 * risk again itself; it never trusts a risk level sent by the phone. Saving
 * the same id twice returns the first record, so a retried sync is harmless.
 */
export function saveVisit(input: SaveVisitInput): { visit: VisitView; duplicate: boolean } {
  const database = db();
  if (!input.id || typeof input.id !== "string") throw new VisitError("A visit id is required.");
  const existing = getVisit(input.id);
  if (existing) return { visit: existing, duplicate: true };

  const f = input.fields;
  const person = database.prepare("SELECT id FROM beneficiaries WHERE id = ?").get(input.beneficiaryId);
  if (!person) throw new VisitError("Unknown beneficiary.");
  if (!Number.isInteger(f.months) || !within(f.months, VALID_RANGES.months)) throw new VisitError("Month of pregnancy must be 1 to 9.");
  if (!within(f.bpSys, VALID_RANGES.bpSys) || !within(f.bpDia, VALID_RANGES.bpDia) || f.bpSys <= f.bpDia) throw new VisitError("BP is missing or out of range.");
  if (!within(f.weightKg, VALID_RANGES.weightKg)) throw new VisitError("Weight is missing or out of range.");
  if (f.hb !== null && !within(f.hb, VALID_RANGES.hb)) throw new VisitError("Haemoglobin is out of range.");
  if (typeof f.iron !== "boolean") throw new VisitError("Iron tablets: yes or no is required.");

  const danger = Object.fromEntries(DANGER_SIGNS.filter((s) => typeof f.danger?.[s] === "boolean").map((s) => [s, f.danger[s]]));
  const risk: Risk = assessRisk({ bpSys: f.bpSys, bpDia: f.bpDia, hb: f.hb, danger });
  const visitDate = /^\d{4}-\d{2}-\d{2}$/.test(input.visitDate ?? "") ? input.visitDate! : todayIST();
  const nextDays = within(f.nextVisitDays, [1, 120]) ? Math.round(f.nextVisitDays) : defaultNextVisitDays(risk.level, f.months);
  const nextVisitDate = addDays(visitDate, nextDays);
  const now = new Date().toISOString();

  database
    .prepare(
      `INSERT INTO visits (id, beneficiary_id, visit_date, months, bp_sys, bp_dia, weight_kg, hb, iron, td_dose, danger,
         next_visit_date, risk_level, risk_reasons, transcript, sources, stt_provider, status, created_at, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`,
    )
    .run(
      input.id, input.beneficiaryId, visitDate, f.months, f.bpSys, f.bpDia, f.weightKg, f.hb, f.iron ? 1 : 0, f.tdDose ?? null,
      JSON.stringify(danger), nextVisitDate, risk.level, JSON.stringify(risk.reasons), String(input.transcript ?? "").slice(0, 4000),
      JSON.stringify(input.sources ?? {}), String(input.sttProvider ?? "").slice(0, 40), now, now,
    );
  database.prepare("UPDATE beneficiaries SET next_visit_date = ?, risk_level = ? WHERE id = ?").run(nextVisitDate, risk.level, input.beneficiaryId);
  return { visit: getVisit(input.id)!, duplicate: false };
}

export interface AnmBoard {
  /** Latest visit of every woman who must be referred today, newest first. */
  referToday: VisitView[];
  highRisk: VisitView[];
  overdue: BeneficiaryView[];
}

/** What the ANM supervisor sees: flagged women first, then overdue visits. */
export function anmBoard(): AnmBoard {
  const latest = (
    db()
      .prepare(
        `${VISIT_SELECT}
         WHERE v.confirmed_at = (SELECT MAX(confirmed_at) FROM visits x WHERE x.beneficiary_id = v.beneficiary_id)
         ORDER BY v.confirmed_at DESC`,
      )
      .all() as Row[]
  ).map(toVisit);
  return {
    referToday: latest.filter((v) => v.risk.level === "refer_today"),
    highRisk: latest.filter((v) => v.risk.level === "high_risk"),
    overdue: listBeneficiaries().filter((b) => b.due === "overdue"),
  };
}
