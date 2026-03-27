import { useEffect, useMemo, useState } from 'react'

type AgentName =
  | 'Sentinel'
  | 'Extraction'
  | 'Orchestration'
  | 'Follow-up'
  | 'Verification'
  | 'Escalation'
  | 'Audit'
  | 'Prediction'
  | 'Optimization'

type RunStatus = 'running' | 'completed' | 'failed' | 'needs_human'
type TaskStatus = 'open' | 'in_progress' | 'done' | 'blocked' | 'escalated'
type Severity = 'info' | 'warning' | 'critical'

type AuditEvent = {
  id: string
  ts: string
  agent: AgentName
  action: string
  input_summary: string
  decision: string
  outcome: 'ok' | 'retry' | 'escalated' | 'failed'
}

type TaskItem = {
  id: string
  title: string
  owner: string
  deadline: string
  status: TaskStatus
  risk: number
  evidence?: string
}

type Run = {
  id: string
  meeting: string
  started_at: string
  status: RunStatus
  autonomy_score: number
  sla_risk: number
  tasks: TaskItem[]
  audit: AuditEvent[]
  insights: { title: string; severity: Severity; detail: string }[]
}

function badgeClasses(variant: 'good' | 'warn' | 'bad' | 'neutral') {
  switch (variant) {
    case 'good':
      return 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/30'
    case 'warn':
      return 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30'
    case 'bad':
      return 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30'
    default:
      return 'bg-slate-500/15 text-slate-200 ring-1 ring-slate-500/30'
  }
}

function statusBadge(status: RunStatus | TaskStatus) {
  const map: Record<string, { label: string; variant: 'good' | 'warn' | 'bad' | 'neutral' }> = {
    running: { label: 'Running', variant: 'neutral' },
    completed: { label: 'Completed', variant: 'good' },
    failed: { label: 'Failed', variant: 'bad' },
    needs_human: { label: 'Needs human', variant: 'warn' },
    open: { label: 'Open', variant: 'neutral' },
    in_progress: { label: 'In progress', variant: 'neutral' },
    done: { label: 'Done', variant: 'good' },
    blocked: { label: 'Blocked', variant: 'warn' },
    escalated: { label: 'Escalated', variant: 'bad' },
  }
  const m = map[status] ?? { label: String(status), variant: 'neutral' }
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeClasses(m.variant)}`}>
      {m.label}
    </span>
  )
}

function scorePill(label: string, value: number, goodHigh = true) {
  const v = Math.max(0, Math.min(100, value))
  const isGood = goodHigh ? v >= 70 : v <= 30
  const isWarn = goodHigh ? v >= 45 && v < 70 : v > 30 && v <= 55
  const variant = isGood ? 'good' : isWarn ? 'warn' : 'bad'
  return (
    <div className="rounded-2xl bg-slate-900/50 ring-1 ring-white/5 p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-slate-300">{label}</div>
        <div className={`rounded-full px-2 py-1 text-xs font-semibold ${badgeClasses(variant)}`}>{v.toFixed(0)}%</div>
      </div>
      <div className="mt-3 h-2 w-full rounded-full bg-slate-800">
        <div className={`h-2 rounded-full ${variant === 'good' ? 'bg-emerald-500' : variant === 'warn' ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  )
}

