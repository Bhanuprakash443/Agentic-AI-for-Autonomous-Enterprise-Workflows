import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { z } from 'zod'
import { createRun, stepRun, getRun } from './simulator'

dotenv.config()

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

const RunIdParam = z.object({ runId: z.string().min(1) })

const StartBody = z.object({
  meeting: z.string().min(3),
  mode: z.enum(['demo', 'simulation', 'offline_mock']).default('demo'),
})

app.get('/health', (_req, res) => res.json({ ok: true }))

app.get('/', (_req, res) => {
  res.json({
    name: 'OpsNerve backend',
    ok: true,
    endpoints: ['/health', '/runs', '/runs/:runId', '/runs/:runId/step'],
  })
})

app.post('/runs', (req, res) => {
  const body = StartBody.safeParse(req.body)
  if (!body.success) return res.status(400).json({ error: body.error.flatten() })

  const run = createRun({ meeting: body.data.meeting, mode: body.data.mode })
  res.json(run)
})

app.get('/runs/:runId', (req, res) => {
  const parsed = RunIdParam.safeParse(req.params)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })

  const run = getRun(parsed.data.runId)
  if (!run) return res.status(404).json({ error: 'run not found' })
  res.json(run)
})

app.post('/runs/:runId/step', (req, res) => {
  const parsed = RunIdParam.safeParse(req.params)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })

  const run = stepRun(parsed.data.runId)
  if (!run) return res.status(404).json({ error: 'run not found' })
  res.json(run)
})

const port = Number(process.env.PORT ?? 3001)
app.listen(port, () => {
  console.log(`[OpsNerve] backend listening on http://localhost:${port}`)
})

