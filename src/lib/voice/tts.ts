/**
 * Speaking. Sarvam (Bulbul) when a key is set, otherwise the browser's own
 * Hindi voice. If Sarvam fails for any reason the browser voice takes over,
 * so the read-back is never silently skipped.
 */

export type TtsProvider = "browser" | "sarvam";

let player: HTMLAudioElement | null = null;
let cancelCurrent: (() => void) | null = null;

// 44-byte WAV header with no samples: playing it inside a tap unlocks audio on phones.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** Call from a tap. Phones only let a page speak after the user has touched it. */
export function unlockSpeech(): void {
  if (typeof window === "undefined") return;
  try {
    player ??= new Audio();
    player.src = SILENCE;
    void player.play().catch(() => {});
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
      void loadVoices();
    }
  } catch {
    /* speech stays locked; text is still shown on screen */
  }
}

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  voicesReady ??= new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const now = synth.getVoices();
    if (now.length) return resolve(now);
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
  return voicesReady;
}

async function hindiVoice(): Promise<SpeechSynthesisVoice | null> {
  const voices = await loadVoices();
  const hindi = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("hi"));
  // prefer a female voice where the system names one
  return hindi.find((v) => /lekha|swara|female|kalpana|google/i.test(v.name)) ?? hindi[0] ?? null;
}

/** True when this browser can speak Hindi by itself. */
export async function browserCanSpeakHindi(): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  return (await hindiVoice()) !== null;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function speakWithBrowser(text: string, isCancelled: () => boolean): Promise<void> {
  if (!("speechSynthesis" in window)) return pause(Math.min(2500, text.length * 45));
  const voice = await hindiVoice();
  // no Hindi voice: leave the text on screen long enough to read
  if (!voice) return pause(Math.min(3500, text.length * 55));
  // long utterances are cut off by some browsers, so speak sentence by sentence
  const sentences = text.split(/(?<=[।?!])\s+/).filter(Boolean);
  for (const sentence of sentences) {
    if (isCancelled()) return;
    await new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = "hi-IN";
      utterance.voice = voice;
      utterance.rate = 0.92;
      // a safety net: some browsers never report that speech has ended
      const timer = setTimeout(resolve, 1500 + sentence.length * 110);
      const end = () => {
        clearTimeout(timer);
        resolve();
      };
      utterance.onend = end;
      utterance.onerror = end;
      window.speechSynthesis.speak(utterance);
    });
  }
}

async function speakWithSarvam(text: string, isCancelled: () => boolean): Promise<boolean> {
  try {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!response.ok || isCancelled()) return response.ok;
    const url = URL.createObjectURL(await response.blob());
    player ??= new Audio();
    const audio = player;
    await new Promise<void>((resolve) => {
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.onpause = () => resolve();
      audio.src = url;
      audio.play().catch(() => resolve());
    });
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

/** Speaks Hindi text and resolves when it has finished (or was stopped). */
export async function speak(text: string, provider: TtsProvider): Promise<void> {
  if (typeof window === "undefined") return;
  stopSpeaking();
  let cancelled = false;
  cancelCurrent = () => {
    cancelled = true;
  };
  const isCancelled = () => cancelled;
  if (provider === "sarvam" && (await speakWithSarvam(text, isCancelled))) return;
  if (!cancelled) await speakWithBrowser(text, isCancelled);
}

export function stopSpeaking(): void {
  cancelCurrent?.();
  cancelCurrent = null;
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (player && !player.paused) player.pause();
}
