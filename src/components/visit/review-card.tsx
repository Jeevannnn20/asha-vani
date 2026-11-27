"use client";

import { T } from "@/components/gloss";
import { FieldIcon } from "@/components/icons";
import type { SessionState } from "@/lib/session";
import { FIELD_LABEL, fieldValue } from "@/lib/speech-text";
import { DANGER_SIGNS, REQUIRED_FIELDS, type FieldKey } from "@/lib/types";

const ROWS: FieldKey[] = ["months", "bp", "weight", "iron", "hb", "td", "danger", "nextVisit"];

/**
 * One row per field: its value, an icon and the exact words it came from.
 * A required field that has not been said yet pulses amber. Tapping a row
 * lets her say only that field again.
 */
export function ReviewCard({ state, onEdit }: { state: SessionState; onEdit: (field: FieldKey) => void }) {
  const { fields, sources, flagged, mode } = state;
  const rows = ROWS.filter((key) => REQUIRED_FIELDS.includes(key) || key === "danger" || flagged[key] || fieldValue(key, fields) !== null);

  return (
    <ul className="overflow-hidden rounded-2xl border border-line bg-card">
      {rows.map((key) => {
        const required = REQUIRED_FIELDS.includes(key);
        const value = key === "danger" || !flagged[key] ? fieldValue(key, fields) : null;
        const missing = value === null && (required || flagged[key]);
        const asking = mode === key;
        const dangerPresent = key === "danger" && DANGER_SIGNS.some((s) => fields.danger[s]);
        const said = key === "danger" ? DANGER_SIGNS.map((s) => sources[s]).filter(Boolean).join(" · ") : sources[key];
        return (
          <li key={key} className="border-b border-line last:border-b-0">
            <button
              type="button"
              onClick={() => onEdit(key)}
              className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left ${missing ? "needs-value" : ""} ${asking ? "outline outline-2 -outline-offset-2 outline-leaf" : ""}`}
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${dangerPresent ? "bg-alert-soft text-alert" : "bg-leaf-soft text-leaf-deep"}`}>
                <FieldIcon field={key} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <T hi={FIELD_LABEL[key].hi} en={FIELD_LABEL[key].en} inline className="text-sm font-semibold text-muted" />
                {said && <span className="block truncate text-xs text-muted">“{said}”</span>}
              </span>
              <span className={`shrink-0 text-right font-bold leading-tight ${value ? (dangerPresent ? "text-lg text-alert" : key === "danger" ? "text-sm font-semibold text-muted" : "text-2xl") : "text-sm"}`}>
                {value ? (
                  <T hi={value.hi} en={value.en} glossClassName="text-[11px]" />
                ) : flagged[key] ? (
                  <T hi="फिर से बोलिए" en="say it again" />
                ) : (
                  <T hi="बोलना बाकी है" en="not said yet" />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
