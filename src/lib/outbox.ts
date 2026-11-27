/**
 * Visits confirmed while there was no network wait here, on the phone, and
 * are sent when the network is back. Each visit carries its own id, so a
 * visit that is sent twice is still saved only once.
 */
import type { SourceKey, VisitFields } from "./types";

export interface OutboxVisit {
  id: string;
  beneficiaryId: string;
  visitDate: string;
  fields: VisitFields;
  transcript: string;
  sources: Partial<Record<SourceKey, string>>;
  sttProvider: string;
  confirmed: true;
}

const KEY = "asha-vani-outbox";

export function readOutbox(): OutboxVisit[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as OutboxVisit[];
  } catch {
    return [];
  }
}

function write(visits: OutboxVisit[]) {
  localStorage.setItem(KEY, JSON.stringify(visits));
  window.dispatchEvent(new Event("asha-vani-outbox"));
}

export function enqueue(visit: OutboxVisit): void {
  write([...readOutbox().filter((v) => v.id !== visit.id), visit]);
}

let flushing: Promise<number> | null = null;

/** Sends everything that is waiting. Returns how many visits were delivered. */
export function flushOutbox(): Promise<number> {
  flushing ??= (async () => {
    let sent = 0;
    for (const visit of readOutbox()) {
      try {
        const response = await fetch("/api/visits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(visit) });
        if (response.status >= 500) break; // server is down: try again later
        // 2xx means saved; 4xx means it can never be saved, so do not retry forever
        write(readOutbox().filter((v) => v.id !== visit.id));
        if (response.ok) sent++;
      } catch {
        break; // still offline
      }
    }
    return sent;
  })().finally(() => (flushing = null));
  return flushing;
}
