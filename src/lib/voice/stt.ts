/**
 * Listening. Two engines behind one interface:
 *
 *   "sarvam"  – records the microphone and sends the audio to Sarvam (Saaras)
 *               through /api/stt. Used when SARVAM_API_KEY is set.
 *   "browser" – the browser's own speech recognition (Chrome, Edge, Safari),
 *               in Hindi. Needs no key at all.
 *
 * Both stop by themselves after a few seconds of silence, so the ASHA never
 * has to press a button to finish speaking.
 */

export type SttProvider = "browser" | "sarvam";

export interface Heard {
  /** The literal transcript. Empty when nothing was understood. */
  transcript: string;
  provider: SttProvider;
  /** The room was loud enough to hurt recognition. */
  noisy: boolean;
  error?: "no-speech" | "not-allowed" | "network" | "failed" | "cancelled";
}

export interface Listener {
  /** Finish now and use what has been heard so far. */
  stop(): void;
  /** Throw this utterance away. */
  cancel(): void;
  result: Promise<Heard>;
}

export interface ListenOptions {
  provider: SttProvider;
  /** Live transcript while she is speaking (browser engine only). */
  onInterim?: (text: string) => void;
  /** Microphone level, 0 to 1, for the waveform. */
  onLevel?: (level: number) => void;
  /** Stop after this much silence once she has started speaking. */
  silenceMs?: number;
  /** Give up if she has not started speaking by then. */
  noSpeechMs?: number;
  maxMs?: number;
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function recognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const browserSttSupported = (): boolean => recognitionCtor() !== null;

export const recordingSupported = (): boolean =>
  typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

export function listen(options: ListenOptions): Listener {
  return options.provider === "sarvam" ? listenWithSarvam(options) : listenWithBrowser(options);
}

function listenWithBrowser(options: ListenOptions): Listener {
  const Ctor = recognitionCtor();
  const silenceMs = options.silenceMs ?? 3000;
  const noSpeechMs = options.noSpeechMs ?? 9000;
  const maxMs = options.maxMs ?? 90_000;
  let resolve!: (heard: Heard) => void;
  const result = new Promise<Heard>((r) => (resolve = r));
  if (!Ctor) {
    resolve({ transcript: "", provider: "browser", noisy: false, error: "failed" });
    return { stop() {}, cancel() {}, result };
  }

  // Chrome on Android repeats results in continuous mode, so there each
  // pause ends a short session and a new one is started until she goes quiet.
  const restartOnPause = /Android/i.test(navigator.userAgent);
  const started = Date.now();
  let carried = ""; // text from sessions that have already ended
  let session = ""; // text from the running session
  let lastHeard = 0;
  let error: string | undefined;
  let stopping = false;
  let done = false;
  let recognition: RecognitionLike | null = null;

  const finish = (cancelled = false) => {
    if (done) return;
    done = true;
    clearInterval(watchdog);
    options.onLevel?.(0);
    const transcript = cancelled ? "" : `${carried} ${session}`.replace(/\s+/g, " ").trim();
    const failure: Heard["error"] | undefined = cancelled
      ? "cancelled"
      : transcript
        ? undefined
        : error === "not-allowed" || error === "service-not-allowed" || error === "audio-capture"
          ? "not-allowed"
          : error === "network"
            ? "network"
            : "no-speech";
    resolve({ transcript, provider: "browser", noisy: false, error: failure });
  };

  const startSession = () => {
    const r = new Ctor();
    recognition = r;
    r.lang = "hi-IN";
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous = !restartOnPause;
    r.onresult = (event) => {
      let text = "";
      for (let i = 0; i < event.results.length; i++) text += `${event.results[i][0].transcript} `;
      session = text.trim();
      lastHeard = Date.now();
      options.onInterim?.(`${carried} ${session}`.trim());
      options.onLevel?.(0.55 + Math.random() * 0.45);
    };
    r.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") error = event.error;
    };
    r.onend = () => {
      carried = `${carried} ${session}`.trim();
      session = "";
      if (done) return;
      const now = Date.now();
      const stillTalking = lastHeard ? now - lastHeard < silenceMs : now - started < noSpeechMs;
      if (!stopping && !error && stillTalking && now - started < maxMs) {
        try {
          startSession();
          return;
        } catch {
          /* fall through and finish with what we have */
        }
      }
      finish();
    };
    r.start();
  };