// Local dev default uses Vite proxy: /api -> http://localhost:3001
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? '/api'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function apiStartRun(meeting: string) {
  const res = await fetch(`${BACKEND_URL}/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meeting, mode: 'demo' }),
  })
  if (!res.ok) throw new Error(await res.text())
  return (await res.json()) as Run
}

async function apiStepRun(runId: string) {
  const res = await fetch(`${BACKEND_URL}/runs/${encodeURIComponent(runId)}/step`, {
    method: 'POST',
  })
  if (!res.ok) throw new Error(await res.text())
  return (await res.json()) as Run
}

function severityDot(sev: Severity) {
  return sev === 'critical' ? 'bg-rose-500' : sev === 'warning' ? 'bg-amber-500' : 'bg-sky-400'
}

export function App() {
  const [runs, setRuns] = useState<Run[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [backendOk, setBackendOk] = useState<boolean | null>(null)
  const active = runs[0]
  const seenAgents = useMemo(() => new Set(active?.audit?.map((e) => e.agent) ?? []), [active?.audit])

  useEffect(() => {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2500)
    fetch(`${BACKEND_URL}/health`, { signal: ctrl.signal })
      .then((r) => r.ok)
      .then((ok) => setBackendOk(ok))
      .catch(() => setBackendOk(false))
      .finally(() => clearTimeout(t))
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [])

  const metrics = useMemo(() => {
    const tasks = active?.tasks ?? []
    const done = tasks.filter((t) => t.status === 'done').length
    const escalated = tasks.filter((t) => t.status === 'escalated').length
    const blocked = tasks.filter((t) => t.status === 'blocked').length
    const highRisk = tasks.filter((t) => t.risk >= 70).length
    return { total: tasks.length, done, escalated, blocked, highRisk }
  }, [active?.tasks])

  function simulateNext() {
    const runId = active?.id
    if (!runId) return
    setError(null)
    setBusy(true)
    apiStepRun(runId)
      .then((updated) => setRuns([updated]))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false))
  }

  async function runToCompletion() {
    const runId = active?.id
    if (!runId) return
    setError(null)
    setBusy(true)
    try {
      let current = active as Run
      // Step until terminal state (completed/needs_human/failed).
      for (let i = 0; i < 12; i++) {
        if (current.status === 'completed' || current.status === 'failed') break
        const updated = await apiStepRun(runId)
        setRuns([updated])
        current = updated
        await sleep(450)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function newRun() {
    setError(null)
    setBusy(true)
    const meeting = `Q3 Planning Meeting (${new Date().toLocaleTimeString()})`
    apiStartRun(meeting)
      .then((run) => setRuns([run]))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false))
  }

  function exportAuditJson() {
    if (!active) return
    const payload = JSON.stringify(active, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `audit_${active.id}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-full bg-[radial-gradient(1200px_circle_at_20%_-10%,rgba(56,189,248,0.18),transparent_40%),radial-gradient(1000px_circle_at_90%_0%,rgba(168,85,247,0.18),transparent_45%),radial-gradient(800px_circle_at_60%_110%,rgba(16,185,129,0.10),transparent_45%)]">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/60 px-3 py-1 ring-1 ring-white/10">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs font-medium tracking-wide text-slate-200">Agentic AI • Autonomous Enterprise Workflows</span>
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              OpsNerve <span className="text-slate-400">— Meeting → Execution, fully auditable</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Multi-agent ownership of a complex workflow: detect failures, self-correct, escalate when needed — and log every decision.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-slate-900/60 px-3 py-2 text-xs text-slate-200 ring-1 ring-white/10">
              <span className={`h-2 w-2 rounded-full ${backendOk === null ? 'bg-slate-500' : backendOk ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              <span>Backend</span>
              <span className="text-slate-400">{BACKEND_URL.replace('http://', '').replace('https://', '')}</span>
            </div>
            <button
              onClick={newRun}
              className="rounded-xl bg-slate-900/60 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-slate-900/80"
              disabled={busy}
            >
              New run
            </button>
            <button
              onClick={simulateNext}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100 disabled:opacity-60"
              disabled={busy || !active}
            >
              Advance next agent step
            </button>
            <button
              onClick={runToCompletion}
              className="rounded-xl bg-emerald-400/15 px-4 py-2 text-sm font-semibold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-400/20 disabled:opacity-60"
              disabled={busy || !active}
            >
              Run to completion
            </button>
            <button
              onClick={exportAuditJson}
              className="rounded-xl bg-slate-900/60 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/10 hover:bg-slate-900/80 disabled:opacity-60"
              disabled={busy || !active}
            >
              Export audit JSON
            </button>
          </div>
        </header>

        {error ? (
          <div className="mt-6 rounded-2xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">
            <div className="font-semibold">Action failed</div>
            <div className="mt-1 break-words text-rose-100/90">{error}</div>
            <div className="mt-2 text-xs text-rose-100/70">
              If this says “Failed to fetch”, make sure backend is running and `VITE_BACKEND_URL` points to it.
            </div>
          </div>
        ) : null}

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-3xl bg-slate-900/55 p-6 ring-1 ring-white/10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400">Active run</div>
                <div className="mt-1 text-lg font-semibold text-white">{active?.meeting ?? 'Click “New run”'}</div>
                <div className="mt-1 text-xs text-slate-400">{active ? `Started ${active.started_at}` : 'Demo starts backend orchestration'}</div>
              </div>
              {active ? statusBadge(active.status) : null}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {active ? scorePill('Autonomy score', active.autonomy_score, true) : scorePill('Autonomy score', 0, true)}
              {active ? scorePill('SLA risk', active.sla_risk, false) : scorePill('SLA risk', 0, false)}
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              <div className="rounded-2xl bg-slate-950/40 p-3 ring-1 ring-white/5">
                <div className="text-[11px] text-slate-400">Tasks</div>
                <div className="mt-1 text-lg font-semibold text-white">{metrics.total}</div>
              </div>
              <div className="rounded-2xl bg-slate-950/40 p-3 ring-1 ring-white/5">
                <div className="text-[11px] text-slate-400">Done</div>
                <div className="mt-1 text-lg font-semibold text-white">{metrics.done}</div>
              </div>
              <div className="rounded-2xl bg-slate-950/40 p-3 ring-1 ring-white/5">
                <div className="text-[11px] text-slate-400">High risk</div>
                <div className="mt-1 text-lg font-semibold text-white">{metrics.highRisk}</div>
              </div>
              <div className="rounded-2xl bg-slate-950/40 p-3 ring-1 ring-white/5">
                <div className="text-[11px] text-slate-400">Blocked</div>
                <div className="mt-1 text-lg font-semibold text-white">{metrics.blocked}</div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-slate-900/55 p-6 ring-1 ring-white/10 md:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Risk & decision intelligence</h2>
              <div className="text-xs text-slate-400">Proactive prevention, not just automation</div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {(active?.insights ?? []).map((i) => (
                <div key={i.title} className="rounded-2xl bg-slate-950/40 p-4 ring-1 ring-white/5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${severityDot(i.severity)}`} />
                    <div className="text-sm font-semibold text-white">{i.title}</div>
                  </div>
                  <div className="mt-2 text-xs leading-relaxed text-slate-300">{i.detail}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-slate-900/55 p-6 ring-1 ring-white/10 md:col-span-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Agent timeline</h2>
              <div className="text-xs text-slate-400">Which agents actually acted</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(
                [
                  'Sentinel',
                  'Extraction',
                  'Prediction',
                  'Orchestration',
                  'Follow-up',
                  'Verification',
                  'Escalation',
                  'Optimization',
                  'Audit',
                ] as AgentName[]
              ).map((agent) => {
                const done = seenAgents.has(agent)
                return (
                  <div
                    key={agent}
                    className={`rounded-2xl p-3 ring-1 transition-colors ${
                      done
                        ? 'bg-emerald-400/10 ring-emerald-400/30'
                        : 'bg-slate-950/40 ring-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold text-slate-100">{agent}</div>
                      <div className={`h-2.5 w-2.5 rounded-full ${done ? 'bg-emerald-400' : 'bg-slate-700'}`} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-5">
          <div className="rounded-3xl bg-slate-900/55 p-6 ring-1 ring-white/10 lg:col-span-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Tasks</h2>
              <div className="text-xs text-slate-400">Owners, deadlines, evidence, predicted delay risk</div>
            </div>
            <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-white/10">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/40 text-xs text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Task</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Deadline</th>
                    <th className="px-4 py-3 font-semibold">Risk</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-slate-900/20">
                  {(active?.tasks ?? []).map((t) => (
                    <tr key={t.id} className="hover:bg-white/5">
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{t.title}</div>
                        <div className="mt-1 text-xs text-slate-400">{t.evidence ? `Evidence: ${t.evidence}` : 'Evidence: pending'}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-200">{t.owner}</td>
                      <td className="px-4 py-3 text-slate-200">{t.deadline}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 rounded-full bg-slate-800">
                            <div
                              className={`h-2 rounded-full ${t.risk >= 70 ? 'bg-rose-500' : t.risk >= 45 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${t.risk}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-200">{t.risk}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">{statusBadge(t.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-3xl bg-slate-900/55 p-6 ring-1 ring-white/10 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Audit trail</h2>
              <div className="text-xs text-slate-400">Every decision is logged</div>
            </div>
            <div className="mt-4 space-y-3">
              {(active?.audit ?? []).slice(0, 8).map((e) => (
                <div key={e.id} className="rounded-2xl bg-slate-950/40 p-4 ring-1 ring-white/5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-semibold text-white">{e.agent}</div>
                    <div className="text-[11px] text-slate-400">{new Date(e.ts).toLocaleTimeString()}</div>
                  </div>
                  <div className="mt-2 text-sm font-medium text-slate-100">{e.action}</div>
                  <div className="mt-2 text-xs text-slate-300">
                    <span className="text-slate-400">Input:</span> {e.input_summary}
                  </div>
                  <div className="mt-1 text-xs text-slate-300">
                    <span className="text-slate-400">Decision:</span> {e.decision}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Outcome</span>
                    {statusBadge(e.outcome === 'ok' ? 'completed' : e.outcome === 'retry' ? 'running' : e.outcome === 'escalated' ? 'needs_human' : 'failed')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <footer className="mt-10 text-xs text-slate-400">
          Tip for your pitch: call out “autonomy score”, “SLA risk”, and “audit trail” as the 3 judge checkboxes you cover visibly.
        </footer>
      </div>
    </div>
  )
}

