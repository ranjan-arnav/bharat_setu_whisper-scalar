# BHARAT SETU (भारत सेतु) : Voice-First Civic Assistant for India

<div align="center">

![Bharat Setu](https://img.shields.io/badge/Bharat%20Setu-Speak%20to%20your%20Government-FF9933?style=for-the-badge)

[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-ML%20Classifier-F7931E?style=flat-square&logo=scikitlearn&logoColor=white)](src/lib/classifier)
[![Vercel](https://img.shields.io/badge/Vercel-Ready-000000?style=flat-square&logo=vercel&logoColor=white)](#deploy-on-vercel)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](docker-compose.yml)
[![Languages](https://img.shields.io/badge/Languages-22%20Indian-138808?style=flat-square)](public/i18n)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

**Say your problem in your own language. Bharat Setu finds the right department, files it, tracks it, and talks back.**

*Voice-first · 22 Indian languages · 5 specialist agents · Citizen app + Officer dashboard · Runs with zero API keys*

[Quick Start](#-quick-start) · [How It Works](#-how-it-works) · [Features](#-features) · [Architecture](#-architecture) · [API](#-api-reference)

</div>

---

## 📑 Table of Contents

1. [The Problem](#-the-problem)
2. [The Solution](#-the-solution)
3. [Quick Start](#-quick-start)
4. [How It Works](#-how-it-works)
5. [Features](#-features)
6. [Architecture](#-architecture)
7. [Tech Stack](#-tech-stack)
8. [AI Providers and Offline Mode](#-ai-providers-and-offline-mode)
9. [API Reference](#-api-reference)
10. [Project Structure](#-project-structure)
11. [Dependencies and Fallbacks](#-dependencies-and-fallbacks)

---

## 🎯 The Problem

Getting help from public services in India usually means:

- **Finding the right portal and department** — water, electricity, schemes, health and legal help all live in different places.
- **Filling long English forms** — 10+ fields, formal wording, hard for anyone more comfortable speaking their own language.
- **Not knowing what you qualify for** — scheme rules are scattered and hard to read.
- **No follow-up** — once a complaint is filed, citizens rarely hear what happened.

On the other side, officers receive incomplete, misrouted and duplicate requests across channels.

## 💡 The Solution

Bharat Setu replaces the form with a **conversation**. A citizen taps the mic and says:

> *"मेरे गाँव में तीन दिन से पानी नहीं आ रहा"* — "There has been no water in my village for three days"

Bharat Setu then:

1. **Understands** the request in any of 22 Indian languages and routes it to the right specialist agent.
2. **Confirms aloud** — *"You want to report a water problem. Is that right? Which area is it in?"*
3. **Fills the form for you** from your profile; you only confirm (and can add a photo).
4. **Files a tracked complaint** with a reference ID, department and expected time — and reads it back.
5. **Keeps you updated** in your language as the status changes.

The officer sees the same request as a structured, prioritised case — with the citizen's own words, language, location and photo.

---

## 🚀 Quick Start

### One command (Docker)

```bash
git clone https://github.com/ranjan-arnav/bharat_setu_whisper-scalar.git
cd bharat_setu_whisper-scalar
docker compose up --build
```

Open **http://localhost:3000** — no `.env` file and no API keys needed.

| Service | Port | Purpose |
|---|---|---|
| `web` | `3000` | Next.js app — citizen screens, officer dashboard and all API routes |
| `classifier` | `5001` (internal) | Optional Python service — spaCy entity extraction (names, places) |

### Turn on full AI (optional, free)

```bash
cp .env.example .env
# paste ONE free key: GEMINI_API_KEY (aistudio.google.com) or GROQ_API_KEY (console.groq.com)
docker compose up --build
```

### Without Docker

```bash
npm install
npm run dev                                   # http://localhost:3000
# optional: spaCy entity extraction service
pip install -r BACKEND/classifier/requirements.txt
python BACKEND/classifier/server.py           # then set CLASSIFIER_URL=http://127.0.0.1:5001
```

Requires Node.js 22+. Python is only needed for the optional spaCy service.

### Deploy on Vercel

1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new) — Next.js is detected automatically.
2. Optionally add `GEMINI_API_KEY` (or `GROQ_API_KEY`) under **Environment Variables**.
3. Deploy. The ML classifiers run inside the app, so no extra service is needed; filed complaints are kept in temporary storage on Vercel.

---

## 🔊 How It Works

```mermaid
sequenceDiagram
    autonumber
    participant C as Citizen
    participant App as Bharat Setu App
    participant R as Agent Router
    participant A as Specialist Agent
    participant DB as Case Store
    participant O as Officer Dashboard

    C->>App: Speaks in own language
    App->>App: Speech to text (browser or server)
    App->>R: Transcript
    R->>R: Keyword rules + ML classifier (+ LLM if key set)
    R-->>App: "Water problem → Nagarik Mitra"
    App-->>C: 🔊 "You want to report a water problem. Is that right?"
    C->>App: Confirms, adds area / photo
    App->>A: Request + citizen profile
    A-->>App: Department, next steps, helplines
    App->>DB: Save complaint (reference ID)
    App-->>C: 🔊 Reads back reference ID, department, next steps
    DB->>O: New prioritised case with transcript, language, photo
    O->>DB: Assign, add note, update status
    DB-->>C: 🔊 "Your request is now under review"
```

**If the app isn't sure what it heard,** it never guesses — it says *"I'm not sure I heard that correctly"* and lets the citizen repeat, edit the text, or type instead.

---

## ✨ Features

### 👤 Citizen App

| Feature | What it does |
|---|---|
| 🎙️ **Voice Assistant** | Big mic button, continuous listening that waits for natural pauses, spoken confirmations, edit / repeat / type options |
| 🤝 **Five Specialist Agents** | Nagarik Mitra (civic), Swasthya Sahayak (health), Yojana Saathi (schemes & farmer benefits), Arthik Salahkar (finance & fraud), Vidhi Sahayak (legal) |
| 🔀 **Multi-Agent Requests** | One request touching two areas (e.g. crop loss + loan EMI) is handled by both agents |
| 📋 **Smart Complaint Filing** | Pre-filled form, photo evidence (tap or drag-and-drop), auto department routing, reference ID |
| 🧬 **Scheme Eligibility** | Asks a few questions one at a time, then reads out matching schemes and the documents needed |
| 📄 **Document Explainer** | Upload a PDF or photo of an official letter — get a simple summary in your language |
| 📍 **Track** | All requests with status, department, location and date; updates are read aloud |
| 🌾 **Kisan Mitra (farmer tools)** | Mandi prices, crop recommendations, crop photo check, nearby input shops |
| 🆘 **SOS** | One-tap emergency with DIGIPIN location sharing |
| 🗣️ **Hands-free** | Answer *"Is that right?"* by voice, then keep talking: the app listens again after each spoken reply. Forms are filled by voice (*"ward 7, near the school"*, then *"submit"*) |
| 📣 **Hears the office** | Public alerts and messages from officers are read aloud in the citizen's language; *"meri shikayat ka kya hua?"* opens Track and reads the status; emergency words ask before opening SOS |
| 🌐 **22 Languages** | Every screen translated; replies spoken in the citizen's language |

### 🏛️ Officer Dashboard

| Feature | What it does |
|---|---|
| 🎙️ **Voice-first console** | Officers speak in their own language, hands-free: *"brief me"*, *"how many urgent cases in ward 12?"*, *"which ward has the most complaints?"*, *"read the next case"*, *"mark it resolved"*, *"tell the citizen: the tanker reaches by 5 pm"*, *"send an alert to ward 7: …"*. Answers are spoken back; anything that changes a case or reaches citizens is confirmed first |
| 📥 **Case Management** | Filter by department, priority, status and ward; assign, escalate, resolve |
| 🗒️ **Case Details** | Citizen's own words, language, location, photos, status history and officer notes |
| 🤖 **Triage** | Automatic priority (critical / high / medium / low) with a reason |
| 📊 **Analytics & Ward Map** | Ward-level heatmap, recurring issues, workload and response trends |
| 🧠 **Civic Digital Twin** | Explainable risk alerts showing which signals led to each alert |
| 📢 **Broadcast Alerts** | Water advisories, road closures and health alerts to citizens |

---

## 🧩 Architecture

```mermaid
graph TB
    subgraph "Citizen Device"
        UI[Next.js Citizen App]
        MIC[Browser Speech Recognition]
        SPK[Voice Output]
        I18N[Bundled Translations - 22 languages]
    end

    subgraph "Bharat Setu Server (Next.js API)"
        AGT["/api/agent - Router + 5 Agents"]
        STT["/api/stt - Speech to Text"]
        TTS["/api/call/tts - Text to Speech"]
        DOC["/api/document-assistant"]
        GRV["/api/grievance"]
        TRG["/api/ml/triage"]
        TRN["/api/translate-batch"]
        OFF[Offline Playbooks and Rule Engines]
    end

    subgraph "In-process ML (TypeScript)"
        CLS[Intent Classifier - TF-IDF + LinearSVC]
        FIN[Finance Sub-intent Model]
        RISK[Civic Risk Model]
    end

    subgraph "AI Providers (optional)"
        GEM[Google Gemini]
        GRQ[Groq]
        OAI[OpenAI]
    end

    subgraph "Storage"
        LOCAL[(Local JSON Case Store)]
        COSMOS[(Azure Cosmos DB - optional)]
    end

    OFFICER[Officer Dashboard]

    MIC --> UI
    UI --> AGT
    UI --> STT
    UI --> DOC
    UI --> GRV
    UI --> TRN
    TTS --> SPK
    I18N --> UI

    AGT --> CLS
    AGT --> FIN
    GRV --> RISK
    AGT -. "key set" .-> GEM
    AGT -. failover .-> GRQ
    AGT -. "key set" .-> OAI
    AGT --> OFF
    DOC -. "key set" .-> GEM

    GRV --> LOCAL
    GRV -.-> COSMOS
    TRG --> LOCAL
    LOCAL --> OFFICER
```

### Request routing

```mermaid
graph LR
    A[Citizen speech] --> B{Non-Latin script?}
    B -- yes --> C[Translate to English for routing]
    B -- no --> D[Keyword rules]
    C --> D
    D --> E[ML intent classifier]
    E --> F{Confident?}
    F -- yes --> G[Specialist agent]
    F -- no --> H[Ask citizen to repeat / edit / choose]
    G --> I{AI key set?}
    I -- yes --> J[LLM answer in citizen's language]
    I -- no --> K[Built-in guidance + helplines]
```

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Zustand |
| **Voice** | Web Speech API (continuous recognition), server TTS with browser-voice fallback |
| **AI** | Google Gemini / Groq / OpenAI — any one, auto model selection and failover |
| **ML** | scikit-learn models (TF-IDF + calibrated LinearSVC / Logistic Regression) trained in Python and run in-process via an exact TypeScript port; optional spaCy NER service |
| **Documents** | pdf-parse + pdf.js (text and scanned PDFs) |
| **Location** | ISRO DIGIPIN 4×4 m grid addressing |
| **Storage** | Local JSON case store, optional Azure Cosmos DB / Blob Storage |
| **Deploy** | Docker Compose (web + optional spaCy service), Vercel, Next.js standalone build |

---

## 🔌 AI Providers and Offline Mode

Bharat Setu works **with no keys at all** — every feature has a fallback, so judges and first-time users never see a broken screen.

| Feature | Without a key | With a free Gemini / Groq key |
|---|---|---|
| Voice input | ✅ Browser speech recognition (Chrome / Edge) | ✅ + server transcription for other browsers |
| Spoken replies | ✅ | ✅ |
| Agent routing | ✅ Keyword rules + ML classifier | ✅ + LLM routing |
| Agent answers | ✅ Built-in guidance and helplines (marked "AI key not set") | ✅ Full AI conversation |
| Complaints, Track, Officer dashboard | ✅ | ✅ |
| Scheme eligibility, crop advice, triage | ✅ Rule-based | ✅ AI-assisted |
| Document explainer | ✅ Text PDFs | ✅ Scans and photos too |

| Variable | Provider | Notes |
|---|---|---|
| `GEMINI_API_KEY` | Google Gemini | Free tier · newest Flash-Lite model picked automatically · also reads PDFs and transcribes audio |
| `GROQ_API_KEY` | Groq | Free tier · fast replies · Whisper transcription |
| `OPENAI_API_KEY` | OpenAI | Paid |
| `AI_PROVIDER` | — | Optional: force `gemini`, `groq` or `openai` |

If both free keys are set and one hits a rate limit, requests fail over to the other. All variables are listed in [`.env.example`](.env.example).

---

## 📡 API Reference

### Talk to an agent
```http
POST /api/agent
Content-Type: application/json

{ "message": "Mere gaon mein paani nahi aa raha", "agentKey": "nagarik_mitra", "language": "hi" }
```
*Returns the reply in the citizen's language and which agent answered (`resolvedAgentKey`).*

### File a complaint
```http
POST /api/grievance
Content-Type: multipart/form-data

description, category, digipin, language, userId, location, transcript
```
*Returns a reference ID, department, priority and expected resolution time.*

### Speech to text / text to speech
```http
POST /api/stt                 multipart: audio, language
GET  /api/call/tts?lang=hi&text=...
```

### Explain a document
```http
POST /api/document-assistant  multipart: file (PDF / image), lang
```
*Returns a simple summary, extracted fields and the suggested department.*

### Officer triage
```http
POST /api/ml/triage
{ "cases": [{ "id": "1", "title": "Pipe burst", "description": "Road flooded", "category": "water" }] }
```
*Returns a priority and reason for each case.*

Run `node scripts/smoke-test.mjs http://localhost:3000` to check all 70 API routes.

---

## 📁 Project Structure

```
├── src/
│   ├── app/                  # Pages and API routes (/api/agent, /api/grievance, ...)
│   ├── components/           # Citizen screens, voice assistant, agent chat, officer dashboard
│   └── lib/                  # AI providers, ML classifiers, speech, translations, scheme rules
├── BACKEND/
│   ├── classifier/           # Model training (Python), JSON export, optional spaCy service
│   └── src/services/         # Case, scheme-application and analytics services
├── public/
│   ├── i18n/                 # Pre-translated UI for 21 languages (+ English)
│   └── screens/              # Home and service screens
├── scripts/                  # Translation generator, smoke test
├── docker-compose.yml
└── .env.example
```

---

## 🔗 Dependencies and Fallbacks

| Dependency | Used for | If it is costly or unavailable |
|---|---|---|
| Browser Web Speech API | Voice input | Server transcription (with a key); typing always works |
| Google TTS endpoint | Spoken replies | Browser's built-in voices |
| Gemini / Groq / OpenAI | AI answers, document reading | Built-in guidance, rule engines, failover between providers |
| Translation endpoint | Dynamic text (server data) | UI is pre-translated and bundled; text stays readable in English |
| Azure Cosmos DB | Cloud storage | Local JSON case store |

---

## 📄 License

MIT License — see [LICENSE](LICENSE).

<div align="center">

**Made for Bharat 🇮🇳 · Team Ekagrah**

</div>
