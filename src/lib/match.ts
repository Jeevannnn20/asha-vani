/**
 * Finds which woman on the ASHA's list a spoken name refers to. Names are
 * compared by skeleton, so "सुनिता" and "सुनीता" match, and the same list can be
 * matched against Devanagari or Roman-letter transcripts.
 */
import { skeleton } from "./numbers";

export interface PersonRef {
  id: string;
  nameHi: string;
  nameEn: string;
  villageHi: string;
  villageEn: string;
  husbandHi?: string;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** 1 for the same word, falling towards 0 as the spellings drift apart. */
function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest < 4) return 0; // short words must match exactly
  return 1 - editDistance(a, b) / longest;
}

const keys = (text: string) => text.split(/\s+/).filter(Boolean).map(skeleton);
const best = (heard: string[], target: string) => heard.reduce((m, h) => Math.max(m, similarity(h, target)), 0);

const CLOSE = 0.8;

function score(heard: string[], p: PersonRef): number {
  const variants = [keys(p.nameHi), keys(p.nameEn)];
  let top = 0;
  for (const name of variants) {
    if (!name.length) continue;
    const first = best(heard, name[0]);
    if (first < CLOSE) continue;
    const rest = name.slice(1);
    const restScore = rest.length ? rest.filter((r) => best(heard, r) >= CLOSE).length / rest.length : 0;
    top = Math.max(top, first * 0.6 + restScore * 0.3);
  }
  if (!top) return 0;
  const village = [...keys(p.villageHi), ...keys(p.villageEn)].some((v) => best(heard, v) >= CLOSE);
  return top + (village ? 0.1 : 0);
}

export interface MatchResult {
  /** The one clear match, if there is one. */
  best: PersonRef | null;
  /** More than one woman fits what was said, so the app must ask which. */
  candidates: PersonRef[];
}

export function matchBeneficiary(words: string[], people: PersonRef[]): MatchResult {
  const heard = words.map(skeleton);
  const scored = people
    .map((p) => ({ p, s: score(heard, p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (!scored.length) return { best: null, candidates: [] };
  const close = scored.filter((x) => scored[0].s - x.s < 0.12);
  return close.length === 1 ? { best: close[0].p, candidates: [] } : { best: null, candidates: close.map((x) => x.p) };
}

/** After "सुनीता देवी या सुनीता कुमारी?", picks the one her answer points to. */
export function pickAmong(words: string[], candidates: PersonRef[]): PersonRef | null {
  const heard = words.map(skeleton);
  const tokens = (p: PersonRef) => [...keys(p.nameHi), ...keys(p.nameEn), ...keys(p.husbandHi ?? "")];
  const shared = (t: string) => candidates.every((c) => tokens(c).includes(t));
  const scored = candidates
    .map((p) => ({ p, s: tokens(p).filter((t) => !shared(t) && best(heard, t) >= CLOSE).length }))
    .sort((a, b) => b.s - a.s);
  if (!scored.length || scored[0].s === 0) return null;
  if (scored.length > 1 && scored[1].s === scored[0].s) return null;
  return scored[0].p;
}
