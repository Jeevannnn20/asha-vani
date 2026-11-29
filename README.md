# आशा वाणी · Asha Vani

**An ASHA worker logs an antenatal home visit by speaking Hindi or Bhojpuri. No typing.**

Built for the *India Runs on Voice* hackathon (Scaler × Wispr Flow), theme: **Healthcare access**.

**Try it now:** https://asha-vani-beta.vercel.app (open in Chrome and allow the microphone). The public demo runs with no keys, and visits saved there reset from time to time.

[![Docker start](https://github.com/Jeevannnn20/asha-vani/actions/workflows/docker-start.yml/badge.svg)](https://github.com/Jeevannnn20/asha-vani/actions/workflows/docker-start.yml)

Every push is checked on a clean machine: the app is started with `docker compose up` and no keys, and the main screen, the demo village and a saved visit are tested.

After every home visit to a pregnant woman, an ASHA writes the visit in a paper register and then types it again into a form-heavy app, often late at night from memory. Readings get lost, and danger signs such as high blood pressure with swollen feet reach the nurse days late.

With Asha Vani she taps one button at the doorstep and says what she would tell her supervisor:

> "सुनीता देवी, सातवां महीना, बीपी 140 बाय 95, वजन 52 किलो, पैर में सूजन है, आयरन की गोली रोज ले रही है"

The app fills the visit record, asks aloud for anything she left out, checks the readings against fixed danger rules, reads the whole entry back, and saves it only after she says "हाँ, सही है".

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000 in Chrome**. That is all: no keys, no accounts, no setup. The database is created and filled with one demo village on first start.

Without Docker (Node 22.13 or newer):

```bash
npm install
npm run dev
```

## Try it in two minutes

1. On the home screen tap the big microphone and allow the microphone.
2. Say a visit in Hindi, for example: *"रेखा कुमारी, आठवां महीना, बीपी 150 बाय 100, वजन 60 किलो, पैर में सूजन है, आयरन की गोली ले रही है"*. Stop talking; it finishes by itself after three seconds of silence.
3. The screen turns red and the app says *"बीपी ज़्यादा है और सूजन है। आज ही पीएचसी रेफर करें।"*
4. It reads the entry back. Say *"वजन 60 नहीं, 62"* to correct one value, then *"हाँ, सही है"* to save.
5. Open the **एएनएम** tab: the woman is at the top of the supervisor's list.

**No microphone, or a browser that cannot listen?** On the visit screen open *"बिना माइक के आज़माएँ"*. Each sample sentence goes through exactly the same path as a spoken one, including the awkward cases: two women with the same first name, missing fields, and an impossible reading.

The interface is in Hindi. The **अ / A** button shows or hides a small English gloss under every label.

## Keys are optional

| | With no keys | With `SARVAM_API_KEY` |
|---|---|---|
| Listening | The browser's own Hindi speech recognition (Chrome, Edge, Safari) | Sarvam Saaras, tuned for Indian languages and code-mixed speech |
| Speaking | The browser's own Hindi voice | Sarvam Bulbul |
| Understanding | The built-in rule-based parser | The same parser |

To use Sarvam, copy `.env.example` to `.env`, add the key and start again. The home screen says which engines are in use and tells you when the key is not set.

## How it works

```
tap ─▶ listen ─▶ literal transcript ─▶ parser ─▶ visit fields
                                                      │
              asks aloud for each missing field ◀─────┤
                                                      ▼
                                   danger rules (fixed code) ─▶ spoken alert
                                                      ▼
                                   read-back ─▶ "हाँ" saves · anything else corrects
                                                      ▼
                              saved once (or kept on the phone until the network is back)
```

- **Speech in, speech out.** After the first tap the whole visit is hands-free: recording stops on silence, questions are spoken, answers and corrections are spoken.
- **The parser works on the literal transcript**, never a cleaned-up rewrite. It reads numbers however they are said: `140 by 95`, `एक सौ चालीस बाय पंचानवे`, `one forty by ninety five`, `१४०/९५`, `साढ़े बावन किलो`.
- **Impossible values are never saved.** A BP of 300/95 or a weight of 500 kg is treated as misheard and asked again. After two failed tries for one number, a large keypad opens for that field only.
- **Nothing is saved without confirmation.** Every correction leads to a fresh read-back.
- **Offline.** A confirmed visit that cannot be sent is kept on the phone and sent when the network returns. Each visit carries its own id, so it is stored exactly once however often it is sent.
- **No audio is stored.** With Sarvam, the recording is passed straight through and discarded; only the transcript is kept.

### Danger rules

These are plain code in [`src/lib/rules.ts`](src/lib/rules.ts), not an AI judgement.

| Finding | Result |
|---|---|
| BP 140/90 or above | High risk |
| High BP with swelling, headache or blurred vision | Refer today |
| BP 160/110 or above | Refer today |
| Any bleeding, or the baby moving less | Refer today |
| Haemoglobin below 7 | Refer today |
| Fever | High risk |

## Where things are

| Path | What it does |
|---|---|
| `src/lib/numbers.ts` | Spoken numbers in Hindi, Roman-letter Hindi and English |
| `src/lib/parser.ts` | Transcript → visit fields, danger signs, corrections, yes/no |
| `src/lib/rules.ts` | Danger rules and the spoken alert |
| `src/lib/match.ts` | Finds the woman from her spoken name |
| `src/lib/session.ts` | The conversation for one visit, step by step |
| `src/lib/voice/` | Listening and speaking, with the two engines |
| `src/lib/db.ts`, `src/lib/seed.ts` | SQLite storage and the demo village |
| `src/app/` | Screens (home, visit, register, ANM) and API routes |
| `tests/` | 82 tests: sample sentences, rules, name matching |

Stack: Next.js, React, Tailwind CSS, SQLite through Node's built-in driver. One container, no native build steps.

```bash
npm test
```

## Limits of this prototype

- Bhojpuri is recognised through Hindi speech models; there is no separate Bhojpuri model.
- One ASHA and one village, with no login.
- Only confirmed visits wait offline. A visit cannot yet be recorded with no network at all, because recognition itself needs a connection.
- The browser's own speech recognition sends audio to the browser vendor's servers. Sarvam is the engine meant for real use.
- The public demo link runs on a serverless host with no permanent disk, so its data is temporary. The Docker setup keeps visits on a volume.

Every person in the demo data is made up.
