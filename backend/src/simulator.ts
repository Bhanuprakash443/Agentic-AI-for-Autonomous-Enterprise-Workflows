import { z } from 'zod'

export type AgentName =
  | 'Sentinel'
  | 'Extraction'
  | 'Orchestration'
  | 'Follow-up'
  | 'Verification'
  | 'Escalation'
  | 'Audit'
  | 'Prediction'
  | 'Optimization'

export type RunStatus = 'running' | 'completed' | 'failed' | 'needs_human'
export type TaskStatus = 'open' | 'in_progress' | 'done' | 'blocked' | 'escalated'
export type Severity = 'info' | 'warning' | 'critical'

export type AuditEvent = {
  id: string
  ts: string
  agent: AgentName
  action: string
  input_summary: string
  decision: string
  outcome: 'ok' | 'retry' | 'escalated' | 'failed'
}

export type TaskItem = {
  id: string
  title: string
  owner: string
  deadline: string
  status: TaskStatus
  risk: number
  evidence?: string
}

export type Run = {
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

const CreateRunInput = z.object({
  meeting: z.string().min(3),
  mode: z.enum(['demo', 'simulation', 'offline_mock']).default('demo'),
})

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now()}`
}

const store = new Map<string, Run>()

function seedRun(meeting: string): Run {
  const tasks: TaskItem[] = [
    { id: uid('t'), title: 'Send Q3 budget deck to CFO', owner: 'Asha (Finance)', deadline: 'Today 6:00 PM', status: 'in_progress', risk: 62 },
    { id: uid('t'), title: 'Create vendor shortlist (3 options)', owner: 'John (Procurement)', deadline: 'Mon 11:00 AM', status: 'open', risk: 74 },
    { id: uid('t'), title: 'Schedule follow-up with Engineering', owner: 'Ravi (PMO)', deadline: 'Tomorrow 12:00 PM', status: 'done', risk: 18, evidence: 'Calendar invite created' },
    { id: uid('t'), title: 'Confirm scope sign-off in doc', owner: 'Meera (Legal)', deadline: 'Today 4:00 PM', status: 'blocked', risk: 81 },
  ]

  const audit: AuditEvent[] = [
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Sentinel',
      action: 'Detected meeting end event',
      input_summary: `Calendar: “${meeting}” ended 2m ago`,
      decision: 'Start workflow run + fetch transcript',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Extraction',
      action: 'Extracted decisions & action items',
      input_summary: 'Transcript parsed into structured actions',
      decision: 'Create tasks + capture deadlines/owners',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Prediction',
      action: 'Predicted delay risk',
      input_summary: 'Historical completions by role/team',
      decision: 'Flag high-risk tasks + pre-escalation windows',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Orchestration',
      action: 'Created & queued action briefs',
      input_summary: 'Tasks: 4 items, owners resolved, deadlines assigned',
      decision: 'Send owner briefs + start follow-up timers',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Optimization',
      action: 'Detected workflow drift & improvement',
      input_summary: 'Evidence success rates + recurring bottleneck pattern',
      decision: 'Recommend async update template to reduce recurring sync time',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Verification',
      action: 'Verified completion evidence',
      input_summary: 'Task evidence check',
      decision: 'Evidence present for “Schedule follow-up”',
      outcome: 'ok',
    },
    {
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Audit',
      action: 'Persisted run snapshot',
      input_summary: 'Stored tasks + audit seed events in local state store',
      decision: 'Return run id + auditable payload to UI',
      outcome: 'ok',
    },
  ]

  const insights: Run['insights'] = [
    {
      title: 'Decision risk: budget mismatch',
      severity: 'warning',
      detail: 'Proposed spend increase conflicts with last-quarter cap. Suggested mitigation: request exception from CFO.',
    },
    {
      title: 'Workflow optimization opportunity',
      severity: 'info',
      detail: 'Replace recurring syncs with async updates using templated evidence capture → estimated 30-40% time reduction.',
    },
    {
      title: 'SLA breach likely',
      severity: 'critical',
      detail: 'Legal sign-off shows 81% delay risk. Auto-escalate at T-2h when evidence remains missing.',
    },
  ]

  return {
    id: uid('run'),
    meeting,
    started_at: new Date().toLocaleString(),
    status: 'running',
    autonomy_score: 86,
    sla_risk: 41,
    tasks,
    audit,
    insights,
  }
}

export function createRun(input: unknown): Run {
  const parsed = CreateRunInput.parse(input)
  const run = seedRun(parsed.meeting)
  store.set(run.id, run)
  return run
}

export function getRun(runId: string): Run | undefined {
  return store.get(runId)
}

export function stepRun(runId: string): Run | undefined {
  const r = store.get(runId)
  if (!r) return undefined

  // If we previously escalated, simulate a human acknowledgement/evidence capture
  // and let the workflow continue to completion.
  if (r.status === 'needs_human') {
    const escalated = r.tasks.find((t) => t.status === 'escalated')
    if (escalated) {
      escalated.status = 'done'
      escalated.evidence = escalated.evidence ?? 'Manager approved; evidence link captured'
      r.audit.unshift({
        id: uid('a'),
        ts: new Date().toISOString(),
        agent: 'Verification',
        action: 'Post-escalation verification success',
        input_summary: `Escalated task now has evidence (task id=${escalated.id})`,
        decision: 'Accept human-provided evidence and close loop',
        outcome: 'ok',
      })
      r.audit.unshift({
        id: uid('a'),
        ts: new Date().toISOString(),
        agent: 'Audit',
        action: 'Logged post-escalation recovery',
        input_summary: `Run status: needs_human -> completed candidate`,
        decision: 'Workflow state updated; check terminal completion',
        outcome: 'ok',
      })

      const allDone = r.tasks.every((t) => t.status === 'done' || t.status === 'escalated')
      r.status = allDone ? 'completed' : 'running'
      return r
    }
  }

  // Simulate the multi-agent loop closing: Escalate blocked -> close open task -> complete.
  const blocked = r.tasks.find((t) => t.status === 'blocked')
  if (blocked) {
    blocked.status = 'escalated'
    r.audit.unshift({
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Escalation',
      action: 'Escalated stalled task',
      input_summary: `Task: “${blocked.title}” owner=${blocked.owner}`,
      decision: 'Notify manager + attach context + extend deadline buffer',
      outcome: 'escalated',
    })
    r.audit.unshift({
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Audit',
      action: 'Logged escalation decision',
      input_summary: `Run status change: running -> needs_human (task id=${blocked.id})`,
      decision: 'Escalation recorded for auditability',
      outcome: 'ok',
    })
    r.status = 'needs_human'
    return r
  }

  const open = r.tasks.find((t) => t.status === 'open' || t.status === 'in_progress')
  if (open) {
    open.status = 'done'
    open.evidence = open.evidence ?? 'Email confirmation + link captured'
    r.audit.unshift({
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Follow-up',
      action: 'Closed loop on owner response',
      input_summary: `Reply detected from ${open.owner}`,
      decision: 'Mark done; queue verification',
      outcome: 'ok',
    })
    r.audit.unshift({
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Verification',
      action: 'Verified completion evidence',
      input_summary: `Evidence: ${open.evidence}`,
      decision: 'Accept completion',
      outcome: 'ok',
    })
    r.audit.unshift({
      id: uid('a'),
      ts: new Date().toISOString(),
      agent: 'Audit',
      action: 'Logged completion & evidence',
      input_summary: `Task id=${open.id} evidence stored`,
      decision: 'Audit trail updated; workflow state consistent',
      outcome: 'ok',
    })

    const allDone = r.tasks.every((t) => t.status === 'done' || t.status === 'escalated')
    if (allDone) r.status = 'completed'
    return r
  }

  r.status = 'completed'
  return r
}

