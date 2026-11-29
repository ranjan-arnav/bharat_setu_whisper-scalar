# Bharat Setu (भारत सेतु) — speak to your government

**Theme:** Public infrastructure and civic services · **Team:** Ekagrah · India Runs on Voice hackathon (Scaler × Wispr Flow), Round 2

Bharat Setu is a voice-first civic assistant. A citizen **speaks** a problem in
their own language — *"मेरे गाँव में तीन दिन से पानी नहीं आ रहा"* — and Bharat Setu
works out which department it belongs to, asks only for what is missing, files it
as a tracked complaint, and speaks the answer back. The officer side receives the
same complaint as a structured, prioritised case.

Today the same task means finding the right portal, reading an English form with
10+ fields and choosing the department yourself. Bharat Setu replaces the form
with a conversation.

---

## Run it (one command)

```bash
git clone https://github.com/ranjan-arnav/bharat_setu_cfc.git
cd bharat_setu_cfc
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API keys are needed.

UI translations are generated ahead of time (`node scripts/i18n-generate.mjs`) and shipped in `public/i18n/`. To check every API route works without keys: `node scripts/smoke-test.mjs http://localhost:3000`.

| Service | Port | What it is |
|---|---|---|
| `web` | `3000` (published) | Next.js app: citizen + officer screens and API routes |
| `classifier` | `5001` (internal) | Python intent router (TF-IDF + LinearSVC), finance sub-intent and civic-risk models. No keys. |

### Without keys vs. with a key

| Feature | No key (default) | With a free Groq / Gemini key (or OpenAI) |
|---|---|---|
| UI in 22 languages | ✅ every screen, pre-translated and bundled (`public/i18n/`) | ✅ |
| Voice input | ✅ Browser speech recognition (Chrome / Edge) | ✅ plus server transcription for other browsers (Groq Whisper / OpenAI) |
| Spoken replies | ✅ in the user's language | ✅ |
| Routing to the right agent | ✅ local classifier + keyword rules | ✅ plus LLM routing |
| Agent answers | ✅ built-in steps and helplines in the user's language, marked **"AI key not set"** | ✅ full AI conversation |
| File a complaint / scheme application, get a reference ID, track it | ✅ | ✅ |
| Officer dashboard, case list, analytics | ✅ | ✅ |
| Scheme / news narration, crop advice | ✅ template-based | ✅ AI-written |
| Document reading | ✅ text PDFs (rule-based) | ✅ also scans and photos |

To enable AI: `cp .env.example .env`, paste **one** key (`GROQ_API_KEY` or `GEMINI_API_KEY` are free), and run `docker compose up --build` again.
Every variable the app reads is listed in [`.env.example`](.env.example); all are optional.

### Without Docker

```bash
npm install
npm run dev              # http://localhost:3000
python BACKEND/classifier/server.py   # optional, needs pip install -r BACKEND/classifier/requirements.txt
```

Node 22+ is required.

---

## The core voice flow (what the demo shows)

1. **Sign in** with a demo citizen (no real Aadhaar used) and choose a language.
2. Tap the **mic** and say the problem, e.g. *"हमारी गली की स्ट्रीट लाइट एक हफ़्ते से ख़राब है"*.
   (No working mic? Tap one of the "Try saying…" examples — it runs the same flow.)
3. Bharat Setu routes it to **Nagarik Mitra** (civic agent), reads back the department and next steps aloud.
4. Say or tap **file complaint** → a pre-filled form appears (name and location come from the profile; the citizen only confirms).
5. Submit → a **reference ID** is returned and the case appears in **Track**.
6. Log in as **Government** → the same case is on the officer dashboard with category, priority and location.

Other agents use the same voice loop: Swasthya Sahayak (health), Yojana Saathi (schemes),
Arthik Salahkar (banking and fraud), Vidhi Sahayak (legal aid), Kisan Mitra (farmers).

## Why voice

- Most of India's next internet users are more comfortable speaking than typing, and many are not comfortable with English forms.
- A spoken complaint carries the details a form loses ("since Tuesday", "near the temple", "my mother is diabetic").
- Hearing the next step from a voice in your own language builds the trust needed to act on it.

## How it works

```
Citizen voice ──► Browser speech recognition (or server STT if key set)
                      │
                      ▼
               /api/agent  ── intent routing: keyword rules → local classifier (BACKEND/classifier)
                      │                         → LLM (only if key set)
                      ▼
          Specialist agent reply (LLM, or offline playbook when no key)
                      │
                      ▼
      /api/generate-form → pre-filled form → /api/grievance → case store
                      │                                     (local JSON, or Cosmos DB if configured)
                      ▼
         Spoken reply (browser TTS)          Officer dashboard (/ → Government login)
```

### Code map

| Path | What it does |
|---|---|
| `src/app/page.tsx` | App shell: citizen vs. government views, overlays |
| `src/components/VoiceAssistant.tsx`, `src/lib/web-stt.ts` | Voice capture, language selection, intent detection |
| `src/components/AgentChat.tsx` | Conversation with a specialist agent, voice replies, form filing |
| `src/app/api/agent/route.ts` | Routing and answer generation for the six agents |
| `src/lib/offline-agent.ts` | Offline answers used when no AI key is set |
| `src/app/api/grievance/route.ts`, `BACKEND/src/services/case-service.ts` | Complaint creation and storage |
| `src/components/Gov*.tsx` | Officer dashboard, case management, analytics |
| `BACKEND/classifier/` | Local ML models (Flask) |

## What it depends on

| Dependency | Used for | If it gets costly or stops |
|---|---|---|
| Browser Web Speech API | Voice input and spoken replies | Server transcription via OpenAI (if key set); text input always works |
| Groq / Gemini / OpenAI (optional, one of) | AI answers, transcription for non-Chrome browsers, document and photo reading | App falls back to built-in answers and the local classifier; switching provider is one env variable (`src/lib/ai-env.ts`) |
| Google Translate public endpoints | Speech output; translating dynamic text (agent replies, news) | UI text is pre-translated and bundled, so screens stay translated; spoken output falls back to the browser's own voices |
| Local classifier (bundled) | Routing without any paid API | Keyword rules take over |
| Azure Cosmos DB / Blob (optional) | Cloud storage | Local JSON files in `.local-data/` |

No government system is connected yet: complaints are stored inside Bharat Setu and
shown on the officer dashboard. Government API integration is roadmap.

## Status

Working prototype for Round 2 — one end-to-end voice flow, not a full product.
The long-form vision and architecture notes from earlier rounds are in
[`docs/VISION_AND_ARCHITECTURE.md`](docs/VISION_AND_ARCHITECTURE.md); much of that
document describes planned work, not what runs today.

## License

MIT
