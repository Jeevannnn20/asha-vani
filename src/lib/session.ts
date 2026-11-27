/**
 * The conversation for one visit, from the first tap to "विज़िट दर्ज हो गया".
 *
 *   1. she speaks the visit in one go
 *   2. the app works out who it is (and asks, if two names fit)
 *   3. it asks aloud for each required field that is still missing
 *   4. danger rules run; an alert is spoken if they fire
 *   5. the whole entry is read back; "हाँ" confirms, anything else corrects
 *   6. the confirmed visit is saved (or kept on the phone if offline)
 *
 * Nothing is saved until she has confirmed the read-back of the current
 * version: every correction leads to a fresh read-back.
 */
import { matchBeneficiary, pickAmong } from "./match";
import { enqueue, flushOutbox, type OutboxVisit } from "./outbox";
import { hasContent, parseUtterance, type ExpectField, type Extraction } from "./parser";
import { assessRisk, riskMessage } from "./rules";
import { QUESTION, REASK, SAY, readBack } from "./speech-text";
import { emptyFields, REQUIRED_FIELDS, VALID_RANGES, type BeneficiaryView, type FieldKey, type Risk, type Say, type SourceKey, type VisitFields, type VisitView } from "./types";
import { listen, type Heard, type Listener, type SttProvider } from "./voice/stt";
import { speak, stopSpeaking, type TtsProvider } from "./voice/tts";

export type Phase = "listening" | "thinking" | "speaking" | "waiting" | "picking" | "keypad" | "saving" | "saved" | "queued" | "blocked";

/** What the microphone is currently listening for. */
export type ListenMode = "visit" | "name" | "which" | "confirm" | "change" | ExpectField;

export interface SessionState {
  phase: Phase;
  mode: ListenMode | null;
  /** What the app is saying, also shown on screen. */
  prompt: Say | null;
  /** Her words: live while she speaks, then the final transcript. */
  heard: string;
  /** Microphone level, 0 to 1. */
  level: number;
  fields: VisitFields;
  sources: Partial<Record<SourceKey, string>>;
  /** Fields where something was heard but could not be right. */
  flagged: Partial<Record<FieldKey, boolean>>;
  beneficiary: BeneficiaryView | null;
  candidates: BeneficiaryView[];
  risk: Risk;
  /** The danger alert, while it is being announced. */
  alert: Say | null;
  /** True once every required field is filled and the read-back has started. */
  reviewing: boolean;
  keypad: ExpectField | null;
  saved: VisitView | null;
  /** Set once the visit is finished: saved on the server, or kept on the phone to send later. */
  outcome: "saved" | "queued" | null;
  /** The browser refused the microphone. The visit can still be finished by tapping. */
  micBlocked: boolean;
}

export type UiAction =
  | { type: "stop" } // "रुक जाइए": finish this utterance now
  | { type: "confirm" } // the green button
  | { type: "edit"; field: FieldKey } // tap a row to say only that field again
  | { type: "choose"; person: BeneficiaryView }
  | { type: "keypad"; field: ExpectField; values: number[] | boolean }
  | { type: "typed"; text: string } // a sample sentence, for trying the app without a microphone
  | { type: "mic" }
  | { type: "abort" };

export interface SessionConfig {
  people: BeneficiaryView[];
  preselected: BeneficiaryView | null;
  /** `null` when this browser cannot listen at all. */
  stt: SttProvider | null;
  tts: TtsProvider;
  today: string;
}

const ABORTED = Symbol("aborted");
const ASK_ORDER: ExpectField[] = ["months", "bp", "weight", "iron"];
const EXPECTABLE: Partial<Record<FieldKey, ExpectField>> = { months: "months", bp: "bp", weight: "weight", hb: "hb", iron: "iron" };

const isMissing = (f: VisitFields, key: FieldKey): boolean =>
  key === "months" ? f.months === null
  : key === "bp" ? f.bpSys === null || f.bpDia === null
  : key === "weight" ? f.weightKg === null
  : key === "iron" ? f.iron === null
  : false;