  const stopSoon = () => {
    if (stopping || done) return;
    stopping = true;
    try {
      recognition?.stop();
    } catch {
      /* already stopped */
    }
    setTimeout(() => finish(), 1500); // in case the browser never fires "end"
  };

  const watchdog = setInterval(() => {
    const now = Date.now();
    if (now - started > maxMs) stopSoon();
    else if (lastHeard ? now - lastHeard > silenceMs : now - started > noSpeechMs) stopSoon();
    else if (lastHeard && now - lastHeard > 400) options.onLevel?.(0.08);
  }, 200);

  try {
    startSession();
  } catch {
    error = "failed";
    finish();
  }

  return {
    stop: stopSoon,
    cancel() {
      finish(true);
      try {
        recognition?.abort();
      } catch {
        /* nothing to abort */
      }
    },
    result,
  };
}

function listenWithSarvam(options: ListenOptions): Listener {
  const silenceMs = options.silenceMs ?? 3000;
  const noSpeechMs = options.noSpeechMs ?? 9000;
  const maxMs = Math.min(options.maxMs ?? 28_000, 28_000); // Sarvam's instant API takes up to 30 seconds
  let resolve!: (heard: Heard) => void;
  const result = new Promise<Heard>((r) => (resolve = r));
  let recorder: MediaRecorder | null = null;
  let cancelled = false;
  let stopRequested = false;
  let settled = false;
  const settle = (heard: Heard) => {
    if (settled) return;
    settled = true;
    options.onLevel?.(0);
    resolve(heard);
  };
  const stopRecorder = () => {
    stopRequested = true;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  (async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      return settle({ transcript: "", provider: "sarvam", noisy: false, error: "not-allowed" });
    }

    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
    // 16 kbps is about 120 KB a minute, small enough for a 2G upload
    recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 16_000 } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };

    // voice activity detection on the raw microphone level
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const started = Date.now();
    let floor = 0.006; // running estimate of the room's background level
    let speechMs = 0;
    let lastSpeech = 0;
    const TICK = 80;
    const meter = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      const threshold = Math.max(0.018, floor * 2.6);
      const now = Date.now();
      if (rms > threshold) {
        speechMs += TICK;
        lastSpeech = now;
      } else floor = floor * 0.95 + rms * 0.05;
      options.onLevel?.(Math.min(1, rms * 9));
      const spoke = speechMs >= 240;
      if (now - started > maxMs || (spoke ? now - lastSpeech > silenceMs : now - started > noSpeechMs)) stopRecorder();
    }, TICK);

    recorder.onstop = async () => {
      clearInterval(meter);
      stream.getTracks().forEach((track) => track.stop());
      audio.close().catch(() => {});
      const noisy = floor > 0.045;
      if (cancelled) return settle({ transcript: "", provider: "sarvam", noisy, error: "cancelled" });
      if (speechMs < 240) return settle({ transcript: "", provider: "sarvam", noisy, error: "no-speech" });
      try {
        const body = new FormData();
        body.append("audio", new Blob(chunks, { type: mimeType ?? "audio/webm" }), "visit");
        const response = await fetch("/api/stt", { method: "POST", body });
        if (!response.ok) return settle({ transcript: "", provider: "sarvam", noisy, error: "failed" });
        const data = (await response.json()) as { transcript?: string };
        const transcript = (data.transcript ?? "").trim();
        settle({ transcript, provider: "sarvam", noisy, error: transcript ? undefined : "no-speech" });
      } catch {
        settle({ transcript: "", provider: "sarvam", noisy, error: "network" });
      }
    };

    recorder.start(250);
    if (stopRequested || cancelled) stopRecorder();
  })();

  return {
    stop: stopRecorder,
    cancel() {
      cancelled = true;
      stopRecorder();
      settle({ transcript: "", provider: "sarvam", noisy: false, error: "cancelled" });
    },
    result,
  };
}
