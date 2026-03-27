# Agentic AI for Autonomous Enterprise Workflows (OpsNerve)

This project demonstrates a **multi-agent, auditable orchestration system** for complex enterprise workflows.
It focuses on judge-evaluated criteria:

- **Autonomy**: multi-step execution without manual follow-up (with escalation when required)
- **Error recovery**: detection of missing evidence / stalled tasks, then recovery or human handoff
- **Auditability**: every agent decision is written to a timestamped, structured audit trail
- **Real-world applicability**: designed to connect to enterprise tools (Gmail / Calendar) via tool adapters

## What’s included

- `frontend/` — judge-friendly dashboard UI that visualizes runs, tasks, risk, and the audit trail
- `backend/` — backend orchestration API that runs a multi-agent loop and returns auditable state
- This is a self-contained hackathon demo: you can run the full workflow locally without Gmail/Calendar credentials.

## Quick start (local)

### 1) Frontend
```bash
cd frontend
npm install
npm run dev
```

Open: `http://localhost:5173`

### 2) Backend
```bash
cd backend
npm install
npm run dev
```

Backend runs on: `http://localhost:3001`

### API endpoints
- `GET /health`
- `POST /runs` body: `{ "meeting": "Q3 Planning Meeting", "mode": "demo" }`
- `GET /runs/:runId`
- `POST /runs/:runId/step`

## What makes the demo judge-grade

Judges usually have 3 checkboxes: **autonomy**, **error recovery quality**, and **auditability**.
This project is built to show those in under 3 minutes:

- **Autonomy (multi-agent loop)**:
  - click **New run** → backend creates a run + tasks (owners, deadlines, predicted delay risk)
  - click **Advance next agent step** → the system advances itself and closes loops
- **Prediction / decision intelligence**:
  - the Prediction layer assigns delay risk and generates execution insights
- **Error recovery / escalation**:
  - when a task is “blocked”, the Escalation agent transitions it to `escalated`
  - run status becomes `needs_human` to show when the system involves people
- **Audit trail**:
  - the UI shows timestamped `AuditEvent`s (agent, input summary, decision, outcome)

## Demo script (3 minutes)

0) Start both apps
- Frontend: `frontend/` → `npm run dev`
- Backend: `backend/` → `npm run dev`

1) Click **New run**
- UI calls backend `POST /runs`
- You receive:
  - tasks (owners, deadlines, predicted delay risk)
  - audit trail (agent-by-agent decision log)
  - decision + SLA insights

2) Click **Advance next agent step**
- backend performs the next multi-agent step and returns the updated run
- you’ll see:
  - `Follow-up` + `Verification` when a task closes
  - `Escalation` when evidence/stalls persist

3) Keep clicking until:
- a blocked task becomes `escalated`
- run status becomes `needs_human`

4) Close with audit clarity
- read the audit entries in the UI: `agent`, `action`, `input_summary`, `decision`, `outcome`, and timestamps.

## Architecture (use for your diagram PDF)

```mermaid
flowchart TD
  U[Enterprise trigger<br/>Meeting ended / New email] --> S[Sentinel Agent<br/>event bus]
  S --> E[Extraction Agent<br/>transcript -> tasks+decisions]
  E --> P[Prediction Agent<br/>delay risk + SLA windows]
  P --> O[Orchestration Agent<br/>assign owners + initiate actions]
  O --> F[Follow-up Agent<br/>monitor replies / completion signals]
  F --> V[Verification Agent<br/>evidence check]
  V -->|Evidence OK| C[Task done -> continue pipeline]
  V -->|Evidence missing| R[Recovery loop<br/>re-open + re-trigger Follow-up]
  O --> X[Escalation Agent<br/>human handoff when SLA exceeded]
  X --> H[Run status: needs_human]
  S --> A[Audit Agent<br/>writes AuditEvent for every decision]
  E --> A
  P --> A
  O --> A
  F --> A
  V --> A
  X --> A
```

### Auditability contract (what gets logged)
Every agent step appends an `AuditEvent` to the run payload with:
- `ts` (ISO timestamp, UTC)
- `agent` (Sentinel/Extraction/Prediction/Orchestration/Follow-up/Verification/Escalation/Optimization/Audit)
- `action` (what the agent attempted)
- `input_summary` (what the agent used)
- `decision` (explicit choice)
- `outcome` (`ok | retry | escalated | failed`)

## Impact model

This is a quantified back-of-envelope model (explain assumptions on your video):

- Baseline manual follow-up time per employee/week: `8 meetings/week * 25 min = 200 min/week`
- OpsNerve reduction: `90%` (autonomy + reminders + verification)
- Time saved: `180 min/week = 3.0 hours/week`
- Cost saved: `3.0 hours/week * ₹600/hour = ₹1,800/week per employee`
- For a 500-person org: `₹1,800 * 500 = ₹9 lakh/week saved`

## Deployment (fast + hackathon-friendly)

Deploy `frontend` and `backend` separately.

### Frontend
- Recommended: Vercel / Netlify
- Required env var:
  - `VITE_BACKEND_URL` (example: `https://your-backend.onrender.com`)
- Build command: `npm run build`

### Backend
- Recommended: Render / Fly.io / Railway
- Use:
  - build: `npm run build`
  - start: `npm run start`
- Required env var:
  - `PORT` (default `3001` locally)

## GitHub (correct way)

To publish this repository:

1) Create an empty GitHub repo named **Agentic AI for Autonomous Enterprise Workflows**
2) From your local folder (this one), run:
```bash
git init
git add .
git commit -m "Initial hackathon demo: auditable multi-agent orchestration"
git branch -M main
git remote add origin <YOUR_REPO_URL>
git push -u origin main
```

If you paste your GitHub repo URL here, I can align the README/commands exactly to your setup (and suggest an ideal video + architecture doc structure for the submission).