export const missingFields = (f: VisitFields): FieldKey[] => REQUIRED_FIELDS.filter((k) => isMissing(f, k));

type HearResult = { text: string; heard: Heard | null } | { action: UiAction };

export class VisitSession {
  state: SessionState;
  private subscribers = new Set<() => void>();
  private queue: UiAction[] = [];
  private waiter: ((action: UiAction) => void) | null = null;
  private listener: Listener | null = null;
  private aborted = false;
  private said: string[] = [];
  // made on the phone, so the same visit keeps the same id however often it is sent
  private readonly id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  private providerUsed = "";

  constructor(private readonly config: SessionConfig) {
    this.state = {
      phase: "waiting",
      mode: null,
      prompt: null,
      heard: "",
      level: 0,
      fields: emptyFields(),
      sources: {},
      flagged: {},
      beneficiary: config.preselected,
      candidates: [],
      risk: { level: "normal", reasons: [] },
      alert: null,
      reviewing: false,
      keypad: null,
      saved: null,
      outcome: null,
      micBlocked: false,
    };
  }

  subscribe = (fn: () => void) => {
    this.subscribers.add(fn);
    return () => void this.subscribers.delete(fn);
  };

  getState = () => this.state;

  /** Everyone on this ASHA's list, for choosing by touch when the name is not understood. */
  get people(): BeneficiaryView[] {
    return this.config.people;
  }

