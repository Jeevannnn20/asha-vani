"use client";

import { useState } from "react";
import { T } from "@/components/gloss";
import { MicIcon } from "@/components/icons";
import type { ExpectField } from "@/lib/parser";
import { FIELD_LABEL } from "@/lib/speech-text";
import { VALID_RANGES } from "@/lib/types";

/**
 * The fallback for one value the voice could not get after two tries. It
 * opens for that field only, and the microphone is one tap away.
 */
export function Keypad({ field, onSubmit, onVoice }: { field: ExpectField; onSubmit: (values: number[] | boolean) => void; onVoice: () => void }) {
  const boxes = field === "bp" ? ["ऊपर का", "नीचे का"] : [FIELD_LABEL[field === "weight" ? "weight" : field].hi];
  const [parts, setParts] = useState<string[]>(boxes.map(() => ""));
  const [active, setActive] = useState(0);

  if (field === "iron") {
    return (
      <div className="rise rounded-2xl border-2 border-leaf bg-card p-4">
        <p className="mb-3 text-lg font-bold">
          <T hi="आयरन की गोली ले रही हैं?" en="Is she taking her iron tablets?" />
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => onSubmit(true)} className="rounded-2xl bg-ok py-4 text-2xl font-bold text-white">
            हाँ
          </button>
          <button type="button" onClick={() => onSubmit(false)} className="rounded-2xl bg-ink py-4 text-2xl font-bold text-white">
            नहीं
          </button>
        </div>
      </div>
    );
  }

  const press = (key: string) =>
    setParts((current) => {
      const next = [...current];
      if (key === "⌫") next[active] = next[active].slice(0, -1);
      else if (key === "." ? !next[active].includes(".") && next[active].length > 0 : next[active].length < 5) next[active] += key;
      return next;
    });

  const numbers = parts.map(Number);
  const range = field === "bp" ? [VALID_RANGES.bpSys, VALID_RANGES.bpDia] : [field === "months" ? VALID_RANGES.months : field === "weight" ? VALID_RANGES.weightKg : VALID_RANGES.hb];
  const valid = parts.every((p, i) => p !== "" && numbers[i] >= range[i][0] && numbers[i] <= range[i][1]) && (field !== "bp" || numbers[0] > numbers[1]);
  const next = () => (active < parts.length - 1 && parts[active] ? setActive(active + 1) : valid && onSubmit(numbers));

  return (
    <div className="rise rounded-2xl border-2 border-leaf bg-card p-3">
      <div className="mb-3 flex gap-2">
        {boxes.map((label, i) => (
          <button
            type="button"
            key={label}
            onClick={() => setActive(i)}
            className={`flex-1 rounded-xl border-2 px-3 py-2 text-left ${active === i ? "border-leaf bg-leaf-soft" : "border-line"}`}
          >
            <span className="block text-xs font-semibold text-muted">{label}</span>
            <span className="block h-10 text-4xl font-bold leading-10">{parts[i] || " "}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((key) => (
          <button type="button" key={key} onClick={() => press(key)} className="rounded-xl border border-line bg-paper py-3 text-3xl font-bold active:bg-leaf-soft">
            {key}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
        <button type="button" onClick={onVoice} className="flex items-center gap-2 rounded-xl border border-line px-3 py-3 text-sm font-semibold text-leaf-deep">
          <MicIcon className="h-5 w-5" />
          <T hi="बोलकर" en="by voice" />
        </button>
        <button
          type="button"
          onClick={next}
          disabled={!parts[active] || (active === parts.length - 1 && !valid)}
          className="rounded-xl bg-ok py-3 text-xl font-bold text-white disabled:bg-line disabled:text-muted"
        >
          {active < parts.length - 1 ? <T hi="आगे" en="next" inline /> : <T hi="ठीक है" en="done" inline />}
        </button>
      </div>
    </div>
  );
}