  private set(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch };
    this.subscribers.forEach((fn) => fn());
  }

  /** Buttons and taps arrive here. The conversation picks them up at its next step. */
  dispatch(action: UiAction) {
    if (action.type === "abort") {
      this.aborted = true;
      this.listener?.cancel();
      stopSpeaking();
    } else if (action.type === "stop" && this.listener) {
      // finishing the utterance is not an interruption: the transcript still arrives
      return this.listener.stop();
    }
    if (this.waiter) {
      const resolve = this.waiter;
      this.waiter = null;
      resolve(action);
    } else if (action.type !== "stop") this.queue.push(action);
  }

  private check() {
    if (this.aborted) throw ABORTED;
  }

  /** Waits for `work`, unless a button is pressed first. */
  private race<T>(work: Promise<T>): Promise<{ value: T } | { action: UiAction }> {
    return new Promise((resolve) => {
      const queued = this.queue.shift();
      if (queued) return resolve({ action: queued });
      const waiter = (action: UiAction) => resolve({ action });
      this.waiter = waiter;
      work.then((value) => {
        if (this.waiter === waiter) this.waiter = null;
        resolve({ value });
      });
    });
  }

  private waitForAction(): Promise<UiAction> {
    const queued = this.queue.shift();
    if (queued) return Promise.resolve(queued);
    return new Promise((resolve) => (this.waiter = resolve));
  }

  private async say(text: Say) {
    this.check();
    this.set({ phase: "speaking", prompt: text, level: 0 });
    const outcome = await this.race(speak(text.hi, this.config.tts));
    if ("action" in outcome) {
      // a tap interrupts the voice; the tap itself is handled at the next step
      // (the microphone button only means "stop talking and listen")
      stopSpeaking();
      if (outcome.action.type !== "mic") this.queue.unshift(outcome.action);
    }
    this.check();
  }

  private async hear(mode: ListenMode): Promise<HearResult> {
    this.check();
    const pending = this.queue.shift();
    if (pending) return this.fromAction(pending);

    if (this.config.stt && !this.state.micBlocked) {
      this.set({ phase: "listening", mode, heard: "", level: 0 });
      const listener = listen({
        provider: this.config.stt,
        onInterim: (text) => this.set({ heard: text }),
        onLevel: (level) => this.set({ level }),
        maxMs: mode === "visit" ? 90_000 : 30_000,
        noSpeechMs: mode === "visit" ? 10_000 : 8_000,
      });
      this.listener = listener;
      const outcome = await this.race(listener.result);
      this.listener = null;
      this.check();
      if ("action" in outcome) {
        listener.cancel();
        return this.fromAction(outcome.action);
      }
      const heard = outcome.value;
      if (heard.error !== "not-allowed") {
        this.providerUsed ||= heard.provider;
        return this.accept(heard.transcript, heard);
      }
      this.set({ micBlocked: true });
    }

    // No microphone (refused, or a browser that cannot listen): the visit can
    // still be finished with taps and the sample sentences.
    this.set({ phase: "waiting", mode, heard: "", level: 0 });
    const action = await this.waitForAction();
    this.check();
    if (action.type === "mic" && this.config.stt) {
      this.set({ micBlocked: false }); // she may have allowed the microphone by now
      return this.hear(mode);
    }
    return this.fromAction(action);
  }

  private fromAction(action: UiAction): HearResult {
    if (action.type === "typed") {
      this.providerUsed ||= "sample";
      return this.accept(action.text, null);
    }
    return { action };
  }

  private accept(text: string, heard: Heard | null): HearResult {
    if (text) this.said.push(text);
    this.set({ phase: "thinking", heard: text, level: 0 });
    return { text, heard };
  }

  /** Folds what was understood into the draft. Returns true if anything was used. */
  private absorb(ex: Extraction): boolean {
    const fields: VisitFields = { ...this.state.fields, danger: { ...this.state.fields.danger, ...ex.danger } };
    const flagged = { ...this.state.flagged };
    const { bpSys, bpDia, months, weightKg, hb, iron, tdDose, nextVisitDays } = ex.fields;
    if (months !== undefined) (fields.months = months), delete flagged.months;
    if (bpSys !== undefined && bpDia !== undefined) (fields.bpSys = bpSys), (fields.bpDia = bpDia), delete flagged.bp;
    if (weightKg !== undefined) (fields.weightKg = weightKg), delete flagged.weight;
    if (hb !== undefined) (fields.hb = hb), delete flagged.hb;
    if (iron !== undefined) fields.iron = iron;
    if (tdDose !== undefined) fields.tdDose = tdDose;
    if (nextVisitDays !== undefined) fields.nextVisitDays = nextVisitDays;
    // an impossible value clears the field, so it is asked again and never saved
    if (ex.invalid.months) (fields.months = null), (flagged.months = true);
    if (ex.invalid.bp) (fields.bpSys = null), (fields.bpDia = null), (flagged.bp = true);
    if (ex.invalid.weight) (fields.weightKg = null), (flagged.weight = true);
    if (ex.invalid.hb) (fields.hb = null), (flagged.hb = true);

    let { beneficiary, candidates } = this.state;
    if (!beneficiary) {
      const match = matchBeneficiary(ex.words, this.config.people);
      if (match.best) {
        beneficiary = match.best as BeneficiaryView;
        candidates = [];
      } else if (match.candidates.length) candidates = match.candidates as BeneficiaryView[];
    }
    const used = hasContent(ex) || beneficiary !== this.state.beneficiary || candidates !== this.state.candidates;
    this.set({ fields, flagged, beneficiary, candidates, sources: { ...this.state.sources, ...ex.sources }, risk: assessRisk(fields) });
    return used;
  }

  /** Handles a tap that arrived instead of speech. */
  private async handle(action: UiAction) {
    this.check();
    if (action.type === "choose") this.set({ beneficiary: action.person, candidates: [] });
    else if (action.type === "keypad") this.applyKeypad(action.field, action.values);
    else if (action.type === "edit") {
      const expect = EXPECTABLE[action.field];
      if (expect) await this.ask(expect, true);
      else {
        await this.say(SAY.whatToChange);
        const answer = await this.hear("change");
        if ("action" in answer) await this.handle(answer.action);
        else this.absorb(parseUtterance(answer.text));
      }
    }
  }

  private applyKeypad(field: ExpectField, values: number[] | boolean) {
    const fields = { ...this.state.fields };
    if (field === "iron" && typeof values === "boolean") fields.iron = values;
    else if (Array.isArray(values)) {
      const [a, b] = values;
      const ok = (v: number | undefined, [lo, hi]: readonly [number, number]): v is number => v !== undefined && v >= lo && v <= hi;
      if (field === "months" && ok(a, VALID_RANGES.months)) fields.months = Math.round(a);
      else if (field === "weight" && ok(a, VALID_RANGES.weightKg)) fields.weightKg = a;
      else if (field === "hb" && ok(a, VALID_RANGES.hb)) fields.hb = a;
      else if (field === "bp" && ok(a, VALID_RANGES.bpSys) && ok(b, VALID_RANGES.bpDia) && a > b) (fields.bpSys = a), (fields.bpDia = b);
      else return; // still impossible: the keypad stays open
    }
    const flagged = { ...this.state.flagged };
    delete flagged[field];
    this.set({ fields, flagged, keypad: null, sources: { ...this.state.sources, [field]: "कीपैड से" }, risk: assessRisk(fields) });
  }

  /** Asks one question aloud and listens for the answer. */
  private async ask(field: ExpectField, once = false) {
    let failures = 0;
    for (;;) {
      const wasFlagged = field !== "iron" && this.state.flagged[field];
      await this.say(wasFlagged ? REASK[field as keyof typeof REASK] : failures === 0 ? QUESTION[field] : { hi: `${SAY.notHeard.hi} ${QUESTION[field].hi}`, en: `${SAY.notHeard.en} ${QUESTION[field].en}` });
      const answer = await this.hear(field);
      if ("action" in answer) {
        await this.handle(answer.action);
        if (once || !isMissing(this.state.fields, field)) return;
        continue;
      }
      this.absorb(parseUtterance(answer.text, { expect: field }));
      const answered = field === "hb" ? this.state.fields.hb !== null : !isMissing(this.state.fields, field);
      if (answered && !this.state.flagged[field]) return;
      failures++;
      if (failures >= 2) {
        // the voice is not getting through for this one value: offer the keypad, for this field only
        this.set({ phase: "keypad", keypad: field, prompt: SAY.useKeypad });
        await this.say(SAY.useKeypad);
        this.set({ phase: "keypad", keypad: field });
        while (this.state.keypad) {
          const action = await this.waitForAction();
          this.check();
          if (action.type === "keypad") this.applyKeypad(action.field, action.values);
          else if (action.type === "mic") this.set({ keypad: null });
        }
        if (!isMissing(this.state.fields, field) || once) return;
        failures = 0;
      }
    }
  }

  private async resolvePerson() {
    let failures = 0;
    while (!this.state.beneficiary) {
      const { candidates } = this.state;
      if (failures >= 2) {
        // fall back to choosing from the list by touch
        this.set({ phase: "picking", prompt: SAY.nameNotFound, mode: null });
        await this.handle(await this.waitForAction());
        continue;
      }
      await this.say(candidates.length > 1 ? SAY.whichOne(candidates.map((c) => c.nameHi), candidates.map((c) => c.nameEn)) : failures === 0 ? SAY.whoIsIt : SAY.nameNotFound);
      const answer = await this.hear(candidates.length > 1 ? "which" : "name");
      if ("action" in answer) {
        await this.handle(answer.action);
        continue;
      }
      const ex = parseUtterance(answer.text);
      const pick = candidates.length > 1 ? (pickAmong(ex.words, candidates) as BeneficiaryView | null) : null;
      if (pick) this.set({ beneficiary: pick, candidates: [] });
      else if (!this.absorb(ex) || !this.state.beneficiary) failures++;
    }
  }

  private async fillMissing() {
    for (const field of ASK_ORDER) {
      if (isMissing(this.state.fields, field)) await this.ask(field);
    }
  }

  private async review() {
    let announced = "";
    let unclear = 0;
    let readAgain = true;
    for (;;) {
      await this.fillMissing(); // a correction may have cleared a field
      const { fields, beneficiary } = this.state;
      const risk = assessRisk(fields);
      const message = riskMessage(risk);
      const key = `${risk.level}:${risk.reasons.join(",")}`;
      this.set({ risk, reviewing: true });
      if (message && key !== announced) {
        announced = key;
        this.set({ alert: message });
        await this.say(message);
        this.set({ alert: null });
      }
      if (readAgain) await this.say(readBack({ hi: beneficiary!.nameHi, en: beneficiary!.nameEn }, { hi: beneficiary!.villageHi, en: beneficiary!.villageEn }, fields));
      readAgain = true;

      const answer = await this.hear("confirm");
      if ("action" in answer) {
        if (answer.action.type === "confirm") return;
        await this.handle(answer.action);
        continue;
      }
      const ex = parseUtterance(answer.text);
      if (hasContent(ex)) {
        this.absorb(ex); // a spoken correction: update only what she said, then read back again
        unclear = 0;
        continue;
      }
      if (ex.intent === "affirm") return;
      if (ex.intent === "deny") {
        await this.say(SAY.whatToChange);
        const change = await this.hear("change");
        if ("action" in change) {
          if (change.action.type === "confirm") return;
          await this.handle(change.action);
        } else this.absorb(parseUtterance(change.text));
        continue;
      }
      unclear++;
      readAgain = false;
      if (unclear >= 2) {
        // stop listening in a loop; wait for the green button or the microphone
        this.set({ phase: "waiting", prompt: SAY.didNotGet, mode: "confirm" });
        const action = await this.waitForAction();
        this.check();
        if (action.type === "confirm") return;
        if (action.type === "typed") this.queue.unshift(action);
        else await this.handle(action);
        unclear = 0;
        readAgain = action.type !== "mic" && action.type !== "typed";
      } else await this.say(SAY.didNotGet);
    }
  }

  private async save() {
    const { fields, beneficiary, sources } = this.state;
    const visit: OutboxVisit = {
      id: this.id, // the same id on every retry, so the server saves it once
      beneficiaryId: beneficiary!.id,
      visitDate: this.config.today,
      fields,
      transcript: this.said.join(" | "),
      sources,
      sttProvider: this.providerUsed,
      confirmed: true,
    };
    this.set({ phase: "saving", mode: null, prompt: null });
    try {
      const response = await fetch("/api/visits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(visit) });
      if (response.status >= 500) throw new Error("server unavailable");
      if (!response.ok) throw new SaveRejected(((await response.json()) as { error?: string }).error ?? "rejected");
      const saved = ((await response.json()) as { visit: VisitView }).visit;
      this.set({ phase: "saved", outcome: "saved", saved, risk: saved.risk });
      await this.say(saved.risk.level === "refer_today" ? SAY.savedAndAlerted : SAY.saved);
      this.set({ phase: "saved" });
      void flushOutbox();
    } catch (error) {
      if (error === ABORTED || error instanceof SaveRejected) throw error;
      enqueue(visit); // no network: keep it on the phone and send it later
      this.set({ phase: "queued", outcome: "queued" });
      await this.say(SAY.saveFailed);
      this.set({ phase: "queued" });
    }
  }

  /** Runs the whole conversation. Resolves when the visit is saved, queued or abandoned. */
  async run(): Promise<void> {
    try {
      const person = this.config.preselected;
      this.set({ prompt: person ? SAY.startFor(person.nameHi, person.nameEn) : SAY.start });
      let failures = 0;
      for (;;) {
        const first = await this.hear("visit");
        if ("action" in first) {
          await this.handle(first.action);
          if (first.action.type === "choose") continue;
          break;
        }
        if (this.absorb(parseUtterance(first.text))) break;
        failures++;
        if (failures >= 2) {
          await this.say(SAY.oneByOne); // second failure: one question per field
          break;
        }
        await this.say(first.heard?.noisy ? SAY.tooNoisy : SAY.notHeard);
      }
      await this.resolvePerson();
      await this.fillMissing();
      await this.review();
      await this.save();
    } catch (error) {
      if (error === ABORTED) return;
      console.error(error);
      this.set({ phase: "blocked", prompt: { hi: "कुछ गड़बड़ हो गई। दोबारा कोशिश कीजिए।", en: error instanceof SaveRejected ? `Could not save: ${error.message}` : "Something went wrong. Please try again." }, mode: null });
    }
  }
}

class SaveRejected extends Error {}
